import type { NormalizedRow } from '@/utils/ingestion';
import { PRICING } from '@/constants/pricing';

export function makeNormalizedRow(partial: Partial<NormalizedRow> = {}): NormalizedRow {
  return {
    date: partial.date ?? partial.day ?? '2025-06-01T00:00:00Z',
    day: partial.day ?? '2025-06-01',
    user: partial.user ?? 'test-user-one',
    userKey: partial.userKey,
    userId: partial.userId,
    app_client_id: partial.app_client_id,
    reportedUsername: partial.reportedUsername,
    reportedUserId: partial.reportedUserId,
    model: partial.model ?? 'test-model',
    quantity: partial.quantity ?? 1,
    quotaRaw: partial.quotaRaw,
    quotaValue: partial.quotaValue,
    product: partial.product,
    sku: partial.sku,
    unitType: partial.unitType,
    usageUnit: partial.usageUnit,
    billingQuantity: partial.billingQuantity,
    organization: partial.organization,
    costCenter: partial.costCenter,
    appliedCostPerQuantity: partial.appliedCostPerQuantity,
    grossAmount: partial.grossAmount,
    discountAmount: partial.discountAmount,
    netAmount: partial.netAmount,
    aicQuantity: partial.aicQuantity,
    inputTokens: partial.inputTokens,
    outputTokens: partial.outputTokens,
    cacheReadTokens: partial.cacheReadTokens,
    cacheWriteTokens: partial.cacheWriteTokens,
    imageInputTokens: partial.imageInputTokens,
    imageOutputTokens: partial.imageOutputTokens,
    isUnattributedUsage: partial.isUnattributedUsage ?? false,
    usageBucket: partial.usageBucket,
  };
}

export function makeUsageRow(partial: Partial<NormalizedRow> = {}): NormalizedRow {
  return makeNormalizedRow({
    quantity: 0,
    quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA,
    quotaRaw: String(PRICING.BUSINESS_AI_CREDIT_QUOTA),
    unitType: 'ai-credits',
    usageUnit: 'ai_credit',
    ...partial,
  });
}
