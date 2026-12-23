import { readFileSync } from 'fs';
import path from 'path';

import Papa from 'papaparse';

import type { CSVData } from '@/types/csv';
import { normalizeRow } from '@/utils/ingestion/normalizeRow';
import type { NormalizedRow } from '@/utils/ingestion/types';
import { requireReportOutputs } from '@/utils/ingestion/reportOutputs';
import { REPORT_AGGREGATOR_IDS, streamFile } from '@/utils/ingestion/streamFile';

import { parseReferenceRows, round, roundValues, sumBy, sumField, type ReferenceRow } from '../helpers/csvReference';
import { buildTokenArtifactsFromRows, buildUsageArtifactsFromRows } from '../helpers/normalizedArtifacts';
import { createStreamingFile, installTextDecoder } from '../helpers/streamingFile';

describe('checked-in AI-credit sample', () => {
  installTextDecoder();

  it('parses and ingests every row with valid AI credits and token counts', () => {
    const csv = readFileSync(
      path.join(process.cwd(), 'public/data/ai-credits-example.csv'),
      'utf8'
    );
    const parsed = Papa.parse<CSVData>(csv, { header: true, skipEmptyLines: true });
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.data).toHaveLength(1693);

    const warnings: string[] = [];
    const normalized = parsed.data.map(row => normalizeRow(row, warnings));
    const normalizedRows = normalized.filter((row): row is NormalizedRow => row !== null);
    expect(warnings).toHaveLength(0);
    expect(normalizedRows).toHaveLength(1693);
    expect(normalizedRows.every(row =>
      row.usageUnit === 'ai_credit' &&
      Number.isFinite(row.quantity) &&
      row.quantity >= 0 &&
      row.day === row.date.slice(0, 10)
    )).toBe(true);

    const usage = buildUsageArtifactsFromRows(normalizedRows);
    expect(Object.values(usage.modelTotals).reduce((sum, credits) => sum + credits, 0)).toBeGreaterThan(0);

    const tokens = buildTokenArtifactsFromRows(normalizedRows);
    const fields = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'] as const;
    expect(tokens.hasAnyTokenData).toBe(true);
    expect(tokens.totals.rowCount).toBe(1693);
    expect(fields.some(field => tokens.totals.reportedRows[field] > 0)).toBe(true);
    expect(normalizedRows.every(row => fields.every(field => {
      const value = row[field];
      return value === undefined || (Number.isSafeInteger(value) && value >= 0);
    }))).toBe(true);
  });

  describe('report outputs match totals computed directly from the CSV', () => {
    const csv = readFileSync(path.join(process.cwd(), 'public/data/ai-credits-example.csv'), 'utf8');
    const reference = parseReferenceRows(csv);
    const attributed = reference.filter(row => row.user !== '');
    let streamed: ReturnType<typeof streamReport> | undefined;

    async function streamReport() {
      const result = await streamFile(createStreamingFile(csv), REPORT_AGGREGATOR_IDS);
      expect(result.rowsProcessed).toBe(1693);
      expect(result.warnings).toEqual([]);
      return requireReportOutputs(result.outputs);
    }
    // Streams once, lazily, so installTextDecoder's per-test setup is in place.
    const report = () => streamed ??= streamReport();

    it('keeps the headline figures of the bundled sample', async () => {
      const { usage, billing } = await report();
      expect({
        rows: reference.length,
        credits: sumField(reference, 'credits'),
        users: usage.userCount,
        models: usage.modelCount,
        net: round(billing!.totals.net),
      }).toEqual({ rows: 1693, credits: 181512.087, users: 91, models: 17, net: 408.44127 });
    });

    it('totals credits per user, model, organization and cost center', async () => {
      const { usage } = await report();
      expect(roundValues(Object.fromEntries(usage.users.map(user => [user.user, user.totalCredits]))))
        .toEqual(sumBy(attributed, 'user'));
      expect(roundValues(usage.modelTotals)).toEqual(sumBy(reference, 'model'));
      const named = (names: Record<string, number>) => Object.keys(names).filter(name => name !== 'Unassigned');
      expect(usage.organizations).toEqual(named(sumBy(reference, 'organization')));
      expect(usage.costCenters).toEqual(named(sumBy(reference, 'costCenter')));
    });

    it('totals billed amounts overall and per organization, cost center and model', async () => {
      const { billing } = await report();
      const quantities = (groups: Map<string, { quantity: number }>) =>
        roundValues(Object.fromEntries([...groups].map(([name, group]) => [name, group.quantity])));
      expect({
        gross: round(billing!.totals.gross), discount: round(billing!.totals.discount), net: round(billing!.totals.net),
      }).toEqual({
        gross: sumField(reference, 'gross'), discount: sumField(reference, 'discount'), net: sumField(reference, 'net'),
      });
      expect(quantities(billing!.orgTotals)).toEqual(sumBy(reference, 'organization'));
      expect(quantities(billing!.costCenterTotals)).toEqual(sumBy(reference, 'costCenter'));
      expect(quantities(billing!.billingByModel)).toEqual(sumBy(reference, 'model'));
    });

    it('buckets credits by UTC billing day across the whole month', async () => {
      const { dailyBuckets, modelDaily } = await report();
      expect(dailyBuckets.dateRange).toEqual({ min: '2025-10-01', max: '2025-10-31' });
      const byDay: Record<string, number> = {};
      for (const [day, users] of dailyBuckets.dailyUserTotals) {
        for (const credits of users.values()) byDay[day] = (byDay[day] ?? 0) + credits;
      }
      expect(roundValues(byDay)).toEqual(sumBy(attributed, 'day'));
      expect(modelDaily.rowCount).toBe(reference.length);
      expect([...modelDaily.models].sort()).toEqual(Object.keys(sumBy(reference, 'model')).sort());
      expect(roundValues(Object.fromEntries([...modelDaily.dailyConsumption].map(([day, totals]) => [day, totals.additional]))))
        .toEqual(sumBy(reference, 'day', 'net'));
    });

    it('sums token counts overall and per model', async () => {
      const { tokens } = await report();
      const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } = tokens!.totals;
      expect({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }).toEqual({
        inputTokens: sumField(reference, 'inputTokens'),
        outputTokens: sumField(reference, 'outputTokens'),
        cacheReadTokens: sumField(reference, 'cacheReadTokens'),
        cacheWriteTokens: sumField(reference, 'cacheWriteTokens'),
      });
      expect(Object.fromEntries([...tokens!.byModel].map(([model, totals]) => [model, totals.inputTokens])))
        .toEqual(sumBy(reference, 'model', 'inputTokens'));
    });

    it('records quotas and feature usage', async () => {
      const { quota, featureUsage, billingPages } = await report();
      expect([...quota.distinctQuotas].sort()).toEqual([1900, 3900]);
      expect(quota.hasMixedQuotas).toBe(true);
      const credits = (predicate: (row: ReferenceRow) => boolean) => sumField(reference.filter(predicate), 'credits');
      expect(roundValues(featureUsage.featureTotals)).toEqual({
        codeReview: credits(row => row.model === 'Code Review model'),
        codingAgent: credits(row => row.sku === 'coding_agent_ai_credit'),
        spark: credits(row => row.product === 'spark'),
        codeQuality: 0,
      });
      const users = (predicate: (row: ReferenceRow) => boolean) => new Set(attributed.filter(predicate).map(row => row.user)).size;
      expect(billingPages.codingAgent.size).toBe(users(row => row.sku === 'coding_agent_ai_credit'));
      expect(roundValues(Object.fromEntries([...billingPages.organizations].map(([name, group]) => [name, group.credits]))))
        .toEqual(sumBy(reference, 'organization'));
    });
  });
});
