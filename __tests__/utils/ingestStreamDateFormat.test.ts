import { Buffer } from 'node:buffer';

import { PRICING } from '@/constants/pricing';
import { buildUserAicDistribution } from '@/utils/analytics/userAicDistribution';
import { selectBillingGroupDetails, selectUserDetails, type DetailPagesArtifacts } from '@/utils/ingestion/DetailPagesAggregator';
import type { BillingPagesArtifacts } from '@/utils/ingestion/BillingPagesAggregator';
import type { ModelDailyArtifacts } from '@/utils/ingestion/ModelDailyAggregator';
import { analyzeCodeReviewAdoptionFromArtifacts, buildFeatureUtilizationFromArtifacts } from '@/utils/ingestion/analytics';
import { ingestStream } from '@/utils/ingestion/orchestrator';
import { createAggregators } from '@/utils/ingestion/registry';
import { REPORT_AGGREGATOR_IDS } from '@/utils/ingestion/streamFile';
import type {
  Aggregator, AggregatorOutputs, BillingArtifacts, FeatureUsageArtifacts, IngestionResult, NormalizedRow, QuotaArtifacts,
  TokenArtifacts, UsageArtifacts,
} from '@/utils/ingestion/types';
import { TokenAggregator } from '@/utils/ingestion/TokenAggregator';

import { createStreamingFile, installTextDecoder } from '../helpers/streamingFile';

type CapturingAggregator = Aggregator<NormalizedRow[], 'capturedRows'>;

function createCapturingAggregator(): CapturingAggregator {
  const rows: NormalizedRow[] = [];

  return {
    id: 'capturedRows',
    onRow: (row) => {
      rows.push(row);
    },
    finalize: () => rows,
  };
}

function ingestCsv(csv: string, aggregators?: undefined, chunkSize?: number): Promise<IngestionResult<AggregatorOutputs<CapturingAggregator>>>;
function ingestCsv<A extends Aggregator>(csv: string, aggregators: readonly A[], chunkSize?: number): Promise<IngestionResult<AggregatorOutputs<A>>>;
function ingestCsv(
  csv: string,
  aggregators: readonly Aggregator[] = [createCapturingAggregator()],
  chunkSize?: number
): Promise<IngestionResult<AggregatorOutputs<Aggregator>>> {
  return new Promise((resolve, reject) => {
    void ingestStream(createStreamingFile(csv), aggregators, {
      chunkSize,
      onComplete: resolve,
      onError: error => reject(new Error(error)),
    });
  });
}

describe('streaming ingestion', () => {
  installTextDecoder();

  it.each([
    {
      name: 'request unit',
      sku: 'copilot_ai_credit',
      unitType: 'requests',
    },
    {
      name: 'premium-request SKU',
      sku: 'copilot_premium_request',
      unitType: 'ai-credits',
    },
  ])('rejects a $name import exactly once without completing', async ({ sku, unitType }) => {
    const csv = [
      'date,username,sku,unit_type,model,quantity',
      `2026-07-01,test-user-one,${sku},${unitType},test-model-one,2`,
    ].join('\n');
    const onComplete = jest.fn();
    const onError = jest.fn();
    await ingestStream(createStreamingFile(csv), [createCapturingAggregator()], { onComplete, onError });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('unsupported premium-request rows'));
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('accepts an AI-credit SKU without unit_type or optional billing columns', async () => {
    const csv = [
      'date,username,sku,model,quantity,total_monthly_quota',
      `2026-07-01,test-user-one,copilot_ai_credit,test-model-one,2.5,${PRICING.BUSINESS_AI_CREDIT_QUOTA}`,
    ].join('\n');

    const result = await ingestCsv(csv);
    expect(result.rowsProcessed).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(result.outputs.capturedRows).toEqual([
      expect.objectContaining({
        user: 'test-user-one',
        usageUnit: 'ai_credit',
        quantity: 2.5,
        quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA,
        grossAmount: undefined,
        discountAmount: undefined,
        netAmount: undefined,
        app_client_id: undefined,
        image_input: undefined,
        image_output: undefined,
      }),
    ]);
  });

  it('captures optional client and image usage columns without requiring them', async () => {
    const csv = [
      'date,username,sku,model,quantity,app_client_id,image_input,image_output',
      '2026-07-01,test-user-one,copilot_ai_credit,test-model-one,2.5,test-client,3,4',
    ].join('\n');

    const result = await ingestCsv(csv);
    const rows = result.outputs.capturedRows as NormalizedRow[];

    expect(result.rowsProcessed).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(rows[0]).toMatchObject({
      app_client_id: 'test-client',
      userKey: 'app_client_id:test-client',
      reportedUsername: 'test-user-one',
      image_input: '3',
      image_output: '4',
    });
  });

  it('streams image generation separately and preserves reported credits, costs, and token coverage', async () => {
    const csv = [
      'date,username,sku,model,quantity,organization,cost_center_name,gross_amount,discount_amount,net_amount,input,output,image_input,image_output',
      '2026-12-10,test-user-one,copilot_ai_credit,Auto: test-model-one,4,test-org-one,test-cost-center-one,0.04,0.04,0,100,10,,',
      '2026-12-10,test-user-one,copilot_ai_credit,GPT Image 2.5 Flare,2.5,test-org-one,test-cost-center-one,0.5,0.125,0.375,20,5,0,8',
      '2026-12-11,test-user-one,image_generation_ai_credit,Auto: test-model-one,1.25,test-org-one,test-cost-center-one,,,,0,,,0',
      '2026-12-11,test-user-one,image_generation_ai_credit,,0,test-org-one,test-cost-center-one,0,0,0,,,3,',
    ].join('\n');
    const { outputs, rowsProcessed, warnings } = await ingestCsv(
      csv, [...createAggregators(REPORT_AGGREGATOR_IDS), createCapturingAggregator()], 120,
    );
    const imageModel = 'GPT Image 2.5 Flare';
    const skuModel = 'Image Generation: Auto: test-model-one';
    const billing = outputs.billing as BillingArtifacts;
    const modelDaily = outputs.modelDaily as ModelDailyArtifacts;
    const tokens = outputs.tokens as TokenArtifacts;
    const details = outputs.detailPages as DetailPagesArtifacts;

    expect(rowsProcessed).toBe(4);
    expect(warnings).toEqual([]);
    expect((outputs.capturedRows as NormalizedRow[])[2]).toMatchObject({ model: skuModel, sku: 'image_generation_ai_credit' });
    expect((outputs.usage as UsageArtifacts).modelTotals).toEqual({
      'Auto: test-model-one': 4, [imageModel]: 2.5, [skuModel]: 1.25, 'Image Generation': 0,
    });
    expect(billing.totals).toMatchObject({
      aicQuantity: 7.75, gross: expect.closeTo(0.54), discount: expect.closeTo(0.165), net: 0.375,
    });
    expect(billing.billingByModel.get(imageModel)).toMatchObject({
      quantity: 2.5, gross: 0.5, discount: 0.125, net: 0.375,
    });
    expect(buildUserAicDistribution(billing.users)).toMatchObject({
      totalAiCredits: 7.75, totalGrossCost: undefined,
    });
    expect(tokens.totals).toMatchObject({
      inputTokens: 120, outputTokens: 15, imageInputTokens: 3, imageOutputTokens: 8,
    });
    expect(tokens.byModel.get(imageModel)).toMatchObject({
      imageInputTokens: 0, imageOutputTokens: 8, reportedRows: { imageInputTokens: 1, imageOutputTokens: 1 },
    });
    expect(tokens.byModel.get(skuModel)).toMatchObject({ imageOutputTokens: 0 });
    expect(tokens.byModel.get(skuModel)?.imageInputTokens).toBeUndefined();
    expect(modelDaily.commercialByDay.get('2026-12-11')?.get(skuModel)).toEqual({});
    expect(modelDaily.commercialByDay.get('2026-12-11')?.get('Image Generation')).toEqual({
      grossAmount: 0, additionalUsage: 0,
    });
    expect(modelDaily.buckets[0].models.get('test-model-one')?.credits).toBe(4);

    const user = selectUserDetails(details, 'test-user-one');
    expect(user.details.consumption.credits.quantity).toBe(7.75);
    expect(user.details.consumption.creditsByModel.get(imageModel)?.quantity).toBe(2.5);
    expect(user.tokens.byModel).toEqual(tokens.byModel);
    for (const [kind, name] of [['organization', 'test-org-one'], ['costCenter', 'test-cost-center-one']] as const) {
      expect(selectBillingGroupDetails(details, kind, name).details.productCosts).toContainEqual(
        expect.objectContaining({ label: 'Image Generation', credits: 3.75, gross: 0.5, discount: 0.125, net: 0.375 }),
      );
    }
  });

  it('streams distinct app accounts without changing user, quota, or reported billing totals', async () => {
    const businessQuota = PRICING.BUSINESS_AI_CREDIT_QUOTA;
    const csv = [
      'date,username,user_id,app_client_id,model,sku,quantity,organization,cost_center_name,total_monthly_quota,gross_amount,discount_amount,net_amount,input',
      '2026-07-01,test-user-one,test-id-one,test-app-one,Code Review model,copilot_ai_credit,3,test-org-one,test-cost-center-one,0,1.25,0.25,0.75,100',
      '2026-07-02,,,test-app-one,Code Review model,copilot_ai_credit,4,test-org-one,test-cost-center-one,,,,,25',
      '2026-07-02,,,test-app-two,Code Review model,copilot_ai_credit,5,test-org-one,test-cost-center-one,,,,,',
      `2026-07-01,test-user-one,test-id-one,,Code Review model,copilot_ai_credit,2,test-org-one,test-cost-center-one,${businessQuota},0.5,0.5,0,10`,
      `2026-07-02,app_client_id:test-app-one,,,test-model-one,copilot_ai_credit,1,test-org-one,test-cost-center-one,${businessQuota},,,,`,
    ].join('\n');
    const { outputs, rowsProcessed, warnings } = await ingestCsv(csv, createAggregators(REPORT_AGGREGATOR_IDS), 120);
    const appKey = 'app_client_id:test-app-one';
    const otherAppKey = 'app_client_id:test-app-two';
    const humanKey = 'user_id:test-id-one';
    const reservedNameKey = 'username:app_client_id:test-app-one';
    const usage = outputs.usage as UsageArtifacts;
    const billing = outputs.billing as BillingArtifacts;
    const quota = outputs.quota as QuotaArtifacts;
    const details = outputs.detailPages as DetailPagesArtifacts;
    const billingPages = outputs.billingPages as BillingPagesArtifacts;
    const modelDaily = outputs.modelDaily as ModelDailyArtifacts;
    const tokens = outputs.tokens as TokenArtifacts;
    const featureUsage = outputs.featureUsage as FeatureUsageArtifacts;

    expect(rowsProcessed).toBe(5);
    expect(warnings).toEqual([]);
    expect(usage.userCount).toBe(2);
    expect(usage.users).toEqual([
      expect.objectContaining({ userKey: appKey, appClientId: 'test-app-one', reportedUsernames: ['test-user-one'], reportedUserIds: ['test-id-one'], totalCredits: 7 }),
      expect.objectContaining({ userKey: otherAppKey, appClientId: 'test-app-two', totalCredits: 5 }),
      expect.objectContaining({ userKey: humanKey, userId: 'test-id-one', totalCredits: 2 }),
      expect.objectContaining({ userKey: reservedNameKey, totalCredits: 1 }),
    ]);
    expect(usage.modelTotals).toEqual({ 'Code Review model': 14, 'test-model-one': 1 });
    expect(usage.specialBuckets).toEqual([]);
    expect(quota.quotaByUser).toEqual(new Map([[humanKey, businessQuota], [reservedNameKey, businessQuota]]));
    expect(billing.userMap.get(appKey)).toMatchObject({ appClientId: 'test-app-one', quantity: 7, gross: 1.25, discount: 0.25, net: 0.75 });
    expect(billing.userMap.get(appKey)).not.toHaveProperty('quotaValue');
    expect(billing.userMap.get(otherAppKey)).not.toHaveProperty('net');
    expect(billing.totals).toMatchObject({ aicQuantity: 15, gross: 1.75, discount: 0.75, net: 0.75 });
    expect(tokens.totals.inputTokens).toBe(135);
    const appDetails = selectUserDetails(details, appKey);
    expect(appDetails.tokens.totals.inputTokens).toBe(125);
    expect(appDetails.details.consumption.credits.quantity).toBe(7);
    for (const [kind, group] of [['organization', 'test-org-one'], ['costCenter', 'test-cost-center-one']] as const) {
      const groups = kind === 'organization' ? billingPages.organizations : billingPages.costCenters;
      expect(groups.get(group)?.users).toEqual(new Set([humanKey, reservedNameKey]));
      const { details: groupDetails } = selectBillingGroupDetails(details, kind, group);
      expect(groupDetails.totals).toMatchObject({ quantity: 15, net: 0.75 });
      expect(groupDetails.userRows).toEqual(expect.arrayContaining([
        expect.objectContaining({ appClientId: 'test-app-one', net: 0.75 }),
        expect.objectContaining({ appClientId: 'test-app-two', quantity: 5 }),
      ]));
    }
    expect(billingPages.codeReview.get(appKey)).toMatchObject({ appClientId: 'test-app-one', additional: 0.75 });
    expect(modelDaily.appUsageByModel?.get('Code Review model')?.get('test-app-two')).toEqual({ quantity: 5 });
    expect(modelDaily.commercialByDay.get('2026-07-02')?.get('Code Review model')).toEqual({ grossAmount: 0, additionalUsage: 0 });
    expect(analyzeCodeReviewAdoptionFromArtifacts(usage, quota)).toMatchObject({
      totalUsers: 1, totalUniqueUsers: 2, totalCodeReviewCredits: 14, adoptionRate: 50,
    });
    expect(buildFeatureUtilizationFromArtifacts(featureUsage).codeReview).toEqual({
      userCount: 1, totalCredits: 14, averagePerUser: 2,
    });
  });

  it('accepts app-attributed rows with no username column and preserves the client ID as text', async () => {
    const clientId = '0009007199254740993';
    const result = await ingestCsv([
      'date,sku,model,quantity,app_client_id',
      `2026-07-01,copilot_ai_credit,test-model-one,2,${clientId}`,
    ].join('\n'));

    expect(result.rowsProcessed).toBe(1);
    expect(result.outputs.capturedRows).toEqual([
      expect.objectContaining({ app_client_id: clientId, userKey: `app_client_id:${clientId}`, isUnattributedUsage: false }),
    ]);
  });

  it('skips legacy request rows in a mixed export while completing with only AI credits', async () => {
    const csv = [
      'date,username,sku,unit_type,model,quantity,net_amount',
      '2026-06-30,test-user-one,copilot_ai_credit,ai-credits,test-model-one,2.5,0.025',
      '2026-06-30,test-user-one,copilot_ai_credit,requests,test-model-one,100,1',
      '2026-06-01,test-user-two,copilot_ai_credit,ai-credits,test-model-two,3.5,',
      '2026-06-01,test-user-two,copilot_premium_request,ai-credits,test-model-two,200,2',
    ].join('\n');

    const result = await ingestCsv(csv, [createCapturingAggregator()], 96);
    const rows = result.outputs.capturedRows as NormalizedRow[];
    expect(result.rowsProcessed).toBe(2);
    expect(result.skippedRows).toEqual({ premiumRequest: 2 });
    expect(result.warnings).toEqual(['premium requests: 2']);
    expect(rows.map(row => ({
      user: row.user,
      quantity: row.quantity,
      netAmount: row.netAmount,
    }))).toEqual([
      { user: 'test-user-one', quantity: 2.5, netAmount: 0.025 },
      { user: 'test-user-two', quantity: 3.5, netAmount: undefined },
    ]);
  });

  it('reports token overflow without exposing partial token totals or losing other artifacts', async () => {
    const csv = [
      'date,username,unit_type,model,quantity,input',
      `2026-06-30,test-user-one,ai-credits,test-model-one,1,${Number.MAX_SAFE_INTEGER}`,
      '2026-06-30,test-user-one,ai-credits,test-model-one,1,1',
      ...Array.from({ length: 1000 }, () => '2026-06-30,test-user-one,ai-credits,test-model-one,1,1'),
    ].join('\n');
    const result = await ingestCsv(csv, [new TokenAggregator(), createCapturingAggregator()]);
    expect(result.rowsProcessed).toBe(1002);
    expect(result.outputs.tokens).toBeNull();
    expect(result.outputs.capturedRows).toHaveLength(1002);
    expect(result.warnings).toEqual([
      'Aggregator tokens error: Error: Token total exceeds the safe integer range in inputTokens',
      'Aggregator tokens finalize error: Error: Token total exceeds the safe integer range in inputTokens',
    ]);
  });

  it('streams optional tokens across chunks and UTC days without dropping invalid-token rows', async () => {
    const csv = [
      'date,username,model,quantity,unit_type,input,output,cache_read,cache_write,total_input_tokens',
      '2026-07-01T23:59:59Z,test-user-one,test-model-one,1,ai-credits,0,2,3,4,10',
      '2026-07-01T00:00:00Z,test-user-one,test-model-one,1,ai-credits,invalid,0,,,',
      '2026-07-02T00:00:00Z,test-user-two,test-model-two,1,ai-credits,,,,,5',
    ].join('\n');
    const result = await ingestCsv(csv, [new TokenAggregator(), createCapturingAggregator()], 128);
    expect(result.rowsProcessed).toBe(3);
    const tokens = result.outputs.tokens as TokenArtifacts;
    expect(tokens.totals).toMatchObject({
      inputTokens: 5, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4,
      rowCount: 3, reportedRows: { inputTokens: 2, outputTokens: 2 },
    });
    expect([...tokens.byDay.keys()]).toEqual(['2026-07-01', '2026-07-02']);
    expect(result.outputs.capturedRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ day: '2026-07-01', outputTokens: 0, aicQuantity: 1 }),
    ]));
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]).toContain('Conflicting token counts');
    expect(result.warnings[1]).toContain('Invalid token count');
  });

  it('normalizes US slash dates through the streaming ingestion path', async () => {
    const csv = [
      'date,username,product,sku,model,quantity,total_monthly_quota,organization,cost_center_name',
      `5/29/26,test-user-one,copilot,copilot_ai_credit,Claude Sonnet 4,2,${PRICING.ENTERPRISE_AI_CREDIT_QUOTA},test-org-one,test-cost-center-one`,
      `5/1/26,test-user-two,copilot,copilot_ai_credit,Code Review model,3,${PRICING.BUSINESS_AI_CREDIT_QUOTA},test-org-two,test-cost-center-two`,
    ].join('\n');

    const result = await ingestCsv(csv);
    const rows = result.outputs.capturedRows as NormalizedRow[];

    expect(result.rowsProcessed).toBe(2);
    expect(result.warnings).toEqual([]);
    expect(rows.map(row => row.date)).toEqual(['2026-05-29', '2026-05-01']);
    expect(rows.map(row => row.day)).toEqual(['2026-05-29', '2026-05-01']);
  });

  it('skips a bad first date without dropping later ISO and slash dates', async () => {
    const csv = [
      'date,username,product,sku,model,quantity,total_monthly_quota,organization,cost_center_name',
      `May 29 2026,test-user-one,copilot,copilot_ai_credit,Claude Sonnet 4,2,${PRICING.ENTERPRISE_AI_CREDIT_QUOTA},test-org-one,test-cost-center-one`,
      `2026-05-30,test-user-two,copilot,copilot_ai_credit,Claude Sonnet 4,3,${PRICING.ENTERPRISE_AI_CREDIT_QUOTA},test-org-two,test-cost-center-two`,
      `5/31/26,test-user-two,copilot,copilot_ai_credit,Claude Sonnet 4,4,${PRICING.ENTERPRISE_AI_CREDIT_QUOTA},test-org-two,test-cost-center-two`,
    ].join('\n');

    const result = await ingestCsv(csv);
    const rows = result.outputs.capturedRows as NormalizedRow[];

    expect(result.rowsProcessed).toBe(2);
    expect(rows.map(row => row.day)).toEqual(['2026-05-30', '2026-05-31']);
    expect(result.skippedRows).toEqual({ invalidDate: 1 });
    expect(result.warnings).toEqual(['invalid date: 1']);
  });

  it('continues to normalize ISO dates through ingestStream', async () => {
    const csv = [
      'date,username,product,sku,model,quantity,total_monthly_quota,organization,cost_center_name',
      `2026-05-29,test-user-one,copilot,copilot_ai_credit,Claude Sonnet 4,2,${PRICING.ENTERPRISE_AI_CREDIT_QUOTA},test-org-one,test-cost-center-one`,
    ].join('\n');

    const result = await ingestCsv(csv);
    const rows = result.outputs.capturedRows as NormalizedRow[];

    expect(result.rowsProcessed).toBe(1);
    expect(result.warnings).toEqual([]);
    expect(rows[0]).toMatchObject({
      date: '2026-05-29',
      day: '2026-05-29',
      user: 'test-user-one',
    });
  });
});

describe('CSV input validation', () => {
  installTextDecoder();

  const header = 'date,username,sku,model,quantity,net_amount,input';
  const row = (day: string, quantity: string, money = '', tokens = '') =>
    `${day},test-user-one,copilot_ai_credit,test-model,${quantity},${money},${tokens}`;

  it('keeps valid decimals and optional blanks, warns on malformed money, and skips malformed quantities', async () => {
    const result = await ingestCsv([
      header,
      row('2026-06-01', '-2.5', '1.2E-05'),
      row('6/2/26', '1.2E-05', '-.25'),
      row('2026-06-02', '.5', '  '),
      row('2026-06-02', '+2.', 'N/A', '-1'),
      row('2026-06-02', '2', '"1,234.5"'),
      row('2026-06-02', '2', '12abc'),
      ...['"1,234.5"', '12abc', '0x10', '1e999', 'Infinity'].map(value => row('2026-06-02', value)),
    ].join('\n'), undefined, 89);

    expect(result.rowsProcessed).toBe(6);
    expect(result.skippedRows).toEqual({ invalidQuantity: 5 });
    expect(result.warnings).toEqual(['invalid quantity: 5', 'Invalid number in net_amount (3)', 'Invalid token count in input (1)']);
    const rows = result.outputs.capturedRows as NormalizedRow[];
    expect(rows.map(r => [r.day, r.quantity, r.netAmount])).toEqual([
      ['2026-06-01', -2.5, 0.000012],
      ['2026-06-02', 0.000012, -0.25],
      ['2026-06-02', 0.5, undefined],
      ['2026-06-02', 2, undefined],
      ['2026-06-02', 2, undefined],
      ['2026-06-02', 2, undefined],
    ]);
  });

  it('counts short, extra, and missing-field rows once across chunks and blank lines', async () => {
    const result = await ingestCsv([
      header,
      '2026-06-01,test-user-one',
      '',
      row('2026-06-01', '1'),
      `${row('2026-06-01', '4')},extra`,
      row('2026-06-01', ''),
      row('', '25'),
      row('2026-06-01', '2'),
      '2026-06-01,test-user-one,copilot_ai_credit,test-model',
    ].join('\r\n'), undefined, 31);
    expect(result.skippedRows).toEqual({ tooFewFields: 2, tooManyFields: 1, missingRequiredFields: 2 });
    expect(result.warnings).toHaveLength(3);
    expect((result.outputs.capturedRows as NormalizedRow[]).map(r => r.quantity)).toEqual([1, 2]);
  });

  it('preserves billed credits and cost on rows with a blank model', async () => {
    const charge = 2 * PRICING.AI_CREDIT_USD_VALUE;
    const result = await ingestCsv([
      header,
      row('2026-06-01', '2', String(charge)),
      ...Array(2).fill(`2026-06-01,test-user-one,copilot_ai_credit,,2,${charge},`),
    ].join('\n'), createAggregators(REPORT_AGGREGATOR_IDS));

    expect(result.rowsProcessed).toBe(3);
    expect(result.warnings).toEqual([]);
    expect((result.outputs.billing as BillingArtifacts).totals).toMatchObject({ aicQuantity: 6 });
    expect((result.outputs.billing as BillingArtifacts).totals.net).toBeCloseTo(3 * charge);
  });

  it('reports a bounded and useful first warning even when every row is rejected', async () => {
    const invalidRows = Array.from({ length: 25_000 }, (_, index) => `${row('6/2/26', `${index}abc`)}\n`).join('');
    const result = await ingestCsv(`${header}\n${invalidRows}bad-date,test-user-one`);
    expect(result.rowsProcessed).toBe(0);
    expect(result.skippedRows).toEqual({ invalidQuantity: 25_000, tooFewFields: 1 });
    expect(result.warnings).toEqual(['No usable CSV rows. Skipped: invalid quantity: 25000, too few fields: 1.']);
  });

  it('summarizes repeated warnings for kept rows without counting those rows as skipped', async () => {
    const rows = Array.from({ length: 2000 }, (_, i) => row('6/2/26', '1', `${i}abc`, `${i}abc`));
    const result = await ingestCsv([header, ...rows].join('\n'));
    expect(result.rowsProcessed).toBe(2000);
    expect(result.skippedRows).toEqual({});
    expect(result.warnings).toEqual(['Invalid number in net_amount (2000)', 'Invalid token count in input (2000)']);
  });

  it('preserves a UTF-8 character split across the default 1 MiB byte boundary', async () => {
    const prefix = `${header}\n2026-06-01,test-user-one,copilot_ai_credit,`;
    const padding = 'x'.repeat(1024 * 1024 - Buffer.byteLength(prefix) - 1);
    const csv = `${prefix}${padding}雪,1,,\n2026-06-02,test-user-雪,copilot_ai_credit,test-model,2,,`;
    const result = await ingestCsv(csv);
    expect(result.warnings).toEqual([]);
    expect(result.outputs.capturedRows).toEqual([
      expect.objectContaining({ model: `${padding}雪`, quantity: 1 }),
      expect.objectContaining({ user: 'test-user-雪', quantity: 2 }),
    ]);
  });

  it('does not mistake a chunk split after a quoted field or in a multiline cell for broken quoting', async () => {
    const csv = `${header}\r\n2026-06-01,test-user-one,copilot_ai_credit,"test\r\n""model""",2,,\r\n`;
    const result = await ingestCsv(csv, undefined, 1);
    expect(result.warnings).toEqual([]);
    expect(result.outputs.capturedRows).toEqual([expect.objectContaining({ model: 'test\r\n"model"', quantity: 2 })]);
  });

  it('warns but keeps rows containing invalid UTF-8 without guessing their encoding', async () => {
    const file = createStreamingFile(
      `${header},cost_center_name\n${row('6/2/26', '1')},test-cost-center-`,
      Uint8Array.of(0xfc),
      `\n${row('6/2/26', '2')},test-cost-center-雪`,
    );
    const result = await new Promise<IngestionResult<AggregatorOutputs<CapturingAggregator>>>((resolve, reject) => {
      void ingestStream(file, [createCapturingAggregator()], {
        chunkSize: 1,
        onComplete: resolve,
        onError: error => reject(new Error(error)),
      });
    });
    expect(result.hasUnreadableText).toBe(true);
    expect(result.warnings).toEqual(['Some text could not be read. Names may be incorrect.']);
    expect(result.skippedRows).toEqual({});
    expect(result.outputs.capturedRows).toEqual([
      expect.objectContaining({ costCenter: 'test-cost-center-\uFFFD', quantity: 1 }),
      expect.objectContaining({ costCenter: 'test-cost-center-雪', quantity: 2 }),
    ]);
  });

  it('does not warn when the replacement character was correctly UTF-8 encoded', async () => {
    const result = await ingestCsv(`${header},cost_center_name\n${row('6/2/26', '1')},test-cost-center-\uFFFD`, undefined, 1);
    expect(result.warnings).toEqual([]);
    expect(result.rowsProcessed).toBe(1);
  });

  it('still rejects an unknown usage unit', async () => {
    await expect(ingestCsv(`${header}\n2026-06-02,test-user-one,test-unknown-sku,test-model,2,,`))
      .rejects.toThrow('Unsupported usage unit');
  });

  it('detects the header delimiter even when most data rows are truncated', async () => {
    const result = await ingestCsv([
      header.replaceAll(',', ';'),
      ...Array(12).fill('2026-06-02'),
      row('2026-06-02', '1').replaceAll(',', ';'),
    ].join('\n'), undefined, 126);
    expect(result.rowsProcessed).toBe(1);
    expect(result.skippedRows).toEqual({ tooFewFields: 12 });
  });
});
