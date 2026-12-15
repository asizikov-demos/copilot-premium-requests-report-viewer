/**
 * Row normalization utility.
 * Converts raw CSV row into standardized NormalizedRow for aggregators.
 */

import { parseQuotaValue } from '@/utils/analytics/quota';
import type { CSVData } from '@/types/csv';
import { resolveUsageModel } from '@/utils/productClassification';
import { getUsageUnitKind } from '@/utils/unitType';

import { normalizeDateToIso, type DateNormalizer } from './dateNormalization';
import { parseTokenCounts } from './tokenFields';
import {
  NormalizedRow,
  UNATTRIBUTED_AI_CREDIT_BUCKET,
} from './types';

/**
 * Normalize a raw CSV row object into a typed, validated structure.
 * Returns null if row is invalid or missing required fields.
 *
 * `options.normalizeDate` lets the streaming orchestrator inject a date parser
 * selected once from the first row. When omitted, each value is detected
 * individually via `normalizeDateToIso`.
 */
export function normalizeRow(
  raw: CSVData | Record<string, unknown>,
  warnings: string[],
  options: { normalizeDate?: DateNormalizer } = {}
): NormalizedRow | null {
  const rawRecord = raw as Record<string, unknown>;
  const {
    date,
    username,
    user_id,
    model,
    quantity,
    total_monthly_quota,
    product,
    sku,
    unit_type,
    organization,
    cost_center_name,
    applied_cost_per_quantity,
    gross_amount,
    discount_amount,
    net_amount,
    app_client_id,
    image_input,
    image_output,
  } = rawRecord;
  const appClientId = typeof app_client_id === 'string' && app_client_id.trim() !== '' ? app_client_id : undefined;
  const sourceUsername = typeof username === 'string' ? username : undefined;
  const attribution = appClientId === undefined ? `user=${sourceUsername}` : `app_client_id=${appClientId}`;
  const skuValue = typeof sku === 'string' ? sku : undefined;
  const usageModel = resolveUsageModel(typeof model === 'string' ? model : undefined, skuValue);

  // Type guard and validate required fields
  if (typeof date !== 'string' || (sourceUsername === undefined && appClientId === undefined) || usageModel === undefined || quantity == null) {
    return null;
  }

  // Normalize the date into ISO YYYY-MM-DD so downstream code can rely on it.
  const normalizeDate = options.normalizeDate ?? normalizeDateToIso;
  const isoDate = normalizeDate(date);
  if (isoDate === null) {
    warnings.push(`Unrecognized date format for ${attribution} date=${date}`);
    return null;
  }

  const trimmedUsername = sourceUsername?.trim() ?? '';
  const userId = typeof user_id === 'string' && user_id.trim() !== '' ? user_id : undefined;
  const userKey = appClientId !== undefined ? `app_client_id:${appClientId}`
    : userId !== undefined ? `user_id:${userId}`
    : /^(user_id|username|app_client_id):/.test(trimmedUsername) ? `username:${trimmedUsername}`
    : undefined;
  const displayUser = appClientId ?? (trimmedUsername || userId || '');
  const unitType = typeof unit_type === 'string' && unit_type.trim() !== '' ? unit_type.trim() : undefined;
  const usageUnit = getUsageUnitKind(unitType, skuValue);
  if (usageUnit === 'unknown') {
    warnings.push(`Unsupported usage unit at date=${date}: expected AI Credits, received ${unitType ?? skuValue ?? 'no unit or SKU'}`);
    return null;
  }
  const isUnattributedUsage = trimmedUsername.length === 0 && userId === undefined && appClientId === undefined;
  const usageBucket = isUnattributedUsage ? UNATTRIBUTED_AI_CREDIT_BUCKET : undefined;

  // Parse quantity
  const parsedQty = typeof quantity === 'number' ? quantity : parseFloat(String(quantity));
  if (Number.isNaN(parsedQty)) {
    warnings.push(`Invalid quantity for ${attribution} date=${date}`);
    return null;
  }
  const qty = parsedQty;
  
  // Parse quota if present
  const quotaValue = isUnattributedUsage
    ? 0
    : appClientId === undefined && total_monthly_quota && typeof total_monthly_quota === 'string'
      ? parseQuotaValue(total_monthly_quota)
      : undefined;
  
  // Parse billing numeric fields (ignore if unparsable)
  const parseNum = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isNaN(n) ? undefined : n;
  };
  const grossAmountValue = parseNum(gross_amount);

  return {
    date: isoDate,
    day: isoDate, // YYYY-MM-DD, UTC preserved (no timezone conversion)
    user: displayUser,
    userKey,
    userId: appClientId === undefined ? userId : undefined,
    ...(appClientId !== undefined ? {
      reportedUsername: trimmedUsername || undefined,
      reportedUserId: userId,
    } : {}),
    model: usageModel,
    quantity: qty,
    billingQuantity: qty,
    quotaRaw: isUnattributedUsage
      ? '0'
      : typeof total_monthly_quota === 'string'
        ? total_monthly_quota
        : undefined,
    quotaValue,
    product: typeof product === 'string' ? product : undefined,
    sku: skuValue,
    unitType,
    usageUnit,
    organization: typeof organization === 'string' ? organization : undefined,
    costCenter: typeof cost_center_name === 'string' ? cost_center_name : undefined,
    appliedCostPerQuantity: parseNum(applied_cost_per_quantity),
    grossAmount: grossAmountValue,
    discountAmount: parseNum(discount_amount),
    netAmount: parseNum(net_amount),
    aicQuantity: qty,
    aicGrossAmount: grossAmountValue,
    app_client_id: appClientId,
    image_input: typeof image_input === 'string' ? image_input : undefined,
    image_output: typeof image_output === 'string' ? image_output : undefined,
    isUnattributedUsage,
    usageBucket,
    ...parseTokenCounts(rawRecord, warnings),
  };
}
