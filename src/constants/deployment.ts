/**
 * Deployment configuration - single source of truth for base paths and URLs.
 * This ensures next.config.ts and client code always stay in sync.
 */

/**
 * The base path for GitHub Pages deployment.
 * 
 * REQUIREMENTS:
 * - Must start with "/" (e.g., "/repo-name")
 * - Must NOT end with "/" (no trailing slash)
 * - Must NOT be just "/" (use empty string for root deployments)
 * - Must be a path-only value, NOT a full URL
 * 
 * Set to empty string for root deployments or local development.
 */
export const GITHUB_PAGES_BASE_PATH = '/copilot-premium-requests-report-viewer';

/** Host of the original GitHub Pages deployment (not forks). */
const GITHUB_PAGES_HOSTNAME = 'asizikov-demos.github.io';

/** Canonical home of the app after it moved off GitHub Pages. */
export const NEW_APP_URL = 'https://ai-usage.cloud-eng.nl/';

/**
 * True only on the original GitHub Pages deployment. Local, Azure, custom-domain
 * and forked deployments (other hosts or paths) must never be redirected.
 */
export function isOriginalGitHubPagesDeployment(location: Pick<Location, 'hostname' | 'pathname'>): boolean {
  if (location.hostname !== GITHUB_PAGES_HOSTNAME) {
    return false;
  }
  return location.pathname === GITHUB_PAGES_BASE_PATH
    || location.pathname.startsWith(`${GITHUB_PAGES_BASE_PATH}/`);
}

/**
 * Get the base path based on the current environment.
 * Returns empty string for development. In production, NEXT_PUBLIC_BASE_PATH
 * overrides the GitHub Pages base path; "/" (or "") selects a root deployment.
 */
export function getBasePath(): string {
  if (process.env.NODE_ENV !== 'production') {
    return '';
  }
  const override = process.env.NEXT_PUBLIC_BASE_PATH;
  if (override === undefined) {
    return GITHUB_PAGES_BASE_PATH;
  }
  return override === '/' ? '' : override;
}
