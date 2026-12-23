import { writeFileSync } from 'node:fs';

import type { TestInfo } from '@playwright/test';

const COLUMNS = [
  'date', 'username', 'product', 'sku', 'model', 'quantity', 'unit_type', 'applied_cost_per_quantity',
  'gross_amount', 'discount_amount', 'net_amount', 'total_monthly_quota', 'organization', 'repository',
  'cost_center_name', 'aic_quantity', 'aic_gross_amount', 'input', 'output', 'cache_read', 'cache_write',
] as const;

type Column = typeof COLUMNS[number];

export const HEADER = `${COLUMNS.join(',')}\n`;

/** One AI Credit row worth 2 credits ($0.02 gross and net); override any column. */
export function csvRow(values: Partial<Record<Column, string>> = {}): string {
  const row: Record<Column, string> = {
    date: '2026-06-11',
    username: 'test-user-one',
    product: 'copilot',
    sku: 'copilot_ai_credit',
    model: 'Claude Sonnet 4.5',
    quantity: '2',
    unit_type: 'ai-credits',
    applied_cost_per_quantity: '0.01',
    gross_amount: '0.02',
    discount_amount: '0',
    net_amount: '0.02',
    total_monthly_quota: '1900',
    organization: 'test-org-one',
    repository: '',
    cost_center_name: 'test-cost-center-one',
    aic_quantity: '2',
    aic_gross_amount: '0.02',
    input: '100',
    output: '50',
    cache_read: '1000',
    cache_write: '0',
    ...values,
  };
  return `${COLUMNS.map(column => quote(row[column])).join(',')}\n`;
}

function quote(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Writes a real file so Chromium sees the same path when it is picked again. */
export function writeCsv(testInfo: TestInfo, name: string, contents: string | Buffer): string {
  const path = testInfo.outputPath(name);
  writeFileSync(path, contents);
  return path;
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

export function formatAmount(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
