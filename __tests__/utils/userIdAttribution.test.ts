import Papa from 'papaparse';

import { PRICING } from '@/constants/pricing';
import {
  type BillingArtifacts,
  type QuotaArtifacts,
  type TokenArtifacts,
  type UsageArtifacts,
  normalizeRow,
} from '@/utils/ingestion';
import { selectUserDetails, type DetailPagesArtifacts } from '@/utils/ingestion/DetailPagesAggregator';
import { ingestRows } from '../helpers/aggregateRows';
import { normalizeRows } from '../helpers/normalizeRows';

function parseCsvRows(csv: string) {
  const parsed = Papa.parse<Record<string, unknown>>(csv, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
  });
  expect(parsed.errors).toEqual([]);
  return normalizeRows(parsed.data);
}

describe('stable user ID attribution', () => {
  it('maps user_id by header, preserves string IDs, and merges aliases across every account artifact', () => {
    const userId = 'test-id-9007199254740993';
    const rows = parseCsvRows([
      'model,user_id,quantity,username,date,unit_type,total_monthly_quota,gross_amount,discount_amount,net_amount,input,sku',
      `Code Review model,${userId},2,test-user-one,2026-06-01,ai-credits,${PRICING.BUSINESS_AI_CREDIT_QUOTA},0.02,0.01,0.01,100,copilot_ai_credit`,
      `Code Review model,${userId},3,test-user-two,2026-06-02,ai-credits,,0.02,0.01,0,25,copilot_ai_credit`,
    ].join('\n'));

    const result = ingestRows(rows);
    const usage = result.outputs.usage as UsageArtifacts;
    const quota = result.outputs.quota as QuotaArtifacts;
    const billing = result.outputs.billing as BillingArtifacts;
    const tokens = result.outputs.tokens as TokenArtifacts;
    const detailPages = result.outputs.detailPages as DetailPagesArtifacts;
    const daily = result.outputs.dailyBuckets as { dailyUserTotals: Map<string, Map<string, number>> };
    const billingPages = result.outputs.billingPages as {
      codeReview: Map<string, { user: string; quantity: number; gross: number; included: number; additional: number }>;
    };
    const accountKey = `user_id:${userId}`;

    expect(usage.users).toEqual([
      expect.objectContaining({
        user: 'test-user-one',
        userKey: accountKey,
        userId,
        totalCredits: 5,
      }),
    ]);
    expect(quota.quotaByUser.get(accountKey)).toBe(PRICING.BUSINESS_AI_CREDIT_QUOTA);
    expect(billing.userMap.get(accountKey)).toMatchObject({
      user: 'test-user-one',
      userKey: accountKey,
      userId,
      quantity: 5,
      gross: 0.04,
      discount: 0.02,
      net: 0.01,
    });
    expect(tokens.byUser.get(accountKey)).toMatchObject({ inputTokens: 125 });
    expect(daily.dailyUserTotals.get('2026-06-01')?.get(accountKey)).toBe(2);
    expect(daily.dailyUserTotals.get('2026-06-02')?.get(accountKey)).toBe(3);
    expect(billingPages.codeReview.get(accountKey)).toMatchObject({
      user: 'test-user-one',
      quantity: 5,
      gross: 0.04,
      included: 0.02,
      additional: 0.01,
    });

    const detail = selectUserDetails(detailPages, accountKey);
    expect(detail.details.totals).toMatchObject({ quantity: 5, gross: 0.04, discount: 0.02, net: 0.01 });
    expect(detail.tokens.totals).toMatchObject({ inputTokens: 125 });
  });

  it('keeps deleted accounts with distinct IDs separate without manufacturing quota or billing values', () => {
    const rows = parseCsvRows([
      'date,username,user_id,model,quantity,unit_type',
      '2026-06-01,,test-id-deleted-one,test-model-one,2,ai-credits',
      '2026-06-02,,test-id-deleted-two,test-model-one,3,ai-credits',
    ].join('\n'));
    const result = ingestRows(rows);
    const usage = result.outputs.usage as UsageArtifacts;
    const quota = result.outputs.quota as QuotaArtifacts;
    const billing = result.outputs.billing as BillingArtifacts;
    const ids = ['test-id-deleted-one', 'test-id-deleted-two'];

    expect(usage.users.map(({ user, userId }) => [user, userId])).toEqual([
      [ids[0], ids[0]],
      [ids[1], ids[1]],
    ]);
    expect(usage.userCount).toBe(2);
    for (const id of ids) {
      expect(quota.quotaByUser.get(`user_id:${id}`)).toBe('unknown');
      expect(billing.userMap.get(`user_id:${id}`)).not.toHaveProperty('gross');
    }
    expect(billing.hasAnyBillingData).toBe(false);
    expect(usage.specialBuckets).toEqual([]);
  });

  it('keeps blank-username rows without an ID unattributed and preserves legacy username keys', () => {
    const warnings: string[] = [];
    const unattributed = normalizeRow({
      date: '2026-06-01',
      username: '',
      model: 'test-model-one',
      quantity: '2',
      unit_type: 'ai-credits',
    }, warnings);
    const [legacy] = parseCsvRows([
      'date,username,model,quantity,unit_type',
      '2026-06-02,test-user-one,test-model-one,3,ai-credits',
    ].join('\n'));

    expect(unattributed).toMatchObject({
      isUnattributedUsage: true,
      usageBucket: 'unattributed_ai_credit',
      quotaValue: 0,
    });
    expect(legacy).toMatchObject({ user: 'test-user-one' });
    expect(legacy?.userKey).toBeUndefined();
    expect(warnings).toEqual([]);
  });
});
