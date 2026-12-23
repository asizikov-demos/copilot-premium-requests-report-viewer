import { readFileSync } from 'node:fs';
import path from 'node:path';

import Papa from 'papaparse';

import type { CSVData } from '@/types/csv';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { DetailPagesAggregator, selectBillingGroupDetails, selectUserDetails } from '@/utils/ingestion/DetailPagesAggregator';
import { streamFile } from '@/utils/ingestion/streamFile';

import { aggregateRows } from '../helpers/aggregateRows';
import { parseReferenceRows, round, roundValues, sumBy, sumField, type ReferenceRow } from '../helpers/csvReference';
import { normalizeRows } from '../helpers/normalizeRows';
import { createStreamingFile, installTextDecoder } from '../helpers/streamingFile';

/** The figures a detail page shows, reduced to comparable totals. */
function summarize(details: DetailArtifacts) {
  const byModel: Record<string, number> = {};
  const byDay: Record<string, number> = {};
  for (const [day, models] of details.dailyModelTotals) {
    for (const [model, credits] of Object.entries(models)) {
      byModel[model] = (byModel[model] ?? 0) + credits;
      byDay[day] = (byDay[day] ?? 0) + credits;
    }
  }
  return {
    credits: round(details.totals.quantity),
    gross: round(details.totals.gross),
    discount: round(details.totals.discount),
    net: round(details.totals.net),
    models: details.models,
    byModel: roundValues(byModel),
    byDay: roundValues(byDay),
    productCredits: round(details.productCosts.reduce((total, product) => total + product.credits, 0)),
    discountByDay: roundValues(Object.fromEntries(details.dailyConsumption.map(day => [day.date, day.included]))),
    netByDay: roundValues(Object.fromEntries(details.dailyConsumption.map(day => [day.date, day.additional]))),
    byUser: roundValues(Object.fromEntries(details.userRows.map(row => [row.user, row.quantity]))),
    byCostCenter: roundValues(Object.fromEntries(details.costCenterCosts.map(row => [row.name, row.quantity]))),
  };
}

function expectedSummary(rows: readonly ReferenceRow[]): ReturnType<typeof summarize> {
  const assigned = rows.filter(row => row.costCenter !== 'Unassigned');
  return {
    credits: sumField(rows, 'credits'),
    gross: sumField(rows, 'gross'),
    discount: sumField(rows, 'discount'),
    net: sumField(rows, 'net'),
    models: [...new Set(rows.map(row => row.model))].sort(),
    byModel: sumBy(rows, 'model'),
    byDay: sumBy(rows, 'day'),
    productCredits: sumField(rows, 'credits'),
    discountByDay: sumBy(rows, 'day', 'discount'),
    netByDay: sumBy(rows, 'day', 'net'),
    byUser: sumBy(rows.filter(isAttributed), 'user'),
    byCostCenter: sumBy(assigned, 'costCenter'),
  };
}

/** Rows without a username are unattributed usage: they count for groups but have no user page. */
const isAttributed = (row: ReferenceRow) => row.user !== '';

function groupBy(rows: readonly ReferenceRow[], key: 'user' | 'organization' | 'costCenter'): Map<string, ReferenceRow[]> {
  const groups = new Map<string, ReferenceRow[]>();
  for (const row of key === 'user' ? rows.filter(isAttributed) : rows) groups.set(row[key], [...groups.get(row[key]) ?? [], row]);
  return groups;
}

describe.each([
  '__tests__/fixtures/detail-usage.csv',
  'public/data/ai-credits-example.csv',
])('single-pass detail pages for %s', filename => {
  installTextDecoder();
  const csv = readFileSync(path.join(process.cwd(), filename), 'utf8');
  const reference = parseReferenceRows(csv);
  let streamed: ReturnType<typeof streamDetails> | undefined;

  async function streamDetails() {
    const result = await streamFile(createStreamingFile(csv), ['detailPages'], { chunkSize: 8192 });
    expect(result.rowsProcessed).toBe(reference.length);
    expect(result.warnings).toEqual([]);
    if (!result.outputs.detailPages) throw new Error('detailPages output was not finalized');
    return result.outputs.detailPages;
  }

  // Streams once, lazily, so installTextDecoder's per-test setup is in place.
  const streamedDetails = () => streamed ??= streamDetails();

  it('streams in chunks to the same artifacts as one in-memory pass', async () => {
    const artifacts = await streamedDetails();
    const rows = normalizeRows(Papa.parse<CSVData>(csv, { header: true, skipEmptyLines: true }).data);
    expect(artifacts).toEqual(aggregateRows(new DetailPagesAggregator(), rows));
  });

  it('has a page for exactly every user, organization and cost center', async () => {
    const artifacts = await streamedDetails();
    expect([...artifacts.users.keys()].sort()).toEqual([...groupBy(reference, 'user').keys()].sort());
    expect([...artifacts.organizations.keys()].sort()).toEqual([...groupBy(reference, 'organization').keys()].sort());
    expect([...artifacts.costCenters.keys()].sort()).toEqual([...groupBy(reference, 'costCenter').keys()].sort());
  });

  it.each([...groupBy(reference, 'user')])('matches the user page for %s', async (user, rows) => {
    const { details, tokens } = selectUserDetails(await streamedDetails(), user);
    expect(summarize(details)).toEqual(expectedSummary(rows));
    expect({
      input: tokens.totals.inputTokens ?? 0, output: tokens.totals.outputTokens ?? 0,
      cacheRead: tokens.totals.cacheReadTokens ?? 0, cacheWrite: tokens.totals.cacheWriteTokens ?? 0,
    }).toEqual({
      input: sumField(rows, 'inputTokens'), output: sumField(rows, 'outputTokens'),
      cacheRead: sumField(rows, 'cacheReadTokens'), cacheWrite: sumField(rows, 'cacheWriteTokens'),
    });
  });

  it.each((['organization', 'costCenter'] as const).flatMap(kind => [...groupBy(reference, kind)].map(([name, rows]) => [kind, name, rows] as const)))(
    'matches the %s page for %s', async (kind, name, rows) => {
      const { details } = selectBillingGroupDetails(await streamedDetails(), kind, name);
      expect(summarize(details)).toEqual(expectedSummary(rows));
    },
  );
});
