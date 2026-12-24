export type ViewKey =
  | 'overview'
  | 'users'
  | 'costCenters'
  | 'organizations'
  | 'codingAgent'
  | 'insights'
  | 'modelTrends'
  | 'aiUsage';

/** A page inside a loaded report. `detail` is a URL segment, never a name from the report. */
export interface ReportRoute {
  view: ViewKey;
  detail: string | null;
}

export const OVERVIEW_ROUTE: ReportRoute = { view: 'overview', detail: null };

const VIEW_SLUGS: Record<ViewKey, string> = {
  overview: 'overview',
  users: 'users',
  costCenters: 'cost-centers',
  organizations: 'organizations',
  codingAgent: 'agent-adoption',
  insights: 'insights',
  modelTrends: 'models',
  aiUsage: 'ai-usage',
};

export const VIEW_LABELS: Record<ViewKey, string> = {
  overview: 'Overview',
  users: 'Users',
  costCenters: 'Cost Centers',
  organizations: 'Organizations',
  codingAgent: 'Agent Adoption',
  insights: 'Insights',
  modelTrends: 'Models',
  aiUsage: 'AI Usage',
};

const VIEWS_BY_SLUG = new Map(Object.entries(VIEW_SLUGS).map(([view, slug]) => [slug, view as ViewKey]));
const DETAIL_SEGMENT = /^[a-z0-9-]{1,40}$/;

/** `#/users/3` → `{ view: 'users', detail: '3' }`; anything unrecognised → null. */
export function parseRouteHash(hash: string): ReportRoute | null {
  const match = /^#\/([a-z-]+)(?:\/([^/]+))?\/?$/.exec(hash);
  if (!match) return null;
  const view = VIEWS_BY_SLUG.get(match[1]);
  if (!view) return null;
  const detail = match[2] ?? null;
  if (detail !== null && !DETAIL_SEGMENT.test(detail)) return null;
  return { view, detail };
}

export function formatRouteHash(route: ReportRoute): string {
  const slug = VIEW_SLUGS[route.view];
  return route.detail === null ? `#/${slug}` : `#/${slug}/${route.detail}`;
}

export function sameRoute(a: ReportRoute, b: ReportRoute): boolean {
  return a.view === b.view && a.detail === b.detail;
}
