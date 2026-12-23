# Report format and interpretation

For people analyzing a report: what the viewer accepts, which rows it skips, and how it reads the data.

## Getting a report

Download the expanded billing export from the Copilot spending or enterprise usage dashboards. See GitHub's [Copilot usage and entitlements documentation](https://docs.github.com/en/enterprise-cloud@latest/copilot/managing-copilot/monitoring-usage-and-entitlements/monitoring-your-copilot-usage-and-entitlements).

Export one calendar month per file.

## Columns

```csv
date,username,user_id,app_client_id,product,sku,model,quantity,unit_type,applied_cost_per_quantity,gross_amount,discount_amount,net_amount,total_monthly_quota,organization,repository,cost_center_name,aic_quantity,aic_gross_amount,input,output,cache_read,cache_write
2026-06-01,test-user-one,test-id-one,,copilot,copilot_ai_credit,Claude Sonnet 4.5,21.36,ai-credits,0.01,0.2136,0.2136,0,3900,test-org-one,,test-cost-center-one,0,0,1420,590,175000,4200
```

Columns are matched by header name, in any order.

**Required**

| Column | Notes |
|---|---|
| `date` | `YYYY-MM-DD`, optionally with a time suffix, or US `M/D/YY` / `M/D/YYYY` (two-digit years are 20xx). Formats can be mixed in one file. Only the calendar day is used, with no timezone conversion. |
| `username` | May be blank. The column may be absent only on rows that have an `app_client_id`. |
| `model` | May be absent only on rows with an image-generation `sku`; see [Image generation](#image-generation). |
| `quantity` | AI Credits. A plain decimal such as `1234.5`; thousands separators are not accepted. |
| `unit_type` or `sku` | `unit_type` must be `ai-credit` or `ai-credits`. If `unit_type` is blank, a `sku` ending in `_ai_credit` is accepted. |

**Optional**, used when present:

- Billing: `applied_cost_per_quantity`, `gross_amount`, `discount_amount`, `net_amount`
- Quota: `total_monthly_quota`
- Identity: `user_id`, `app_client_id`
- Grouping: `product`, `organization`, `repository`, `cost_center_name`
- Tokens: `input`, `output`, `cache_read`, `cache_write`, `image_input`, `image_output`. The aliases `total_input_tokens`, `total_output_tokens`, `total_cache_read_tokens` and `total_cache_creation_tokens` are also read; if both a column and its alias are filled, the column wins and a warning is shown.

`aic_quantity` and `aic_gross_amount` are accepted but ignored: AI Credits come from `quantity` and cost from `gross_amount`.

Commercial columns and token columns can be omitted. Token-only exports work; the viewer never invents billed amounts.

## Rows that are skipped

Problem rows are skipped and counted. After upload, a banner shows how many were skipped and why:

- too few or too many fields
- missing required fields
- an unrecognized or impossible date
- an invalid quantity, such as `1,234.5`
- premium-request rows (`unit_type` of `requests` or a `sku` ending in `_premium_request`) in a report that also has AI Credit rows

The banner also reports values that could not be used without skipping the row: invalid numbers in billing columns and invalid token counts (those values are treated as missing). Totals may be incomplete when the banner appears.

Text that isn't valid UTF-8 still loads, with a warning that names may be incorrect.

## Files that are rejected

The whole upload fails, with an error, when the file:

- spans more than one calendar month (upload stops when the second month appears)
- contains a row with an unknown usage unit, i.e. neither AI Credits nor premium requests
- contains only premium-request rows
- has broken CSV quoting, such as an unterminated quoted field

## How the data is interpreted

**Dates.** The report month (`YYYY-MM`) comes from the source dates. Daily charts cover every day of that month in UTC, including days without usage.

**Users.** When `user_id` is present it is the account identity, so usage stays grouped across username changes; the username is the display name. A row with a blank username is shown under its user ID. Rows with no username, user ID or app client ID go into an unattributed usage bucket and are excluded from user details.

**Apps.** Rows with an `app_client_id` are [server-to-server usage](https://github.blog/changelog/2026-12-03-github-copilot-server-to-server-authentication-is-now-generally-available/) through GitHub App installation tokens, [billed to the organization where the app is installed](https://docs.github.com/copilot/how-tos/copilot-sdk/auth/server-to-server-tokens). They are grouped by `app_client_id` and appear in account, organization, cost center, model and billing views. Any username or user ID on these rows is report metadata, not a signed-in identity. App usage does not count against any user's quota.

**Quotas.** Copilot access, Business and Enterprise quota values are defined in [`src/constants/pricing.ts`](../src/constants/pricing.ts). An attributed user with a reported quota of zero is on Copilot access; missing or unrecognized quotas are unknown. If a user has both zero and an included quota, the latest day wins, and zero wins on the same day (to handle rollout artifacts). The export does not distinguish Copilot access through an Enterprise Cloud license from Copilot Standalone.

**Costs.** Reported amounts and discounts are used as-is; exported credits and amounts are never recalculated. Reported zero amounts stay distinct from missing billing columns. Cost charts appear only when billing columns are present. The Auto and Fusion ring charts use the reported gross amount, or credits at the rate in `pricing.ts` when it is missing.

**Groups.** Rows without an organization or cost center, including unattributed usage, are grouped as `Unassigned`.

**Tokens.** Token counts never affect AI Credits, quotas or costs. Missing counts display as `—`, distinct from reported zeros, and leave gaps in token charts rather than false zeros. Image tokens are shown separately because their overlap with the other token types is not specified.

## Image generation

[Copilot image generation](https://github.blog/changelog/2026-12-10-image-generation-in-copilot-ga/) uses GPT Image 2.5 Flare and is [billed separately from the session model](https://docs.github.com/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/image-generation). Both text and image tokens count toward AI Credits. GitHub lists the rates under [image generation models](https://docs.github.com/copilot/reference/copilot-billing/models-and-pricing#image-generation-models); the viewer uses the report's credits and amounts, not token-based estimates.

- **Attribution.** Image generation is shown separately when the model label or an image-generation AI Credit SKU identifies it. If only the SKU does, the model label is prefixed with `Image Generation`, or shown as `Image Generation` when absent.
- **Credits.** The daily model table shows total AI Credits without an included/additional split for image generation.
- **Missing amounts.** On the Models page, in the Daily Consumption (USD) charts and in AI Usage, a total is marked unavailable when a contributing image-generation row doesn't report the amount. Reported zeros still display as zero.

## Report views

- Per-user AI Credits and monthly quota status
- Consumption groups, feature adoption insights and recommendations
- A treemap of AI Credits by model, plus token breakdowns
- Ring charts for Auto and Fusion (Standard, High, Max), with the prefix trimmed from model names; legends show the top five models with gross cost (USD), a card expands to list the rest, and an empty card says there was no usage
- Billed costs and daily included vs. additional usage
- Organization and cost center breakdowns
- User details: a **Daily Model Usage Breakdown** table, **Token Usage Over Time** with a model selector, and a **Model Consumption Breakdown**. Cache success rate is cache read ÷ (input + cache read + cache write); partial rates use only rows that report all three.

## Theme

Light (default) or GitHub Dimmed, switchable from the header before or after upload without losing filters or navigation. The choice is saved in local storage under `copilot-billing-theme`; nothing from the report is stored. If storage is unavailable, the toggle still works for the visit. Printing uses Light and then restores your theme.
