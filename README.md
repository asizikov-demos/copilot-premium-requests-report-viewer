# AI Usage Report Viewer

Analyze GitHub Copilot AI Credit billing exports: per-user consumption, quota status, model and token breakdowns, and billed costs, all processed locally in your browser.

**Live app:** https://ai-usage.cloud-eng.nl/ — choose **Try with sample data** on the upload screen to explore without your own report.

![Screenshot of the AI Usage Report Viewer upload screen](readme/03-app-overview.png)

## Features

- Per-user AI Credit consumption and monthly quota status
- Model usage treemap, Auto and Fusion breakdowns, and token views
- Billed costs and daily included vs. additional usage
- Organization and cost center breakdowns
- Consumption groups, feature adoption insights and recommendations
- Light and GitHub Dimmed themes

## Using a report

Download the expanded billing export for **one calendar month** from the Copilot spending or enterprise usage dashboards, open the app, and upload the CSV. Rows the viewer can't use are skipped, and a banner says how many and why.

See [Report format and interpretation](docs/report-format.md) for the accepted columns, skipped rows and rejected files, and how quotas, users, apps and costs are read.

## Privacy

All processing happens in your browser; no report data leaves it. The only thing saved is your theme choice, in local storage.

## Running locally

Requires a Node version allowed by `engines` in [`package.json`](package.json).

```sh
npm ci
npm run dev
```

## Documentation

- [Report format and interpretation](docs/report-format.md): for people analyzing a report
- [Application architecture](docs/architecture.md): CSV ingestion, report navigation, and on-demand loading
- [Development and testing](docs/development.md): commands, browser tests, CI and deployment

## Contributing

Issues and pull requests are welcome. See [Development and testing](docs/development.md).

---

**Note**: This tool is not affiliated with GitHub. It's a community-created utility for analyzing Copilot usage reports.
