import type { SkippedRowReason } from './types';

export const UNREADABLE_TEXT_WARNING = 'Some text could not be read. Names may be incorrect.';

export const SKIPPED_ROW_LABELS: Record<SkippedRowReason, string> = {
  tooFewFields: 'too few fields',
  tooManyFields: 'too many fields',
  missingRequiredFields: 'missing required fields',
  invalidDate: 'invalid date',
  invalidQuantity: 'invalid quantity',
  premiumRequest: 'premium requests',
};

interface RowDiagnostics {
  skip(reason: SkippedRowReason): void;
  warn(message: string): void;
}

export type RowWarnings = string[] | RowDiagnostics;

export function warnAboutValue(warnings: RowWarnings, message: string): void {
  if (Array.isArray(warnings)) warnings.push(message);
  else warnings.warn(message);
}

export function skipRow(warnings: RowWarnings, reason: SkippedRowReason): null {
  if (Array.isArray(warnings)) warnings.push(`Skipped row: ${SKIPPED_ROW_LABELS[reason]}`);
  else warnings.skip(reason);
  return null;
}
