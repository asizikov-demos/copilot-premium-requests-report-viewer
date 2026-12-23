import { PRICING } from '@/constants/pricing';
import { getUsageUnitKind, isLegacyRequestRow } from '@/utils/unitType';

import { normalizeDateToIso } from './dateNormalization';
import { SKIPPED_ROW_LABELS, UNREADABLE_TEXT_WARNING } from './diagnostics';
import { normalizeRow } from './normalizeRow';
import { parseCsvChunks } from './parseCsvChunks';
import type { Aggregator, AggregatorContext, AggregatorOutputs, IngestOptions, SkippedRowReason } from './types';

/** Stream, validate and dispatch each usable row once to every aggregator. */
export async function ingestStream<A extends Aggregator>(
  file: File,
  aggregators: readonly A[],
  opts: IngestOptions<AggregatorOutputs<A>>,
): Promise<void> {
  const { chunkSize = 1024 * 1024, progressResolution = 1000, onProgress, onComplete, onError, signal } = opts;
  const ctx: AggregatorContext = { pricing: PRICING };
  const t0 = performance.now();
  let rowsProcessed = 0;
  let rowsScanned = 0;
  let reportMonth: string | undefined;
  let lastRawDate: string | undefined;
  let day: string | null = null;
  let hasUnreadableText = false;
  const flagUnreadableText = () => { hasUnreadableText = true; };
  const skippedRows: Partial<Record<SkippedRowReason, number>> = {};
  const valueWarnings = new Map<string, number>();
  const aggregatorErrors = new Map<string, string>();
  const diagnostics = {
    skip(reason: SkippedRowReason) {
      skippedRows[reason] = (skippedRows[reason] ?? 0) + 1;
    },
    warn(message: string) {
      valueWarnings.set(message, (valueWarnings.get(message) ?? 0) + 1);
    },
  };

  try {
    for (const aggregator of aggregators) aggregator.init?.(ctx);

    for await (const { data, errors } of parseCsvChunks(file, chunkSize, flagUnreadableText, signal)) {
      let mismatch = 0;
      for (const rawRow of data) {
        if (signal?.aborted) return;
        const rowIndex = rowsScanned++;
        const rawDate = typeof rawRow.date === 'string' ? rawRow.date : undefined;
        if (rawDate !== lastRawDate) {
          day = rawDate === undefined ? null : normalizeDateToIso(rawDate);
          lastRawDate = rawDate;
        }
        if (day) {
          if (reportMonth === undefined) reportMonth = day.slice(0, 7);
          else if (!day.startsWith(reportMonth)) {
            throw new Error(`This report spans multiple months (${reportMonth} and ${day.slice(0, 7)}). Please upload a report covering a single calendar month (UTC).`);
          }
        }

        // Papa numbers field mismatches from the first data row, excluding blank lines.
        const error = errors[mismatch];
        if (error?.row === rowIndex) {
          diagnostics.skip(error.code === 'TooFewFields' ? 'tooFewFields' : 'tooManyFields');
          mismatch++;
          continue;
        }

        const unitType = typeof rawRow.unit_type === 'string' ? rawRow.unit_type : undefined;
        const sku = typeof rawRow.sku === 'string' ? rawRow.sku : undefined;
        if (isLegacyRequestRow(unitType, sku)) {
          diagnostics.skip('premiumRequest');
          continue;
        }
        if (getUsageUnitKind(unitType, sku) === 'unknown') {
          throw new Error(`Unsupported usage unit in CSV: expected AI Credits, received ${unitType || sku || 'no unit or SKU'}`);
        }

        const normalized = normalizeRow(rawRow, diagnostics, day);
        if (!normalized) continue;
        for (const aggregator of aggregators) {
          try {
            aggregator.onRow(normalized, ctx);
          } catch (error) {
            if (!aggregatorErrors.has(aggregator.id)) {
              aggregatorErrors.set(aggregator.id, `Aggregator ${aggregator.id} error: ${error}`);
            }
          }
        }

        rowsProcessed++;
        if (progressResolution > 0 && rowsProcessed % progressResolution === 0) {
          onProgress?.({ rowsProcessed, rowsScanned });
        }
      }

      if (signal?.aborted) return;
      for (const aggregator of aggregators) aggregator.onChunkEnd?.();
      onProgress?.({ rowsProcessed, rowsScanned });
    }

    if (signal?.aborted) return;
    if (rowsScanned > 0 && skippedRows.premiumRequest === rowsScanned) {
      throw new Error('This report contains only unsupported premium-request rows. Please upload an AI Credit billing export.');
    }

    const skipDetails = (Object.keys(skippedRows) as SkippedRowReason[])
      .map(reason => `${SKIPPED_ROW_LABELS[reason]}: ${skippedRows[reason]}`);
    const warnings = [
      ...(rowsProcessed === 0 && skipDetails.length ? [`No usable CSV rows. Skipped: ${skipDetails.join(', ')}.`] : skipDetails),
      ...Array.from(valueWarnings, ([message, count]) => `${message} (${count})`),
      ...aggregatorErrors.values(),
    ];
    const outputs: Record<string, unknown> = {};
    for (const aggregator of aggregators) {
      try {
        outputs[aggregator.id] = aggregator.finalize(ctx);
      } catch (error) {
        warnings.push(`Aggregator ${aggregator.id} finalize error: ${error}`);
        outputs[aggregator.id] = null;
      }
    }

    if (hasUnreadableText) warnings.push(UNREADABLE_TEXT_WARNING);
    // The only assertion on outputs: keyed by each aggregator's own id, holding its finalize result or null.
    const typedOutputs = outputs as AggregatorOutputs<A>;
    onComplete({ outputs: typedOutputs, rowsProcessed, warnings, skippedRows, hasUnreadableText, durationMs: performance.now() - t0 });
  } catch (error) {
    if (!signal?.aborted) onError?.(error instanceof Error ? error.message : String(error));
  }
}
