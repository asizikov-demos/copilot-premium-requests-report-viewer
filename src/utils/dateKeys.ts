/**
 * Enumerate dates (inclusive) between start and end (UTC).
 * Both start and end should be in YYYY-MM-DD format.
 * Returns an array of date strings in YYYY-MM-DD format.
 */
export function enumerateDatesInclusive(start: string, end: string): string[] {
  const out: string[] = [];
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  for (let d = new Date(startDate); d.getTime() <= endDate.getTime(); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * UTC calendar day count for a billing month.
 */
export function daysInUtcMonth(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  const lookupYear = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) && year < 100
    ? year + 400
    : year;
  return new Date(Date.UTC(lookupYear, month, 0)).getUTCDate();
}

/**
 * Full UTC calendar days for the report's single billing month, not today's month.
 */
export function buildBillingMonthDates(month: string | undefined): string[] {
  if (month === undefined) return [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new RangeError(`Invalid billing month: ${month}`);
  }
  const start = `${month}-01`;
  const end = `${month}-${String(daysInUtcMonth(month)).padStart(2, '0')}`;
  return enumerateDatesInclusive(start, end);
}
