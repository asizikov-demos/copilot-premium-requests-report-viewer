# Development and testing

See [Application architecture](architecture.md) for CSV ingestion, report navigation, and on-demand loading.

## Setup

Use a Node version allowed by `engines` in [`package.json`](../package.json).

```sh
npm ci
npm run dev    # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm test` | Jest unit and component tests (`test:watch`, `test:coverage` also available) |
| `npm run lint` | ESLint with Next.js Core Web Vitals and TypeScript rules; warnings fail the check |
| `npm run build` | Static export to `out/` |
| `npm run build:e2e` | Static export at the root path, for browser tests |
| `npm run test:e2e` | Playwright browser tests |

Pricing and quota values belong in [`src/constants/pricing.ts`](../src/constants/pricing.ts). Billing dates are never converted to local time.

## Browser tests

```sh
npx playwright install chromium
npm run build:e2e
npm run test:e2e
```

The tests run the root static export in Chromium, served by [`e2e/serve.mjs`](../e2e/serve.mjs) on port 4173 (`E2E_PORT` to change). The browser runs in the `America/Los_Angeles` timezone so that converting a billing date to local time would fail the tests.

The tests fail on console errors. Only the failed-download test in [`navigation.spec.ts`](../e2e/navigation.spec.ts) allows the errors it causes on purpose.

Components that load a section on demand render it only after the download. Component tests that render the dashboard call `preloadReportCode()` from [`reportViews.ts`](../src/components/analysis/reportViews.ts) in `beforeAll` so the sections render synchronously.

`e2e/serve.mjs` sends the same content security policy as the live site. The live policy is a Cloudflare rule outside this repo: change both together.

## Base path and deployment

The app is a Next.js static export ([`next.config.ts`](../next.config.ts)). In production builds, the base path comes from [`src/constants/deployment.ts`](../src/constants/deployment.ts): by default the original GitHub Pages path, or `NEXT_PUBLIC_BASE_PATH` when set (`/` for a root deployment). On the GitHub Pages copy, a dismissible notice points visitors to https://ai-usage.cloud-eng.nl/.

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs on pull requests and on pushes to `main`. Pull requests into `main` must pass the `test`, `build`, `lint` and `e2e` checks. Pushes to `main` deploy to GitHub Pages and, with a root base path, to the live site.
