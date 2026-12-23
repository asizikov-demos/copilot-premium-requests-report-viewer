# AI Usage Report Viewer

Analyze GitHub Copilot AI Credit billing exports. See per-user consumption, quota tracking, model and token breakdowns, and billed costs — all processed locally in your browser.

## Live Demo

Try the Sample Data option on the upload screen to see how it works without needing to upload your own report.

**Live App:** https://ai-usage.cloud-eng.nl/

![Screenshot of the AI Usage Report Viewer upload screen](readme/03-app-overview.png)

## Features

- Per-user AI Credit consumption and monthly quota status
- Model usage distribution in a flat-color treemap (tile area proportional to AI Credits), plus token breakdowns
- Model Usage Trends includes four AI Credit ring charts for Auto and Fusion (Standard, High, Max), with prefix-trimmed model names and gross USD costs in compact legends (reported AI Credit gross amounts, or credit value at the configured rate when absent)
- Billed costs and daily included vs. additional usage in USD
- Cost center and organization breakdowns
- Consumption groups, feature adoption insights, and recommendations
- Light (default) and GitHub Dimmed themes, switchable from the header before or after upload

Upload a report covering one calendar month to compare consumption against known quotas.
Daily charts use UTC billing dates. Cost charts appear only when monetary data
is available; token views appear when token counts are reported.
Model ring cards keep a consistent height. Legends show the top five models;
expanding reveals the rest in a scrollable list without resizing the card.
Empty buckets explain the absence of usage for the selected period.

The viewer restores your saved theme after loading, without resetting report
filters or navigation. Only this preference is saved in browser local storage
(`copilot-billing-theme`), not your report. If storage is unavailable, the toggle
still works for the current visit. Printing temporarily uses Light for legibility
and then restores your selected theme.

## Supported CSV Format

This application supports AI Credit rows in the GitHub Copilot expanded billing export format. A request-only export is rejected; in a mixed export, transitional premium-request rows are ignored so they cannot contaminate AI Credit totals.

Reports must cover a **single calendar month**, identified as `YYYY-MM` from the
source date column without timezone conversion. The upload stops as soon as a
second month appears and displays an error; export each billing month separately.
Dates may be ISO dates/timestamps or US `M/D/YY` / `M/D/YYYY` dates.

Get your report from the expanded billing export in Copilot spending or enterprise
usage dashboards. Reports may include an optional `user_id` column adjacent to `username`; the viewer preserves it as a string for stable account attribution. See the official [GitHub Copilot usage and entitlements documentation](https://docs.github.com/en/enterprise-cloud@latest/copilot/managing-copilot/monitoring-usage-and-entitlements/monitoring-your-copilot-usage-and-entitlements).

### Example
```csv
date,username,user_id,app_client_id,product,sku,model,quantity,unit_type,applied_cost_per_quantity,gross_amount,discount_amount,net_amount,total_monthly_quota,organization,repository,cost_center_name,aic_quantity,aic_gross_amount,input,output,cache_read,cache_write
2026-06-01,test-user-one,test-id-one,,copilot,copilot_ai_credit,Claude Sonnet 4.5,21.36,ai-credits,0.01,0.2136,0.2136,0,3900,test-org-one,,test-cost-center-one,0,0,1420,590,175000,4200
```

**Minimum required columns:**
- `date` (YYYY-MM-DD UTC day; internally normalized to midnight UTC)
- `username` (may be omitted for rows with `app_client_id`)
- `model` (may be omitted for rows with a recognized image-generation SKU)
- `quantity`
- `unit_type` (`ai-credit` or `ai-credits`) or a recognized AI-credit `sku`

**Optional billing & organizational columns** (auto-detected when present):
- `applied_cost_per_quantity`, `gross_amount`, `discount_amount`, `net_amount`
- `total_monthly_quota`
- `user_id` (opaque string; when present, account usage is grouped by this stable ID while the username remains the display name)
- `app_client_id` (opaque GitHub App client ID for server-to-server usage)
- `product`, `sku`, `organization`, `repository`, `cost_center_name`
- `aic_quantity`, `aic_gross_amount`

Copilot access, Business, and Enterprise AI Credit quota values are defined in
`src/constants/pricing.ts`. An attributed user with a reported zero quota is
classified as Copilot access; missing or unrecognized quotas remain unknown. If
zero and an included quota conflict, the latest UTC billing day wins, with zero
preferred on the same day to handle rollout artifacts. Reported discounts and
costs are retained. The export does not distinguish access through an Enterprise
Cloud license from Copilot Standalone. Commercial fields and token counts can be
omitted; the viewer does not invent missing billed amounts.

When `user_id` is present, user rows for that ID stay grouped across username changes. A user row with a blank username is shown under its user ID. Rows with no username, user ID, or app client ID remain in the unattributed usage bucket.

[GitHub Copilot server-to-server authentication](https://github.blog/changelog/2026-12-03-github-copilot-server-to-server-authentication-is-now-generally-available/) uses GitHub App installation tokens without a signed-in user. [Usage is billed to the organization where the app is installed](https://docs.github.com/copilot/how-tos/copilot-sdk/auth/server-to-server-tokens). The viewer groups these rows by `app_client_id` and shows them in account, organization, cost center, model, and billing views. Any supplied username or user ID is report metadata, not a signed-in identity. App usage is not assigned to a user's quota; exported credits and commercial amounts are not recalculated.

### Optional token columns

The ingestion pipeline accepts `input`, `output`, `cache_read`, `cache_write`,
`image_input`, and `image_output`.
It also accepts the respective compatibility aliases `total_input_tokens`,
`total_output_tokens`, `total_cache_read_tokens`, and `total_cache_creation_tokens`.

User details show a **Daily Model Usage Breakdown** table with cache success rates,
calculated as cache-read tokens divided by input plus cache-read and cache-write
tokens. Partial rates use only rows reporting all three counts. The page also includes
a **Token Usage Over Time** chart with a model selector and a **Model Consumption
Breakdown** for the selected billing period.

Missing counts display as `—`, and explicit zeros remain distinguishable in token
views. Missing or incomplete daily counts leave gaps in token charts rather than
false zeros. Image counts are shown separately from the other token types because
their overlap is not specified; they are not added to the existing token distribution.
Token-only exports are supported without inventing monetary values.

Token counts do not change AI Credits, quotas, or monetary calculations.

### Image generation

[Copilot image generation](https://github.blog/changelog/2026-12-10-image-generation-in-copilot-ga/)
uses GPT Image 2.5 Flare and is [billed separately from the session model](https://docs.github.com/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/image-generation).
Both text and image tokens count toward AI Credits. See GitHub's
[image-generation pricing reference](https://docs.github.com/copilot/reference/copilot-billing/models-and-pricing#image-generation-models)
for rates; the viewer uses the report's credit quantity and billed amounts, not
token-based estimates.

The viewer shows image generation separately when the model label or an
image-generation AI Credit SKU identifies it. When only the SKU distinguishes it,
the viewer prefixes the supplied model label with `Image Generation`, or shows
`Image Generation` if the label is absent. Image token counts stay separate from
text and cache token totals. The daily model billing table shows total AI Credits
without inferring an included/additional credit split for image generation.
The Models page marks a gross or net total unavailable if an image-generation
row contributing to that total does not report the amount. Daily Consumption
(USD) charts likewise mark each incomplete discount or net total unavailable
in the tooltip, while preserving reported zeroes.
In AI Usage, an unreported image-generation gross amount leaves the affected
group's costs and the report's gross cost shares unavailable, not zero.

### Single-month analytics

Report ingestion retains no source-row arrays. `ingestStream` validates source
dates before CSV chunks flow through `normalizeRow` and the registered
aggregators. The worker returns plain artifacts via structured clone.
`AnalysisContext` exposes these finalized artifacts directly and derives its
view models with `useArtifactAnalysis`, never by reconstructing rows.
Memory use grows with aggregate cardinality (users, models,
days, and groups), rather than the number of CSV rows.

The six core ingestion aggregators (`usage`, `quota`, `dailyBuckets`, `featureUsage`,
`billing`, and `tokens`) finalize directly to structured-clone-safe totals, Maps,
and Sets, not rows or accumulator instances. There are no month partitions,
merge selectors, or month-selection state. Billing uses the streamed commercial
totals, never recomputed amounts from retained rows.

The `billingPages` aggregator supplies organization and cost-center product
totals, distinct named users, and Cloud Agent/Code Review
billing tables. Map insertion order preserves source-order ties without
provenance metadata. User costs and consumption insights use the core billing,
usage, and quota artifacts.

The `modelDaily` page aggregator supplies product costs, Auto Mode savings, daily
commercial model totals, Auto/Fusion distributions and distinct-user sets without
retaining source rows. Model credits reuse core usage/billing artifacts. Daily
views use `buildBillingMonthDates(reportMonth)` to fill the report's complete UTC
calendar month, including inactive boundary days. Cumulative totals carry through
inactive days; missing token counts stay `null`. Report `dateRange` remains the
observed data window. Reported zero amounts and per-row cost fallbacks remain
distinct from absent billing fields.

The `detailPages` aggregator computes user, organization, and cost-center details
in that same upload pass. It retains sparse day/model/cost-center keys and packed
numeric totals, not source rows or pre-rendered tables. User token sums and
reported-row counts share these buckets; billing groups do not duplicate token
breakdowns because their detail pages do not display them. Header summaries,
consumption, product costs, daily billing rows, and group user totals are
available immediately through `AnalysisContext`. Selectors materialize only the
selected scope's sorted rows, row spans, percentages, and full-month timelines.
There is no detail worker, re-parse, upload-file cache, or detail loading state.

Detail storage grows with occupied user/day/model/cost-center combinations, not
report byte size. The synthetic scaling test feeds 620,000 rows for 1,000 users,
31 days, and four models, and checks that five repetitions occupy essentially
the same space as one. More models or cost centers still increase aggregate
memory; worker structured cloning temporarily overlaps worker and UI artifacts.

```mermaid
flowchart LR
  File[Uploaded File] --> Worker[Web Worker / ingestStream]
  Worker --> Validate[Single calendar month validation]
  Validate -->|Second month| Error[Abort upload and display error]
  Validate --> Normalize[normalizeRow]
  Normalize --> Core[Core + billingPages + modelDaily + detailPages aggregators]
  Core --> Artifacts[Plain artifacts / Maps and Sets]
  Artifacts --> Context[AnalysisContext / one report month]
  Context --> Pages[Report pages]
  Context --> Selectors[Selected-scope detail selectors]
  Selectors --> Views[User and group detail views / synchronous]
```

## Privacy
All processing is client-side. No data leaves your browser.

CSV parsing and aggregators run once in a Web Worker in 1 MiB chunks through
`streamFile(file, aggregatorIds, options?)` from
`src/utils/ingestion/streamFile.ts`. The worker terminates after ingestion and
the app does not retain the uploaded `File`. Results preserve aggregator output
Maps/Sets and numeric arrays through structured clone. Missing organizations and
cost centers aggregate into `Unassigned`, including unattributed usage; named-user
details exclude rows that have neither a username nor a user ID. When available,
`user_id` is the account identity across aggregates and detail navigation, while
the username remains the display label. Detail navigation reads only the
precomputed artifacts, without reading the file again or storing detail results
in a cache.
Environments without Web Worker support use the same streaming pipeline on the
main thread; worker startup/runtime failures are surfaced rather than retried there.

## Contributing

Issues and pull requests are welcome.

Browser tests run the production build in Chromium under the live site's content
security policy: `npx playwright install chromium`, `npm run build:e2e`, then `npm run test:e2e`.

---

**Note**: This tool is not affiliated with GitHub. It's a community-created utility for analyzing Copilot usage reports.
