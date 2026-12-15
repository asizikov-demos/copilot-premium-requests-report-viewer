/**
 * Row normalization utility.
 * Converts raw CSV row into standardized NormalizedRow for aggregators.
 */

import { parseQuotaValue } from '@/utils/analytics/quota';
import type { CSVData } from '@/types/csv';
import { resolveUsageModel } from '@/utils/productClassification';
import { getUsageUnitKind } from '@/utils/unitType';

import { normalizeDateToIso } from './dateNormalization';
import { skipRow, warnAboutValue, type RowWarnings } from './diagnostics';
import { parseTokenCounts } from './tokenFields';
import {
  NormalizedRow,
  UNATTRIBUTED_AI_CREDIT_BUCKET,
} from './types';

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function isBlank(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function parseDecimal(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (!DECIMAL.test(text)) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

function parseMoney(value: unknown, column: string, warnings: RowWarnings): number | undefined {
  const amount = parseDecimal(value);
  if (amount === undefined && !isBlank(value)) warnAboutValue(warnings, `Invalid number in ${column}`);
  return amount;
}

/** Normalize one row, using a prevalidated source day when provided. */
export function normalizeRow(
  raw: CSVData | Record<string, unknown>,
  warnings: RowWarnings,
  normalizedDay?: string | null,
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
  const skuValue = typeof sku === 'string' ? sku : undefined;
  const usageModel = resolveUsageModel(typeof model === 'string' ? model : undefined, skuValue);

  if (typeof date !== 'string' || !date.trim() || (sourceUsername === undefined && appClientId === undefined)
    || usageModel === undefined || isBlank(quantity)) {
    return skipRow(warnings, 'missingRequiredFields');
  }

  const isoDate = normalizedDay === undefined ? normalizeDateToIso(date) : normalizedDay;
  if (isoDate === null) return skipRow(warnings, 'invalidDate');

  const qty = parseDecimal(quantity);
  if (qty === undefined) return skipRow(warnings, 'invalidQuantity');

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
    warnAboutValue(warnings, `Unsupported usage unit in CSV: expected AI Credits, received ${unitType ?? skuValue ?? 'no unit or SKU'}`);
    return null;
  }
  const isUnattributedUsage = trimmedUsername.length === 0 && userId === undefined && appClientId === undefined;
  const usageBucket = isUnattributedUsage ? UNATTRIBUTED_AI_CREDIT_BUCKET : undefined;

  // Parse quota if present
  const quotaValue = isUnattributedUsage
    ? 0
    : appClientId === undefined && total_monthly_quota && typeof total_monthly_quota === 'string'
      ? parseQuotaValue(total_monthly_quota)
      : undefined;
  
  const grossAmountValue = parseMoney(gross_amount, 'gross_amount', warnings);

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
    appliedCostPerQuantity: parseMoney(applied_cost_per_quantity, 'applied_cost_per_quantity', warnings),
    grossAmount: grossAmountValue,
    discountAmount: parseMoney(discount_amount, 'discount_amount', warnings),
    netAmount: parseMoney(net_amount, 'net_amount', warnings),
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
