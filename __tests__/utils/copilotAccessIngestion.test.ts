import { readFileSync } from 'node:fs';
import path from 'node:path';

import Papa from 'papaparse';

import { PRICING } from '@/constants/pricing';
import type { CSVData } from '@/types/csv';
import {
  deriveAnalysisFromArtifacts,
  QuotaAggregator,
  type BillingArtifacts,
  type DailyBucketsArtifacts,
  type QuotaArtifacts,
  type TokenArtifacts,
  type UsageArtifacts,
} from '@/utils/ingestion';
import { selectUserDetails, type DetailPagesArtifacts } from '@/utils/ingestion/DetailPagesAggregator';
import { runFileIngestion } from '@/utils/ingestion/runFileIngestion';
import { REPORT_AGGREGATOR_IDS } from '@/utils/ingestion/streamFile';
import type { IngestionResult } from '@/utils/ingestion/types';

import { newFormatRows } from '../fixtures/newFormatCSVData';
import { aggregateRows, ingestRows } from '../helpers/aggregateRows';
import { normalizeRows } from '../helpers/normalizeRows';

const csv = readFileSync(path.join(process.cwd(), '__tests__/fixtures/copilot-access.csv'), 'utf8');

describe('Copilot access reports', () => {
  it('streams a BOM-prefixed report with a quoted header', async () => {
    const [header, ...lines] = csv.trimEnd().split('\n');
    const content = `\uFEFF${header.split(',').map(column => `"${column}"`).join(',')}\n${lines.join('\n')}`;
    const blob = new Blob([content], { type: 'text/csv' });
    const file = new File([content], 'test-access.csv');
    Object.defineProperties(file, {
      size: { value: blob.size },
      slice: { value: blob.slice.bind(blob) },
    });

    const result = await new Promise<IngestionResult>((resolve, reject) => {
      runFileIngestion({ file, aggregatorIds: REPORT_AGGREGATOR_IDS }, response => {
        if (response.type === 'complete') resolve(response.result);
        if (response.type === 'error') reject(new Error(response.error));
      });
    });
    expect(result.rowsProcessed).toBe(5);
    expect(result.warnings).toEqual([]);
    expect((result.outputs.quota as QuotaArtifacts).quotaByUser.get('user_id:test-id-one'))
      .toBe(PRICING.ACCESS_AI_CREDIT_QUOTA);
  });

  it('ingests the access format, resolves the rollout quota, and preserves billed and token amounts', () => {
    const parsed = Papa.parse<CSVData>(`\uFEFF${csv}`, { header: true, skipEmptyLines: true });
    const rows = normalizeRows(parsed.data);
    const result = ingestRows(rows);
    const quota = result.outputs.quota as QuotaArtifacts;
    const usage = result.outputs.usage as UsageArtifacts;
    const daily = result.outputs.dailyBuckets as DailyBucketsArtifacts;
    const billing = result.outputs.billing as BillingArtifacts;
    const tokens = result.outputs.tokens as TokenArtifacts;
    const details = selectUserDetails(result.outputs.detailPages as DetailPagesArtifacts, 'user_id:test-id-one');
    const analysis = deriveAnalysisFromArtifacts(usage, quota, daily);

    expect(parsed.errors).toEqual([]);
    expect(rows).toHaveLength(5);
    expect(quota.quotaByUser.get('user_id:test-id-one')).toBe(PRICING.ACCESS_AI_CREDIT_QUOTA);
    expect(quota.quotaByUser.get('user_id:test-id-two')).toBe(PRICING.ACCESS_AI_CREDIT_QUOTA);
    expect(quota.conflicts.get('user_id:test-id-one')).toEqual(new Set([
      PRICING.BUSINESS_AI_CREDIT_QUOTA, PRICING.ACCESS_AI_CREDIT_QUOTA,
    ]));
    expect(quota.distinctQuotas).toEqual(new Set([PRICING.ACCESS_AI_CREDIT_QUOTA]));
    expect(quota.hasMixedQuotas).toBe(false);
    expect(quota.hasMixedLicenses).toBe(false);
    expect(analysis.quotaBreakdown).toMatchObject({
      access: ['user_id:test-id-one', 'user_id:test-id-two'],
      business: [], enterprise: [], unknown: [], mixed: false, suggestedPlan: 'access',
    });
    expect(analysis.totalUniqueUsers).toBe(2);
    expect(analysis.usersExceedingQuota).toBe(0);
    expect(billing.totals.gross).toBeCloseTo(0.11);
    expect(billing.totals.discount).toBeCloseTo(0.01);
    expect(billing.totals.net).toBeCloseTo(0.10);
    expect(billing.userMap.get('user_id:test-id-one')?.quotaValue).toBe(PRICING.ACCESS_AI_CREDIT_QUOTA);
    expect(tokens.totals).toMatchObject({
      imageInputTokens: 5, imageOutputTokens: 12, rowCount: 5,
      reportedRows: { imageInputTokens: 4, imageOutputTokens: 5 },
    });
    expect(details.tokens.totals).toMatchObject({
      imageInputTokens: 5, imageOutputTokens: 12, rowCount: 3,
      reportedRows: { imageInputTokens: 2, imageOutputTokens: 3 },
    });
    expect(details.tokens.byDay.get('2026-12-02')?.totals).toMatchObject({ imageOutputTokens: 8 });
    expect(details.tokens.byDay.get('2026-12-02')?.totals.imageInputTokens).toBeUndefined();
    expect(aggregateRows(new QuotaAggregator(), [...rows].reverse()).quotaByUser).toEqual(quota.quotaByUser);
  });

  it('retains the original format and keeps absent image counts and unknown quotas distinct', () => {
    const result = ingestRows(normalizeRows(newFormatRows));
    const quota = result.outputs.quota as QuotaArtifacts;
    const tokens = result.outputs.tokens as TokenArtifacts;

    expect(quota.quotaByUser.get('test-user-one')).toBe(PRICING.BUSINESS_AI_CREDIT_QUOTA);
    expect(quota.quotaByUser.get('test-user-two')).toBe('unknown');
    expect(tokens.hasAnyTokenData).toBe(false);
    expect(tokens.totals.imageInputTokens).toBeUndefined();
    expect(tokens.totals.imageOutputTokens).toBeUndefined();
    expect(tokens.totals.reportedRows.imageInputTokens).toBeUndefined();
    expect(tokens.totals.reportedRows.imageOutputTokens).toBeUndefined();
  });
});
