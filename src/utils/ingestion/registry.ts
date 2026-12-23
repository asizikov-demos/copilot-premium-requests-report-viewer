import { BillingAggregator } from './BillingAggregator';
import { BillingPagesAggregator } from './BillingPagesAggregator';
import { DailyBucketsAggregator } from './DailyBucketsAggregator';
import { DetailPagesAggregator } from './DetailPagesAggregator';
import { FeatureUsageAggregator } from './FeatureUsageAggregator';
import { QuotaAggregator } from './QuotaAggregator';
import { ModelDailyAggregator } from './ModelDailyAggregator';
import { TokenAggregator } from './TokenAggregator';
import { UsageAggregator } from './UsageAggregator';
import type { Aggregator, AggregatorOutputs } from './types';

/** Each key must equal the `id` of the aggregator its factory creates. */
function defineRegistry<R extends { [K in keyof R]: () => Aggregator<unknown, K & string> }>(registry: R): R {
  return registry;
}

const aggregatorRegistry = defineRegistry({
  detailPages: () => new DetailPagesAggregator(),
  quota: () => new QuotaAggregator(),
  usage: () => new UsageAggregator(),
  dailyBuckets: () => new DailyBucketsAggregator(),
  featureUsage: () => new FeatureUsageAggregator(),
  billing: () => new BillingAggregator(),
  billingPages: () => new BillingPagesAggregator(),
  tokens: () => new TokenAggregator(),
  modelDaily: () => new ModelDailyAggregator(),
});

export type AggregatorId = keyof typeof aggregatorRegistry;

type RegisteredAggregators = { [Id in AggregatorId]: ReturnType<(typeof aggregatorRegistry)[Id]> };

type RegisteredAggregator<Id extends AggregatorId = AggregatorId> = RegisteredAggregators[Id];

// Same object, viewed as a mapped type so a generic `Id` indexes to the matching factory.
const factories: { [Id in AggregatorId]: () => RegisteredAggregators[Id] } = aggregatorRegistry;

/** Finalized outputs for the requested aggregator IDs, derived from each class's `finalize` return type. */
export type OutputsFor<Id extends AggregatorId> = AggregatorOutputs<RegisteredAggregator<Id>>;

export function createAggregators<Id extends AggregatorId>(ids: readonly Id[]): RegisteredAggregator<Id>[] {
  return [...new Set(ids)].map(id => {
    if (!Object.hasOwn(factories, id)) {
      throw new Error(`Unknown ingestion aggregator: ${id}`);
    }
    return factories[id]();
  });
}
