'use client';

import { lazyComponent } from '@/navigation/lazyComponent';
import type { ViewKey } from '@/navigation/routes';

/** The dashboard shell, downloaded once a report is being processed. */
export const ReportDashboard = lazyComponent(() => import('../DataAnalysis').then(module => module.DataAnalysis));

/** One download per report section; shared code such as the charts library is split out by the bundler. */
export const ReportViews = {
  overview: lazyComponent(() => import('../overview/ReportOverview').then(module => module.ReportOverview)),
  users: lazyComponent(() => import('../UsersOverview').then(module => module.UsersOverview)),
  costCenters: lazyComponent(() => import('../CostCentersOverview').then(module => module.CostCentersOverview)),
  organizations: lazyComponent(() => import('../OrganizationsOverview').then(module => module.OrganizationsOverview)),
  codingAgent: lazyComponent(() => import('../CodingAgentOverview').then(module => module.CodingAgentOverview)),
  insights: lazyComponent(() => import('../InsightsOverview').then(module => module.InsightsOverview)),
  modelTrends: lazyComponent(() => import('../ModelUsageTrendsOverview').then(module => module.ModelUsageTrendsOverview)),
  aiUsage: lazyComponent(() => import('../AiUsageOverview').then(module => module.AiUsageOverview)),
} satisfies Record<ViewKey, { preload: () => Promise<void> }>;

/** Downloads the dashboard and every section, e.g. so tests can render them synchronously. */
export async function preloadReportCode(): Promise<void> {
  await Promise.all([ReportDashboard, ...Object.values(ReportViews)].map(component => component.preload()));
}
