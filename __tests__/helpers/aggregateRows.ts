import { PRICING } from '@/constants/pricing';
import {
  BillingAggregator, BillingPagesAggregator, DailyBucketsAggregator, FeatureUsageAggregator, ModelDailyAggregator,
  QuotaAggregator, TokenAggregator, UsageAggregator,
} from '@/utils/ingestion';
import { DetailPagesAggregator } from '@/utils/ingestion/DetailPagesAggregator';
import type { Aggregator, IngestionResult, NormalizedRow } from '@/utils/ingestion/types';

export function aggregateRows<T>(aggregator: Aggregator<T>, rows: readonly NormalizedRow[]): T {
  const context = { pricing: PRICING };
  aggregator.init?.(context);
  for (const row of rows) aggregator.onRow(row, context);
  return aggregator.finalize(context);
}

/** A full report result; the `IngestionResult` type requires every report aggregator to be listed. */
export function ingestRows(rows: readonly NormalizedRow[]): IngestionResult {
  return {
    outputs: {
      quota: aggregateRows(new QuotaAggregator(), rows),
      usage: aggregateRows(new UsageAggregator(), rows),
      dailyBuckets: aggregateRows(new DailyBucketsAggregator(), rows),
      featureUsage: aggregateRows(new FeatureUsageAggregator(), rows),
      billing: aggregateRows(new BillingAggregator(), rows),
      billingPages: aggregateRows(new BillingPagesAggregator(), rows),
      tokens: aggregateRows(new TokenAggregator(), rows),
      modelDaily: aggregateRows(new ModelDailyAggregator(), rows),
      detailPages: aggregateRows(new DetailPagesAggregator(), rows),
    },
    rowsProcessed: rows.length, durationMs: 0, warnings: [],
  };
}
