# Ingestion architecture

For developers: how an uploaded CSV becomes the report. Code lives in [`src/utils/ingestion/`](../src/utils/ingestion/).

```mermaid
flowchart LR
  File["Uploaded file"] --> Worker["Web Worker: streamFile / ingestStream"]
  Worker --> Parse["parseCsvChunks (1 MiB chunks)"]
  Parse --> Month{"Single calendar month?"}
  Month -->|"No"| Error["Abort upload and show error"]
  Month -->|"Yes"| Normalize["normalizeRow"]
  Normalize -->|"Problem row"| Skipped["Count skipped row"]
  Normalize --> Aggregators["Registered aggregators"]
  Aggregators --> Artifacts["Plain artifacts: totals, Maps, Sets"]
  Artifacts --> Context["AnalysisContext"]
  Skipped --> Banner["Warnings banner"]
  Context --> Pages["Report pages"]
  Context --> Selectors["Selected-scope detail selectors"]
  Selectors --> Views["User and group detail views"]
```

## Pipeline

1. [`streamFile(file, aggregatorIds, options?)`](../src/utils/ingestion/streamFile.ts) starts a fresh Web Worker per upload and terminates it afterwards. Without Web Worker support, the same pipeline runs on the main thread; worker start-up and runtime failures are reported, not retried there.
2. [`parseCsvChunks`](../src/utils/ingestion/parseCsvChunks.ts) reads the file in 1 MiB slices and feeds Papa Parse's stateful parser, so the file is never read into memory whole. It infers the delimiter and line ending from the header, flags invalid UTF-8 with a strict decoder, and fails on broken quoting or a record over 8 MiB.
3. [`ingestStream`](../src/utils/ingestion/orchestrator.ts) checks each row's month, fails the upload on a second month or an unknown usage unit, skips field-count mismatches and premium-request rows, and fails if every row was a premium-request row.
4. [`normalizeRow`](../src/utils/ingestion/normalizeRow.ts) validates required fields, date and quantity, and builds a `NormalizedRow`. Problems are reported through [`diagnostics.ts`](../src/utils/ingestion/diagnostics.ts) as skipped-row counts by reason or as value warnings.
5. Each row is dispatched once to every aggregator. An aggregator that throws is reported as a warning; if its `finalize` throws, its output is `null`.
6. The worker posts the result back by structured clone: outputs, warnings, `skippedRows` and `hasUnreadableText`. The UI shows the warnings in [`ReportWarningsBanner`](../src/components/ReportWarningsBanner.tsx).

No source rows are retained, and the uploaded `File` is not kept after ingestion.

## Aggregators

Aggregators are registered in [`registry.ts`](../src/utils/ingestion/registry.ts); each key must equal the aggregator's `id`. The output type of each one is derived from its `finalize` return type, so `streamFile` results are typed by the IDs requested. The report requests all of them through `REPORT_AGGREGATOR_IDS` in [`reportOutputs.ts`](../src/utils/ingestion/reportOutputs.ts), where `requireReportOutputs` is the single runtime check: every output except `billing` and `tokens` must be non-null.

| ID | Output |
|---|---|
| `usage` | AI Credits per user and per model, and special usage buckets |
| `quota` | Resolved quota per user, conflicts, and mixed-license flags |
| `dailyBuckets` | Daily totals by user (and model), and the observed `dateRange` |
| `featureUsage` | Code Review, Coding Agent, Spark and Code Quality totals and users |
| `billing` | Streamed commercial totals (never recomputed from rows) |
| `tokens` | Token counts |
| `billingPages` | Organization and cost center product totals, distinct named users, Cloud Agent and Code Review billing tables |
| `modelDaily` | Product costs, Auto Mode savings, daily commercial model totals, Auto and Fusion distributions, distinct-user sets |
| `detailPages` | User, organization and cost center details |

All outputs are structured-clone-safe totals, Maps, Sets and numeric arrays, not rows or accumulator instances. Map insertion order preserves source-order ties.

## From artifacts to views

[`AnalysisContext`](../src/context/AnalysisContext.tsx) holds the finalized artifacts for the one report month and derives view models with [`useArtifactAnalysis`](../src/hooks/useArtifactAnalysis.ts), never by rebuilding rows. There are no month partitions or month selection.

`detailPages` stores sparse day/model/cost-center keys with packed numeric totals. Header summaries, consumption, product costs, daily billing rows and group user totals are available immediately. Selectors materialize only the selected user's or group's sorted rows, row spans, percentages and full-month timeline. Detail pages never re-read the file; there is no detail worker, cache or loading state. Billing groups don't store token breakdowns because their pages don't show them.

Daily views use `buildBillingMonthDates(reportMonth)` from [`dateKeys.ts`](../src/utils/dateKeys.ts) to cover the whole UTC month. Inactive days are zero, cumulative totals carry through to month end, and missing token counts stay `null`. The report's `dateRange` remains the observed data window.

## Memory

Memory grows with aggregate cardinality (users, models, days, cost centers and their combinations), not with the number of rows or file size. [`detailPagesScale.test.ts`](../__tests__/utils/detailPagesScale.test.ts) feeds 620,000 rows for 1,000 users, 31 days and four models, and checks that five repetitions take essentially the same space as one. Structured cloning briefly holds both the worker's and the UI's copy of the artifacts.
