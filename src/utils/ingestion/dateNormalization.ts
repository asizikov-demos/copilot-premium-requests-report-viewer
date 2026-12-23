/**
 * Date normalization for CSV ingestion.
 *
 * Different versions of the GitHub Copilot usage report encode the `date`
 * column differently:
 *  - Legacy / current export: ISO `YYYY-MM-DD` (optionally with a time suffix).
 *  - Newer AI Usage report:   US `M/D/YY` (e.g. `5/29/26`).
 *
 * Downstream code assumes the first 10 characters of the date are ISO
 * `YYYY-MM-DD`. This module converts any supported input into that shape using
 * pure string math only — it never allocates a `Date`, which both avoids
 * per-row overhead and sidesteps the local-timezone interpretation that
 * `new Date("5/29/26")` would apply (violating the app's UTC-only rule).
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const US_SLASH_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;

/** Two-digit years in the US format are assumed to be in the 2000s. */
const TWO_DIGIT_YEAR_BASE = 2000;

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function isValidMonthDay(year: number, month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function normalizeDateToIso(value: string): string | null {
  const trimmed = value.trim();
  const iso = ISO_DATE.exec(trimmed);
  if (iso) {
    if (!isValidMonthDay(Number(iso[1]), Number(iso[2]), Number(iso[3]))) return null;
    return trimmed.slice(0, 10);
  }

  const match = US_SLASH_DATE.exec(trimmed);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = match[3].length === 2 ? TWO_DIGIT_YEAR_BASE + Number(match[3]) : Number(match[3]);
  if (!isValidMonthDay(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}
