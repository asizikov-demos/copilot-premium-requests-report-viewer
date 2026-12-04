import { BUSINESS_QUOTA_VALUES, ENTERPRISE_QUOTA_VALUES, KNOWN_QUOTA_VALUES, PRICING } from '@/constants/pricing';

interface QuotaBreakdownResult {
  unknown: string[];
  access: string[];
  business: string[];
  enterprise: string[];
  mixed: boolean;
  suggestedPlan: 'access' | 'business' | 'enterprise' | null;
}

type QuotaTier = 'access' | 'business' | 'enterprise';

export function getQuotaTier(quotaValue: number | 'unknown' | undefined): QuotaTier | null {
  if (typeof quotaValue !== 'number') {
    return null;
  }

  if (quotaValue === PRICING.ACCESS_AI_CREDIT_QUOTA) {
    return 'access';
  }

  if (BUSINESS_QUOTA_VALUES.includes(quotaValue)) {
    return 'business';
  }

  if (ENTERPRISE_QUOTA_VALUES.includes(quotaValue)) {
    return 'enterprise';
  }

  return null;
}

function isBusinessQuotaValue(quotaValue: number | 'unknown' | undefined): boolean {
  return getQuotaTier(quotaValue) === 'business';
}

function isEnterpriseQuotaValue(quotaValue: number | 'unknown' | undefined): boolean {
  return getQuotaTier(quotaValue) === 'enterprise';
}

export function isKnownQuotaValue(quotaValue: number | 'unknown' | undefined): quotaValue is number {
  return getQuotaTier(quotaValue) !== null;
}

function getQuotaTierRank(quotaValue: number | 'unknown' | undefined): number {
  const tier = getQuotaTier(quotaValue);
  if (tier === 'enterprise') {
    return 2;
  }
  if (tier === 'business') {
    return 1;
  }
  return 0;
}

// Only exact, recognized numeric quotas are kept; blank and sentinel values remain unknown.
export function parseQuotaValue(quotaString: string): number | 'unknown' {
  const trimmed = quotaString.trim().toLowerCase();
  if (!/^\d+(?:\.0+)?$/.test(trimmed)) {
    return 'unknown';
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || !KNOWN_QUOTA_VALUES.includes(parsed)) {
    return 'unknown';
  }
  return parsed;
}

export function shouldReplaceQuotaValue(
  existing: number | 'unknown' | undefined,
  incoming: number | 'unknown'
): boolean {
  if (existing === undefined) {
    return true;
  }

  if (incoming === 'unknown') {
    return false;
  }

  if (existing === 'unknown') {
    return true;
  }

  const existingRank = getQuotaTierRank(existing);
  const incomingRank = getQuotaTierRank(incoming);

  if (incomingRank !== existingRank) {
    return incomingRank > existingRank;
  }

  return incoming > existing;
}

export interface QuotaReadings {
  preferred: number | 'unknown';
  accessDay?: string;
  included?: { day: string; quota: number };
}

export function recordQuotaReading(
  existing: QuotaReadings | undefined,
  incoming: number | 'unknown',
  day: string
): QuotaReadings {
  const readings = existing ?? { preferred: incoming };
  if (shouldReplaceQuotaValue(existing?.preferred, incoming)) readings.preferred = incoming;

  const tier = getQuotaTier(incoming);
  if (tier === 'access') {
    if (readings.accessDay === undefined || day > readings.accessDay) readings.accessDay = day;
  } else if (tier && typeof incoming === 'number' && (
    readings.included === undefined ||
    day > readings.included.day ||
    (day === readings.included.day && shouldReplaceQuotaValue(readings.included.quota, incoming))
  )) {
    readings.included = { day, quota: incoming };
  }
  return readings;
}

export function resolveQuotaReadings(readings: QuotaReadings): number | 'unknown' {
  if (readings.accessDay === undefined) return readings.preferred;
  return readings.included === undefined || readings.accessDay >= readings.included.day
    ? PRICING.ACCESS_AI_CREDIT_QUOTA
    : readings.included.quota;
}

/**
 * Canonical quota tier classification: bucketizes each user's quota into
 * `unknown`, `access`, `business`, or `enterprise`, computes the `mixed` flag, and derives
 * `suggestedPlan`. This is the single source of truth for quota tier logic, shared
 * by the artifact-based analysis builders.
 */
export function classifyQuotaMap(
  quotaByUser: Map<string, number | 'unknown'>
): QuotaBreakdownResult {
  const unknown: string[] = [];
  const access: string[] = [];
  const business: string[] = [];
  const enterprise: string[] = [];

  for (const [user, quota] of quotaByUser) {
    if (quota === 'unknown') {
      unknown.push(user);
    } else if (getQuotaTier(quota) === 'access') {
      access.push(user);
    } else if (isBusinessQuotaValue(quota)) {
      business.push(user);
    } else if (isEnterpriseQuotaValue(quota)) {
      enterprise.push(user);
    }
  }

  const quotaTypes = [
    unknown.length > 0 ? 'unknown' : null,
    access.length > 0 ? 'access' : null,
    business.length > 0 ? 'business' : null,
    enterprise.length > 0 ? 'enterprise' : null
  ].filter(Boolean);

  const mixed = quotaTypes.length > 1;
  let suggestedPlan: QuotaTier | null = null;
  if (!mixed && unknown.length === 0) {
    if (access.length > 0) {
      suggestedPlan = 'access';
    } else if (business.length > 0 && enterprise.length === 0) {
      suggestedPlan = 'business';
    } else if (enterprise.length > 0 && business.length === 0) {
      suggestedPlan = 'enterprise';
    }
  }

  return { unknown, access, business, enterprise, mixed, suggestedPlan };
}
