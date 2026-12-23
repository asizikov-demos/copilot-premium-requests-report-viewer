import type { AggregatorId, OutputsFor } from './registry';
import type { IngestionProgress, IngestionResult } from './types';

export interface IngestionRequest<Id extends AggregatorId = AggregatorId> {
  file: File;
  aggregatorIds: readonly Id[];
  chunkSize?: number;
  progressResolution?: number;
}

export type IngestionResponse<Id extends AggregatorId = AggregatorId> =
  | { type: 'progress'; progress: IngestionProgress }
  | { type: 'complete'; result: IngestionResult<OutputsFor<Id>> }
  | { type: 'error'; error: string };
