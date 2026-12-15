import { PRICING } from '@/constants/pricing';
import { accumulateAutoModeSavings, type AutoModeSavingsRow } from '@/utils/autoModeSavings';
import type { DailyConsumptionDatum } from '@/utils/dailyConsumption';
import { isImageGenerationUsage, type ProductCategory } from '@/utils/productClassification';
import { accumulateProductCost, createEmptyProductCostMap, type ProductCost } from '@/utils/productCosts';

import { addBillingFields, type BillingFieldTarget } from './billingAccumulator';
import { getUserIdentityKey, hasUserAttribution, type Aggregator, type NormalizedRow } from './types';

export const MODEL_BUCKETS = [
  { label: 'Auto', prefix: 'Auto:' },
  { label: 'Fusion (Standard)', prefix: 'Fusion (Standard):' },
  { label: 'Fusion (High)', prefix: 'Fusion (High):' },
  { label: 'Fusion (Max)', prefix: 'Fusion (Max):' },
] as const;

interface ModelCommercialTotals {
  grossAmount?: number;
  additionalUsage?: number;
}

function addCompleteAmount(previous: number | undefined, current: number | undefined): number | undefined {
  return previous === undefined || current === undefined ? undefined : previous + current;
}

export interface ModelBucket {
  models: Map<string, { credits: number; grossAmount: number }>;
  users: Set<string>;
}

interface AppModelUsage extends BillingFieldTarget {
  quantity: number;
}

export interface ModelDailyArtifacts {
  rowCount: number;
  hasOrganizations: boolean;
  hasCostCenters: boolean;
  models: Set<string>;
  productCosts: Map<ProductCategory, ProductCost>;
  autoModeSavings: Map<string, AutoModeSavingsRow>;
  dailyConsumption: Map<string, DailyConsumptionDatum>;
  commercialByDay: Map<string, Map<string, ModelCommercialTotals>>;
  appUsageByModel?: Map<string, Map<string, AppModelUsage>>;
  buckets: ModelBucket[];
}

function emptyArtifacts(): ModelDailyArtifacts {
  return {
    rowCount: 0, hasOrganizations: false, hasCostCenters: false,
    models: new Set(), productCosts: createEmptyProductCostMap(),
    autoModeSavings: new Map(), dailyConsumption: new Map(),
    commercialByDay: new Map(),
    buckets: MODEL_BUCKETS.map(() => ({ models: new Map(), users: new Set() })),
  };
}

export class ModelDailyAggregator implements Aggregator<ModelDailyArtifacts> {
  readonly id = 'modelDaily';
  private result = emptyArtifacts();

  init(): void {
    this.result = emptyArtifacts();
  }

  onRow(row: NormalizedRow): void {
    const result = this.result;
    result.rowCount++;
    result.hasOrganizations ||= Boolean(row.organization);
    result.hasCostCenters ||= Boolean(row.costCenter);
    result.models.add(row.model);
    accumulateProductCost(result.productCosts, row);
    const isImageGeneration = isImageGenerationUsage(row.model, row.sku);
    if (!isImageGeneration) accumulateAutoModeSavings(result.autoModeSavings, row);
    if (row.discountAmount !== undefined || row.netAmount !== undefined) {
      const day = result.dailyConsumption.get(row.day) ?? { date: row.day, included: 0, additional: 0 };
      day.included += row.discountAmount ?? 0;
      day.additional += row.netAmount ?? 0;
      result.dailyConsumption.set(row.day, day);
    }

    const appClientId = row.app_client_id;
    if (appClientId !== undefined) {
      const appUsageByModel = result.appUsageByModel ??= new Map();
      let apps = appUsageByModel.get(row.model);
      if (!apps) appUsageByModel.set(row.model, apps = new Map());
      let usage = apps.get(appClientId);
      if (!usage) apps.set(appClientId, usage = { quantity: 0 });
      usage.quantity += row.quantity;
      addBillingFields(usage, row, false);
    }

    const grossAmount = row.aicGrossAmount ?? (
      isImageGeneration ? undefined : appClientId === undefined ? row.quantity * PRICING.AI_CREDIT_USD_VALUE : 0
    );
    const additionalUsage = row.netAmount ?? (
      isImageGeneration ? undefined
        : appClientId !== undefined || row.grossAmount === undefined ? 0 : Math.max(row.grossAmount - (row.discountAmount ?? 0), 0)
    );
    const dayModels = result.commercialByDay.get(row.day) ?? new Map<string, ModelCommercialTotals>();
    const previous = dayModels.get(row.model);
    // An absent field in an existing bucket means coverage is already incomplete.
    const gross = addCompleteAmount(previous ? previous.grossAmount : 0, grossAmount);
    const net = addCompleteAmount(previous ? previous.additionalUsage : 0, additionalUsage);
    const commercial = previous ?? {};
    if (gross !== undefined) commercial.grossAmount = gross;
    else delete commercial.grossAmount;
    if (net !== undefined) commercial.additionalUsage = net;
    else delete commercial.additionalUsage;
    dayModels.set(row.model, commercial);
    result.commercialByDay.set(row.day, dayModels);

    if (isImageGeneration) return;
    const index = MODEL_BUCKETS.findIndex(({ prefix }) => row.model.toLowerCase().startsWith(prefix.toLowerCase()));
    if (index < 0) return;
    const bucket = result.buckets[index];
    if (row.user.trim() && hasUserAttribution(row)) bucket.users.add(getUserIdentityKey(row));
    const model = row.model.slice(MODEL_BUCKETS[index].prefix.length).trim();
    const amounts = bucket.models.get(model) ?? { credits: 0, grossAmount: 0 };
    amounts.credits += row.quantity;
    amounts.grossAmount += grossAmount ?? 0;
    bucket.models.set(model, amounts);
  }

  finalize(): ModelDailyArtifacts {
    return this.result;
  }
}
