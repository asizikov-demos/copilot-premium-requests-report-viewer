import { PRICING } from '@/constants/pricing';
import type { DailyModelUsageDatum } from '@/utils/ingestion/analytics';
import type { ModelDailyArtifacts } from '@/utils/ingestion/ModelDailyAggregator';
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
  included: number;
  additional: number;
}

export function aggregateDailyConsumption(
  byDay: ReadonlyMap<string, DailyConsumptionDatum>,
  reportMonth: string | undefined
): DailyConsumptionDatum[] {
  if (byDay.size === 0) {
    return [];
  }

  return buildBillingMonthDates(reportMonth).map(date =>
    byDay.get(date) ?? { date, included: 0, additional: 0 }
  );
}

function createMetrics(
  consumption: number, grossAmount: number | undefined, additionalUsage: number | undefined, showSplit: boolean,
): ConsumptionMetrics {
  const additionalCredits = showSplit ? Math.min(consumption, (additionalUsage ?? 0) / PRICING.AI_CREDIT_USD_VALUE) : undefined;
  return {
    consumption, includedCredits: additionalCredits === undefined ? undefined : Math.max(consumption - additionalCredits, 0),
    additionalCredits, grossAmount, additionalUsage,
  };
}

function sumReported(rows: ConsumptionMetrics[], field: 'grossAmount' | 'additionalUsage'): number | undefined {
  if (!rows.length) return 0;
  return rows.reduce<number | undefined>((total, row) =>
    row[field] === undefined ? total : (total ?? 0) + row[field], undefined);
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
    }).filter(row => row.consumption > 0 || (imageModels.has(row.model) && dateModels?.has(row.model)))
      .sort((left, right) => right.consumption - left.consumption || left.model.localeCompare(right.model));
    return {
      date: datum.date,
      models: modelRows,
      ...createMetrics(
        datum.totalCredits,
        sumReported(modelRows, 'grossAmount'),
        sumReported(modelRows, 'additionalUsage'),
        !modelRows.some(row => imageModels.has(row.model)),
      ),
    };
  });
}
