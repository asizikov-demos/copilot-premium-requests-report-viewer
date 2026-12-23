import { PRICING } from '@/constants/pricing';
import type { DailyModelUsageDatum } from '@/utils/ingestion/analytics';
import type { ModelDailyArtifacts } from '@/utils/ingestion/ModelDailyAggregator';
import type { NormalizedRow } from '@/utils/ingestion/types';
import { isImageGenerationUsage } from '@/utils/productClassification';

import { buildBillingMonthDates } from './dateKeys';

interface ConsumptionMetrics {
  consumption: number;
  includedCredits?: number;
  additionalCredits?: number;
  grossAmount?: number;
  additionalUsage?: number;
}

export interface DailyConsumptionRow extends ConsumptionMetrics {
  date: string;
  models: (ConsumptionMetrics & { model: string })[];
}

export interface DailyConsumptionDatum {
  date: string;
  included: number | null;
  additional: number | null;
}

function addDailyAmount(total: number | null, amount: number | undefined, isImageGeneration: boolean): number | null {
  if (total === null || (isImageGeneration && amount === undefined)) return null;
  return total + (amount ?? 0);
}

export function accumulateDailyConsumption(
  byDay: Map<string, DailyConsumptionDatum>,
  row: Pick<NormalizedRow, 'day' | 'model' | 'sku' | 'discountAmount' | 'netAmount'>,
  isImageGeneration = isImageGenerationUsage(row.model, row.sku),
): void {
  if (!isImageGeneration && row.discountAmount === undefined && row.netAmount === undefined) return;
  const day = byDay.get(row.day) ?? { date: row.day, included: 0, additional: 0 };
  day.included = addDailyAmount(day.included, row.discountAmount, isImageGeneration);
  day.additional = addDailyAmount(day.additional, row.netAmount, isImageGeneration);
  byDay.set(row.day, day);
}

export function aggregateDailyConsumption(
  byDay: ReadonlyMap<string, DailyConsumptionDatum>,
  reportMonth: string | undefined
): DailyConsumptionDatum[] {
  // Days holding only unreported image amounts are no reason to show a chart.
  if (![...byDay.values()].some(day => day.included !== null || day.additional !== null)) {
    return [];
  }

  return buildBillingMonthDates(reportMonth).map(date =>
    byDay.get(date) ?? { date, included: 0, additional: 0 }
  );
}

function createMetrics(
  consumption: number, grossAmount: number | undefined, additionalUsage: number | undefined, showSplit: boolean,
): ConsumptionMetrics {
  if (!showSplit) return { consumption, grossAmount, additionalUsage };
  const billedCredits = (additionalUsage ?? 0) / PRICING.AI_CREDIT_USD_VALUE;
  // Net corrections keep their signed split; clamping would hide usage that they offset.
  if (consumption < 0) {
    return {
      consumption, includedCredits: consumption - billedCredits, additionalCredits: billedCredits, grossAmount, additionalUsage,
    };
  }
  const additionalCredits = Math.min(consumption, billedCredits);
  return {
    consumption, includedCredits: Math.max(consumption - additionalCredits, 0),
    additionalCredits, grossAmount, additionalUsage,
  };
}

function sumComplete(rows: ConsumptionMetrics[], field: 'grossAmount' | 'additionalUsage'): number | undefined {
  let total = 0;
  for (const row of rows) {
    const value = row[field];
    if (value === undefined) return undefined;
    total += value;
  }
  return total;
}

export function buildDailyConsumptionRows(
  data: DailyModelUsageDatum[],
  models: string[],
  commercialByDay: ModelDailyArtifacts['commercialByDay']
): DailyConsumptionRow[] {
  const imageModels = new Set(models.filter(model => isImageGenerationUsage(model)));
  return data.map(datum => {
    const dateModels = commercialByDay.get(datum.date);
    const modelRows = models.map(model => {
      const consumption = Number(datum[model] ?? 0);
      const reported = dateModels?.get(model);
      const imageGeneration = imageModels.has(model);
      return {
        model,
        ...createMetrics(
          consumption,
          reported || imageGeneration ? reported?.grossAmount : consumption * PRICING.AI_CREDIT_USD_VALUE,
          reported || imageGeneration ? reported?.additionalUsage : 0,
          !imageGeneration,
        ),
      };
    }).filter(row => row.consumption !== 0 || Boolean(row.grossAmount) || Boolean(row.additionalUsage)
      || (imageModels.has(row.model) && dateModels?.has(row.model)))
      .sort((left, right) => right.consumption - left.consumption || left.model.localeCompare(right.model));
    return {
      date: datum.date,
      models: modelRows,
      ...createMetrics(
        datum.totalCredits,
        sumComplete(modelRows, 'grossAmount'),
        sumComplete(modelRows, 'additionalUsage'),
        !modelRows.some(row => imageModels.has(row.model)),
      ),
    };
  });
}
