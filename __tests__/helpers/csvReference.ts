import Papa from 'papaparse';

import { UNASSIGNED_BILLING_GROUP } from '@/utils/ingestion/types';

/**
 * Totals computed straight from CSV text with plain arithmetic, independent of normalizeRow and
 * the aggregators, so parity tests can say which scope and figure disagree.
 */
export interface ReferenceRow {
  user: string;
  product: string;
  sku: string;
  organization: string;
  costCenter: string;
  model: string;
  day: string;
  credits: number;
  gross: number;
  discount: number;
  net: number;
  quota: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export function parseReferenceRows(csv: string): ReferenceRow[] {
  return Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true }).data.map(row => ({
    user: row.username,
    product: row.product ?? '',
    sku: row.sku ?? '',
    organization: row.organization || UNASSIGNED_BILLING_GROUP,
    costCenter: row.cost_center_name || UNASSIGNED_BILLING_GROUP,
    model: row.model,
    // Billing dates are UTC; the calendar day is the first ten characters of the source value.
    day: row.date.slice(0, 10),
    credits: Number(row.quantity),
    gross: Number(row.gross_amount || 0),
    discount: Number(row.discount_amount || 0),
    net: Number(row.net_amount || 0),
    quota: row.total_monthly_quota ?? '',
    inputTokens: Number(row.input || 0),
    outputTokens: Number(row.output || 0),
    cacheReadTokens: Number(row.cache_read || 0),
    cacheWriteTokens: Number(row.cache_write || 0),
  }));
}

/** Rounds away summation-order noise so differing figures show up as readable diffs. */
export function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

type SummedField = 'credits' | 'gross' | 'discount' | 'net'
  | 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheWriteTokens';

export function sumBy(
  rows: readonly ReferenceRow[], key: 'user' | 'organization' | 'costCenter' | 'model' | 'day', field: SummedField = 'credits',
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) totals[row[key]] = (totals[row[key]] ?? 0) + row[field];
  return roundValues(totals);
}

/** Unavailable (`null`) amounts stay `null`, so they never match a reference total. */
export function roundValues<T extends number | null>(totals: Record<string, T>): Record<string, T | number> {
  return Object.fromEntries(Object.entries(totals).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => [key, value === null ? value : round(value)]));
}

export function sumField(rows: readonly ReferenceRow[], field: SummedField): number {
  return round(rows.reduce((total, row) => total + row[field], 0));
}
