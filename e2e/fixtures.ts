import { expect, test as base, type Page } from '@playwright/test';

/**
 * Fails any test that logs a console error, throws in the page, violates the
 * content security policy or requests another origin.
 */
export const test = base.extend<{ pageProblems: string[] }>({
  pageProblems: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    const origin = new URL(baseURL ?? '').origin;

    page.on('pageerror', error => problems.push(`Page error: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') problems.push(`Console error: ${message.text()}`);
    });
    page.on('request', request => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) {
        problems.push(`Request to another origin: ${request.url()}`);
      }
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', event => {
        console.error(`CSP violation: ${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`);
      });
    });

    await use(problems);

    expect(problems, 'page errors, console errors, CSP violations or cross-origin requests').toEqual([]);
  }, { auto: true }],
});

export { expect };

export async function openUploader(page: Page): Promise<void> {
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("worker-src 'self'");
  await expect(page.getByRole('heading', { name: 'GitHub Copilot AI Usage' })).toBeVisible();
}

export async function chooseFile(page: Page, path: string): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(path);
}

export function reportInfo(page: Page) {
  return page.getByRole('region', { name: 'Report information' });
}

/** Alerts with content; Next.js also renders an empty route announcer alert. */
export function visibleAlerts(page: Page) {
  return page.getByRole('alert').filter({ hasText: /\S/ });
}

/** The "N AI Credits" total on the overview's billing card. */
export function creditsTotal(page: Page, credits: string) {
  return page.getByRole('paragraph').filter({ hasText: new RegExp(`^${credits.replaceAll('.', '\\.')} AI Credits$`) });
}
