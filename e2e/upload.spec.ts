import { HEADER, csvRow, formatAmount, formatCount, writeCsv } from './csv';
import { chooseFile, creditsTotal, expect, openUploader, reportInfo, test, visibleAlerts } from './fixtures';

const CHUNK_SIZE = 1024 * 1024;

test('loads the bundled sample report with correct totals', async ({ page }) => {
  await openUploader(page);
  await page.getByRole('button', { name: 'Try with sample data' }).click();

  const info = reportInfo(page);
  await expect(info).toContainText('File: ai-credits-example.csv');
  await expect(info).toContainText('Report window: 2025-10-01 to 2025-10-31');
  await expect(info).toContainText('Total rows: 1,693');
  await expect(creditsTotal(page, '181,512.09')).toBeVisible();
  await expect(page.getByLabel('billing-summary')).toContainText('Gross cost$1,815.12');
  await expect(page.getByLabel('billing-summary')).toContainText('$408.44');
  await expect(visibleAlerts(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Users', exact: true }).click();
  await expect(page.getByText('Showing 91 of 91 users')).toBeVisible();

  // The browser runs behind UTC, so a local-time conversion would label the 1st as Sep 30.
  await page.getByRole('button', { name: 'Models', exact: true }).click();
  const dailyRows = page.getByRole('table', { name: 'Daily consumption' }).getByRole('button', { expanded: false });
  await expect(dailyRows.first()).toHaveText('Oct 1, 2025');
  await expect(dailyRows.filter({ hasText: 'Sep 30, 2025' })).toHaveCount(0);
});

test('keeps a multi-byte name intact across the 1 MiB read boundary', async ({ page }, testInfo) => {
  const username = 'test-user-zoë';
  const row = csvRow({ username });
  const rowBytes = Buffer.byteLength(row);
  const nameOffset = Buffer.byteLength(row.slice(0, row.indexOf('ë')));

  const rows = [HEADER];
  let size = Buffer.byteLength(HEADER);
  while (size + 2 * rowBytes + nameOffset < CHUNK_SIZE - 1) {
    rows.push(row);
    size += rowBytes;
  }
  // Pad one row so the first byte of "ë" is the last byte of the first chunk.
  const padding = CHUNK_SIZE - 1 - nameOffset - size - rowBytes;
  rows.push(csvRow({ username, repository: 'r'.repeat(padding) }));
  for (let i = 0; i < 100; i++) rows.push(row);

  const contents = Buffer.from(rows.join(''));
  expect(contents.subarray(CHUNK_SIZE - 1, CHUNK_SIZE + 1)).toEqual(Buffer.from('ë'));
  const rowCount = rows.length - 1;

  await openUploader(page);
  await chooseFile(page, writeCsv(testInfo, 'boundary.csv', contents));

  await expect(reportInfo(page)).toContainText(`Total rows: ${formatCount(rowCount)}`);
  await expect(creditsTotal(page, formatAmount(rowCount * 2))).toBeVisible();

  await page.getByRole('button', { name: 'Users', exact: true }).click();
  await expect(page.getByText('Showing 1 of 1 users')).toBeVisible();
  const users = page.getByRole('table', { name: 'Users' });
  const userRow = users.getByRole('row').filter({ has: page.getByRole('rowheader', { name: username, exact: true }) });
  await expect(userRow).toContainText(formatAmount(rowCount * 2));
});

test('loads a corrected file picked again after an error', async ({ page }, testInfo) => {
  await openUploader(page);
  const path = writeCsv(testInfo, 'usage.csv', HEADER);
  await chooseFile(page, path);

  await expect(visibleAlerts(page)).toContainText('CSV file is empty');
  await expect(reportInfo(page)).toHaveCount(0);

  writeCsv(testInfo, 'usage.csv', HEADER + csvRow() + csvRow({ username: 'test-user-two' }) + csvRow());
  await chooseFile(page, path);

  await expect(reportInfo(page)).toContainText('File: usage.csv');
  await expect(reportInfo(page)).toContainText('Total rows: 3');
  await expect(creditsTotal(page, '6.00')).toBeVisible();
});

test('reports skipped rows and lets the warning be dismissed', async ({ page }, testInfo) => {
  const contents = HEADER
    + csvRow()
    + csvRow({ quantity: '1,234.5' })
    + csvRow({ username: 'test-user-two', quantity: '3.5', gross_amount: '0.035', net_amount: '0.035' })
    + 'not-a-date,test-user-one\n'
    + csvRow({ date: 'not-a-date' })
    + csvRow({ username: 'test-user-two' });

  await openUploader(page);
  await chooseFile(page, writeCsv(testInfo, 'mixed.csv', contents));

  const warning = visibleAlerts(page);
  await expect(warning).toContainText(
    'Skipped 3 rows (too few fields: 1; invalid date: 1; invalid quantity: 1). '
    + 'Totals may be incomplete; use decimals without thousands separators.',
  );
  await expect(reportInfo(page)).toContainText('Total rows: 3');
  await expect(creditsTotal(page, '7.50')).toBeVisible();

  await warning.getByRole('button', { name: /dismiss/i }).click();
  await expect(warning).toHaveCount(0);
  await expect(reportInfo(page)).toContainText('File: mixed.csv');

  await page.getByRole('button', { name: 'Users', exact: true }).click();
  await expect(page.getByText('Showing 2 of 2 users')).toBeVisible();
});
