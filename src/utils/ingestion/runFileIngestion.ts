import { ingestStream } from './orchestrator';
import { createAggregators, type AggregatorId } from './registry';
import type { IngestionRequest, IngestionResponse } from './workerProtocol';

export function runFileIngestion<Id extends AggregatorId>(
  request: IngestionRequest<Id>,
  respond: (response: IngestionResponse<Id>) => void,
  signal?: AbortSignal,
): void {
  try {
    void ingestStream(request.file, createAggregators(request.aggregatorIds), {
      signal,
      chunkSize: request.chunkSize,
      progressResolution: request.progressResolution,
      onProgress: progress => respond({ type: 'progress', progress }),
      onComplete: result => {
        try {
          respond({ type: 'complete', result });
        } catch (error) {
          respond({
            type: 'error',
            error: error instanceof Error ? error.message : 'Failed to transfer ingestion results',
          });
        }
      },
      onError: error => respond({ type: 'error', error }),
    });
  } catch (error) {
    respond({
      type: 'error',
      error: error instanceof Error ? error.message : 'Failed to process CSV file',
    });
  }
}
