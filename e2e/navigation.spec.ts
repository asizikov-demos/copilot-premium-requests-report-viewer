import type { Page } from '@playwright/test';

import { HEADER, csvRow, writeCsv } from './csv';
import { chooseFile, creditsTotal, expect, openUploader, reportInfo, test } from './fixtures';

function sections(page: Page) {
  return page.getByRole('navigation', { name: 'Report sections' });
}

async function openSection(page: Page, name: string) {
  await sections(page).getByRole('button', { name, exact: true }).click();
}

async function loadSample(page: Page) {
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await expect(reportInfo(page)).toContainText('File: ai-credits-example.csv');
}

/** The address, page title and history state must never contain a name from the report. */
async function expectPrivate(page: Page, name: string) {
  expect(page.url()).not.toContain(name);
  expect(page.url()).not.toContain(encodeURIComponent(name));
  expect(await page.title()).not.toContain(name);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain(name);
}

const uploaderHeading = (page: Page) => page.getByRole('heading', { name: 'GitHub Copilot AI Usage' });
const userLinks = (page: Page) => page.locator('tbody th[scope="row"] button');

test('Back and Forward move between sections and a user, keeping the list as it was', async ({ page }) => {
  await openUploader(page);
  await loadSample(page);
  await expect(page).toHaveURL(/\/#\/overview$/);
  await expect(page).toHaveTitle('Overview · AI Usage Report Viewer');

  await openSection(page, 'Users');
  await expect(page).toHaveURL(/#\/users$/);
  await page.getByRole('button', { name: /^Plan/ }).click();
  await page.getByRole('button', { name: 'Page 2' }).click();
  const user = userLinks(page).nth(2);
  const name = (await user.textContent())!.trim();
  await user.click();

  const header = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(header).toContainText(name);
  await expect(page).toHaveURL(/#\/users\/\d+$/);
  await expect(page).toHaveTitle('User details · AI Usage Report Viewer');
  await expectPrivate(page, name);

  await page.goBack();
  await expect(page).toHaveURL(/#\/users$/);
  await expect(page.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  await expect(userLinks(page).filter({ hasText: name })).toBeFocused();

  await page.goForward();
  await expect(header).toContainText(name);
  // The breadcrumb returns to the existing list entry instead of adding one.
  const length = await page.evaluate(() => history.length);
  await header.getByRole('button', { name: 'users', exact: true }).click();
  await expect(page).toHaveURL(/#\/users$/);
  expect(await page.evaluate(() => history.length)).toBe(length);

  await page.goBack();
  await expect(page).toHaveURL(/#\/overview$/);
  await expect(creditsTotal(page, '181,512.09')).toBeVisible();
  await page.goBack();
  await expect(uploaderHeading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // The report stays in memory, so Forward brings it back.
  await page.goForward();
  await expect(reportInfo(page)).toContainText('File: ai-credits-example.csv');
  await page.goForward();
  await expect(page.getByText('Showing 91 of 91 users')).toBeVisible();
});

test('opening or reloading a report address without a report shows the uploader', async ({ page }) => {
  await page.goto('/#/users/3');
  await expect(uploaderHeading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await loadSample(page);
  await openSection(page, 'Insights');
  await page.getByRole('button', { name: /^Power users/ }).click();
  await expect(page).toHaveURL(/#\/insights\/power-users$/);

  await page.reload();
  await expect(uploaderHeading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(reportInfo(page)).toHaveCount(0);
});

test('a ranked consumer opens user details and the breadcrumb returns to AI Usage', async ({ page }) => {
  await openUploader(page);
  await loadSample(page);
  await openSection(page, 'AI Usage');

  const consumers = page.getByRole('table', { name: 'Top AI Credit Consumers' });
  const account = consumers.getByRole('rowheader').first().getByRole('button');
  const name = (await account.textContent())!.trim();
  await account.click();

  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(breadcrumb).toContainText(name);
  await expect(page).toHaveURL(/#\/users\/\d+$/);
  await expectPrivate(page, name);

  await breadcrumb.getByRole('button', { name: 'AI Usage', exact: true }).click();
  await expect(page).toHaveURL(/#\/ai-usage$/);
  await expect(consumers.getByRole('button', { name, exact: true })).toBeFocused();
});

test('the organization filter stays above the sticky Users column', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 700, height: 1000 });
  await openUploader(page);
  const rows = Array.from({ length: 16 }, (_, index) => csvRow({
    username: `test-user-${index}`,
    organization: `test-org-${index}`,
  }));
  await chooseFile(page, writeCsv(testInfo, 'organizations.csv', HEADER + rows.join('')));
  await page.getByRole('button', { name: 'Navigate to section: Overview' }).click();
  await page.getByRole('menuitemradio', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'Show Table', exact: true }).click();

  const stickyHeader = page.getByRole('columnheader', { name: 'User', exact: true });
  await expect(stickyHeader).toBeVisible();
  await page.getByRole('button', { name: /^Organization / }).click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();

  const headerBounds = (await stickyHeader.boundingBox())!;
  const listBounds = (await list.boundingBox())!;
  const left = Math.max(headerBounds.x, listBounds.x);
  const right = Math.min(headerBounds.x + headerBounds.width, listBounds.x + listBounds.width);
  const top = Math.max(headerBounds.y, listBounds.y);
  const bottom = Math.min(headerBounds.y + headerBounds.height, listBounds.y + listBounds.height);
  expect(right).toBeGreaterThan(left);
  expect(bottom).toBeGreaterThan(top);
  expect(await list.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  })).toBe(true);
});

test('a new report never reopens the previous one from history', async ({ page }, testInfo) => {
  await openUploader(page);
  await loadSample(page);
  await openSection(page, 'Models');
  await page.getByRole('button', { name: 'New Report' }).click();
  await expect(uploaderHeading(page)).toBeVisible();

  await chooseFile(page, writeCsv(testInfo, 'second.csv', HEADER + csvRow() + csvRow({ username: 'test-user-two' })));
  await expect(reportInfo(page)).toContainText('File: second.csv');

  await page.goBack();
  await expect(uploaderHeading(page)).toBeVisible();
  // These entries belonged to the sample report; they now show the uploader.
  await page.goBack();
  await expect(uploaderHeading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(reportInfo(page)).toHaveCount(0);
});

test('an address for a section the report lacks shows Overview', async ({ page }, testInfo) => {
  await openUploader(page);
  const contents = HEADER + csvRow({ organization: '', cost_center_name: '' });
  await chooseFile(page, writeCsv(testInfo, 'plain.csv', contents));
  await expect(reportInfo(page)).toContainText('File: plain.csv');
  await expect(sections(page).getByRole('button', { name: 'Cost Centers' })).toHaveCount(0);

  await page.evaluate(() => { location.hash = '#/cost-centers'; });
  await expect(page).toHaveURL(/#\/overview$/);
  await expect(creditsTotal(page, '2.00')).toBeVisible();
});

test('a section that fails to download can be retried without losing the report', async ({ page, pageProblems }) => {
  // Download sections only on demand so the failure happens when Insights opens.
  await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
  let failing = false;
  await page.route('**/_next/static/chunks/*.js', route => (
    failing ? route.fulfill({ status: 404, body: 'Not found' }) : route.continue()
  ));

  await openUploader(page);
  await loadSample(page);
  await expect(creditsTotal(page, '181,512.09')).toBeVisible();

  failing = true;
  await openSection(page, 'Insights');
  const error = page.getByText('Could not load Insights');
  await expect(error).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(reportInfo(page)).toContainText('File: ai-credits-example.csv');

  await openSection(page, 'Overview');
  await expect(creditsTotal(page, '181,512.09')).toBeVisible();

  await openSection(page, 'Insights');
  await expect(error).toBeVisible();
  failing = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Consumption Insights' })).toBeVisible();

  // Only the failed downloads and the error they caused were logged.
  const unexpected = pageProblems.filter(problem => !/404 \(Not Found\)|ModuleDownloadError/.test(problem));
  pageProblems.splice(0, pageProblems.length, ...unexpected);
});
