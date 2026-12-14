/**
 * Analytics derivations directly from ingestion artifacts.
 * This module uses O(1)/O(n) passes over
 * already aggregated usage/quota/bucket artifacts produced during streaming ingestion.
 *
 * Phase 1 scope (todos 1-3):
 *  - derive analysis core: time frame, totalUniqueUsers, usersExceedingQuota,
 *    creditsByModel, quotaBreakdown, suggested plan
 *  - mirror the shape of existing AnalysisResults to enable incremental adoption
 */

import type { AnalysisResults } from '@/types/csv';
import type { CodeReviewAnalysis } from '@/types/csv';
import { CodingAgentAnalysis, UserDailyData } from '@/types/csv';
import { classifyConsumptionUser } from '@/utils/analytics/insights';
import type { FeatureUtilizationStats, InsightsOverviewData, UserConsumptionCategory } from '@/utils/analytics/insights';
import { classifyQuotaMap, isKnownQuotaValue } from '@/utils/analytics/quota';
import { buildBillingMonthDates } from '@/utils/dateKeys';
import { isCodeReviewModel, isCodingAgentModel } from '@/utils/productClassification';
import {
  UNATTRIBUTED_AI_CREDIT_BUCKET,
  type DailyBucketsArtifacts,
  type FeatureUsageArtifacts,
  type QuotaArtifacts,
  type UsageArtifacts,
} from './types';

export type { DailyBucketsArtifacts } from './types';

// Legacy DailyCodingAgentUsageDatum type recreated locally (originally from codingAgent.ts)
export interface DailyCodingAgentUsageDatum { date: string; dailyCredits: number; cumulativeCredits: number; }


interface FeatureUserEntry {
  user: string;
  userKey?: string;
  userId?: string;
  totalCredits: number;
  featureCredits: number;
  featurePercentage: number;
  quota: number | 'unknown';
  models: string[];
}

function collectFeatureUsers(
  usage: UsageArtifacts,
  quota: QuotaArtifacts,
  modelFilter: (model: string) => boolean
): { users: FeatureUserEntry[]; totalFeatureCredits: number } {
  const users: FeatureUserEntry[] = [];
  let totalFeatureCredits = 0;

  for (const u of usage.users) {
    const models = Object.keys(u.modelBreakdown).filter(modelFilter);
    if (models.length === 0) continue;

    const featureCredits = models.reduce((sum, model) => sum + u.modelBreakdown[model], 0);
    totalFeatureCredits += featureCredits;
    if (u.appClientId !== undefined) continue;
    users.push({
      user: u.user,
      ...(u.userKey ? { userKey: u.userKey } : {}),
      ...(u.userId ? { userId: u.userId } : {}),
      totalCredits: u.totalCredits,
      featureCredits,
      featurePercentage: u.totalCredits > 0 ? (featureCredits / u.totalCredits) * 100 : 0,
      quota: quota.quotaByUser.get(u.userKey ?? u.user) ?? 'unknown',
      models,
    });
  }

  return { users, totalFeatureCredits };
}

/** Build time frame (start/end) from daily bucket date range. */
function buildTimeFrame(daily: DailyBucketsArtifacts): { start: string; end: string } {
  if (!daily.dateRange) return { start: '', end: '' };
  return { start: daily.dateRange.min, end: daily.dateRange.max };
}

/**
 * Build quota breakdown lists & suggested plan using quotaArtifacts.
 * Delegates tier classification to the shared classifyQuotaMap to avoid
 * duplicating quota tier logic.
 */
function buildQuotaBreakdownFromArtifacts(quota: QuotaArtifacts): AnalysisResults['quotaBreakdown'] {
  return classifyQuotaMap(quota.quotaByUser);
}

/** Build creditsByModel array from usageArtifacts.modelTotals */
function buildCreditsByModel(usage: UsageArtifacts): Array<{ model: string; totalCredits: number }> {
  return Object.entries(usage.modelTotals)
    .map(([model, totalCredits]) => ({ model, totalCredits }))
    .sort((a, b) => b.totalCredits - a.totalCredits);
}

/** Determine users exceeding quota from usage + quota artifacts. */
export function buildUsersExceedingQuota(daily: DailyBucketsArtifacts, quota: QuotaArtifacts): number {
  const totals = new Map<string, number>();
  for (const users of daily.dailyUserTotals.values()) {
    for (const [user, credits] of users) {
      totals.set(user, (totals.get(user) ?? 0) + credits);
    }
  }
  const exceeded = new Set<string>();
  for (const [user, credits] of totals) {
    const q = quota.quotaByUser.get(user);
    if (isKnownQuotaValue(q) && q > 0 && credits > q) exceeded.add(user);
  }
  return exceeded.size;
}

/**
 * Primary artifact-based analysis builder.
 */
export function deriveAnalysisFromArtifacts(
  usage: UsageArtifacts,
  quota: QuotaArtifacts,
  daily: DailyBucketsArtifacts
): AnalysisResults {
  const timeFrame = buildTimeFrame(daily);
  const creditsByModel = buildCreditsByModel(usage);
  const quotaBreakdown = buildQuotaBreakdownFromArtifacts(quota);
  const usersExceedingQuota = buildUsersExceedingQuota(daily, quota);
  const totalUniqueUsers = usage.userCount; // direct from artifact

  return {
    timeFrame,
    totalUniqueUsers,
    usersExceedingQuota,
    creditsByModel,
    quotaBreakdown
  };
}

// -----------------------------
// Daily Cumulative (Buckets)
// -----------------------------
interface DailyCumulativeData { date: string; [user: string]: string | number; }

/**
 * Construct daily cumulative per-user usage series from daily user totals.
 * Derives cumulative values without raw row scans.
 */
function buildDailyCumulativeDataFromUserTotals(
  dailyUserTotals: Map<string, Map<string, number>>,
  month: string | undefined
): DailyCumulativeData[] {
  const dates = buildBillingMonthDates(month);

  // Collect all users encountered in any day map
  const users = new Set<string>();
  for (const dayMap of dailyUserTotals.values()) {
    for (const user of dayMap.keys()) users.add(user);
  }
  const userList = Array.from(users).sort();

  // Initialize cumulative totals
  const cumulative = new Map<string, number>();
  userList.forEach(u => cumulative.set(u, 0));

  const result: DailyCumulativeData[] = [];
  for (const date of dates) {
    const dayMap = dailyUserTotals.get(date);
    if (dayMap) {
      for (const [user, val] of dayMap) {
        cumulative.set(user, (cumulative.get(user) || 0) + val);
      }
    }
    const row: DailyCumulativeData = { date };
    for (const u of userList) row[u] = cumulative.get(u) || 0;
    result.push(row);
  }
  return result;
}

export function buildDailyCumulativeDataFromArtifacts(daily: DailyBucketsArtifacts): DailyCumulativeData[] {
  return buildDailyCumulativeDataFromUserTotals(daily.dailyUserTotals, daily.dateRange?.min.slice(0, 7));
}

// -----------------------------
// Coding Agent Adoption From Artifacts
// -----------------------------
export function analyzeCodingAgentAdoptionFromArtifacts(usage: UsageArtifacts, quota: QuotaArtifacts): CodingAgentAnalysis {
  if (usage.users.length === 0) return { totalUsers: 0, totalUniqueUsers: 0, totalCodingAgentCredits: 0, adoptionRate: 0, users: [] };
  const totalUniqueUsers = usage.userCount;
  const codingAgentUsers: CodingAgentAnalysis['users'] = [];
  let totalCodingAgentCredits = 0;
  for (const user of usage.users) {
    const modelMatched = Object.keys(user.modelBreakdown).filter((model) => isCodingAgentModel(model));
    const models = Array.from(new Set([...(user.codingAgentModels ?? []), ...modelMatched]));
    const codingAgentCredits = user.codingAgentCredits
      ?? modelMatched.reduce((sum, model) => sum + user.modelBreakdown[model], 0);
    if (models.length === 0) continue;

    totalCodingAgentCredits += codingAgentCredits;
    if (user.appClientId !== undefined) continue;
    codingAgentUsers.push({
      user: user.user,
      ...(user.userKey ? { userKey: user.userKey } : {}),
      ...(user.userId ? { userId: user.userId } : {}),
      totalCredits: user.totalCredits,
      codingAgentCredits,
      codingAgentPercentage: user.totalCredits > 0 ? (codingAgentCredits / user.totalCredits) * 100 : 0,
      quota: quota.quotaByUser.get(user.userKey ?? user.user) ?? 'unknown',
      models,
    });
  }
  codingAgentUsers.sort((a, b) => b.codingAgentCredits - a.codingAgentCredits);
  const adoptionRate = totalUniqueUsers > 0 ? (codingAgentUsers.length / totalUniqueUsers) * 100 : 0;
  return { totalUsers: codingAgentUsers.length, totalUniqueUsers, totalCodingAgentCredits, adoptionRate, users: codingAgentUsers };
}

// -----------------------------
// User Daily Model Data (Modal) From Artifacts
// -----------------------------

/**
 * Build per-user per-model daily stacked + cumulative dataset for user detail views
 * WITHOUT scanning raw rows. Requires DailyBucketsAggregator (with dailyUserModelTotals)
 * + Usage artifacts. Falls back to empty array if prerequisite artifact shape incomplete.
 */
export function buildUserDailyModelDataFromArtifacts(
  daily: DailyBucketsArtifacts,
  usage: UsageArtifacts,
  user: string
): UserDailyData[] {
  return buildUserDailyModelDataFromModelTotals(daily, usage, user, daily.dailyUserModelTotals);
}

function buildUserDailyModelDataFromModelTotals(
  daily: DailyBucketsArtifacts,
  usage: UsageArtifacts,
  user: string,
  dailyUserModelTotals: Map<string, Map<string, Map<string, number>>> | undefined
): UserDailyData[] {
  if (!daily.dateRange || !dailyUserModelTotals) return [];
  // Locate user aggregate for model list & quick existence check
  const resolvedUser = usage.users.find(u => (u.userKey ?? u.user) === user);
  if (!resolvedUser) return [];
  const models = Object.keys(resolvedUser.modelBreakdown).sort();
  const dates = buildBillingMonthDates(daily.dateRange.min.slice(0, 7));
  let cumulative = 0;
  const result: UserDailyData[] = [];
  for (const date of dates) {
    const dayUserMap = dailyUserModelTotals.get(date);
    const modelMap = dayUserMap?.get(resolvedUser.userKey ?? resolvedUser.user);
    const row: UserDailyData = { date, totalCumulative: 0 } as UserDailyData;
    let dailyTotal = 0;
    for (const m of models) {
      const v = modelMap?.get(m) || 0;
      row[m] = v;
      dailyTotal += v;
    }
    cumulative += dailyTotal;
    row.totalCumulative = cumulative;
    result.push(row as UserDailyData);
  }
  return result;
}

// -----------------------------
// Daily Model Usage (All Users) From Artifacts
// -----------------------------

export interface DailyModelUsageDatum {
  date: string;
  totalCredits: number;
  // dynamic model keys mapping to daily counts
  [model: string]: string | number;
}

function buildDailyModelUsageFromTotals(
  daily: DailyBucketsArtifacts,
  usage: UsageArtifacts,
  dailyUserModelTotalsMap: Map<string, Map<string, Map<string, number>>> | undefined,
  specialBucketKey?: typeof UNATTRIBUTED_AI_CREDIT_BUCKET
): DailyModelUsageDatum[] {
  if (!daily.dateRange || !dailyUserModelTotalsMap) return [];

  const dates = buildBillingMonthDates(daily.dateRange.min.slice(0, 7));

  // Discover global model list from usage artifacts for stable ordering
  const allModels = Object.keys(usage.modelTotals).sort();

  const result: DailyModelUsageDatum[] = [];
  for (const date of dates) {
    const dayUserMap = dailyUserModelTotalsMap.get(date);
    const specialModelMap = specialBucketKey
      ? daily.dailyBucketModelTotals?.get(date)?.get(specialBucketKey)
      : undefined;
    const row: DailyModelUsageDatum = { date, totalCredits: 0 };
    let dayTotal = 0;

    for (const model of allModels) {
      let modelTotal = 0;
      if (dayUserMap) {
        for (const modelMap of dayUserMap.values()) {
          modelTotal += modelMap.get(model) || 0;
        }
      }
      modelTotal += specialModelMap?.get(model) ?? 0;
      row[model] = modelTotal;
      dayTotal += modelTotal;
    }

    row.totalCredits = dayTotal;
    result.push(row);
  }

  return result;
}

/**
 * Build per-day per-model stacked dataset for all users combined.
 * Shape mirrors UserDailyData but aggregated across users, without cumulative line.
 * Returns a dense series across the full billing month; days with no activity are
 * present with zero totals to keep the X-axis continuous.
 */
export function buildDailyModelUsageFromArtifacts(
  daily: DailyBucketsArtifacts,
  usage: UsageArtifacts
): DailyModelUsageDatum[] {
  return buildDailyModelUsageFromTotals(
    daily,
    usage,
    daily.dailyUserModelTotals,
    UNATTRIBUTED_AI_CREDIT_BUCKET
  );
}

// -----------------------------
// Feature Utilization From FeatureUsageArtifacts
// -----------------------------
/**
 * Build FeatureUtilizationStats directly from FeatureUsageAggregator artifacts.
 */
export function buildFeatureUtilizationFromArtifacts(featureUsage: FeatureUsageArtifacts): FeatureUtilizationStats {
  const { featureTotals, featureUsers, specialTotals, appTotals } = featureUsage;
  const avg = (total: number, count: number) => (count > 0 ? total / count : 0);
  const codeReviewUsers = featureUsers.codeReview.size;
  const codingAgentUsers = featureUsers.codingAgent.size;
  const sparkUsers = featureUsers.spark.size;
  const codeQualityUsers = featureUsers.codeQuality.size;
  const codeReviewCredits = featureTotals.codeReview;
  const attributedCodeReview = Math.max(0, codeReviewCredits - specialTotals.unattributedCodeReview - (appTotals?.codeReview ?? 0));
  const attributedCodeQuality = Math.max(0, featureTotals.codeQuality - specialTotals.unattributedCodeQuality - (appTotals?.codeQuality ?? 0));
  return {
    codeReview: {
      totalCredits: codeReviewCredits,
      averagePerUser: avg(attributedCodeReview, codeReviewUsers),
      userCount: codeReviewUsers
    },
    codingAgent: {
      totalCredits: featureTotals.codingAgent,
      averagePerUser: avg(featureTotals.codingAgent - (appTotals?.codingAgent ?? 0), codingAgentUsers),
      userCount: codingAgentUsers
    },
    spark: {
      totalCredits: featureTotals.spark,
      averagePerUser: avg(featureTotals.spark - (appTotals?.spark ?? 0), sparkUsers),
      userCount: sparkUsers
    },
    codeQuality: {
      totalCredits: featureTotals.codeQuality,
      averagePerUser: avg(attributedCodeQuality, codeQualityUsers),
      userCount: codeQualityUsers
    },
  };
}

// -----------------------------
// Consumption Categories From Artifacts
// -----------------------------
/** Build user consumption categories from aggregate totals. */
export function buildConsumptionCategoriesFromArtifacts(
  usage: UsageArtifacts,
  quota: QuotaArtifacts
): InsightsOverviewData {
  const categorized: UserConsumptionCategory[] = usage.users.filter(u => u.appClientId === undefined).map(u => {
    const quotaVal = quota.quotaByUser.get(u.userKey ?? u.user) ?? 'unknown';
    return {
      user: u.user,
      ...(u.userKey ? { userKey: u.userKey } : {}),
      ...(u.userId ? { userId: u.userId } : {}),
      totalCredits: u.totalCredits,
      quota: quotaVal,
      ...classifyConsumptionUser(u.totalCredits, quotaVal)
    };
  }).sort((a, b) => b.consumptionPercentage - a.consumptionPercentage);
  return {
    powerUsers: categorized.filter(c => c.category === 'power'),
    averageUsers: categorized.filter(c => c.category === 'average'),
    lowAdoptionUsers: categorized.filter(c => c.category === 'low')
  };
}

// -----------------------------
// Coding Agent Daily Usage From Artifacts
// -----------------------------
/**
 * Shared implementation for building a daily usage time series filtered to a
 * subset of models. Iterates the provided daily user/model map, sums per-model quantities for
 * models matching the predicate and fills the full billing month.
 */
function buildDailyModelSubsetUsageFromArtifacts(
  dailyUserModelTotals: Map<string, Map<string, Map<string, number>>> | undefined,
  modelFilter: (model: string) => boolean,
  month: string | undefined
): DailyCodingAgentUsageDatum[] {
  if (!dailyUserModelTotals) return [];
  const dayTotals: Array<{ date: string; total: number }> = [];
  for (const [date, userMap] of dailyUserModelTotals.entries()) {
    let daySum = 0;
    for (const modelMap of userMap.values()) {
      for (const [model, qty] of modelMap.entries()) {
        if (modelFilter(model)) {
          daySum += qty;
        }
      }
    }
    if (daySum > 0) dayTotals.push({ date, total: daySum });
  }
  if (dayTotals.length === 0) return [];
  return buildDailyFeatureSeries(new Map(dayTotals.map(day => [day.date, day.total])), month);
}

function buildDailyFeatureSeries(
  totals: Map<string, number>,
  month: string | undefined
): DailyCodingAgentUsageDatum[] {
  if (![...totals.values()].some(quantity => quantity > 0)) return [];
  let cumulative = 0;
  return buildBillingMonthDates(month).map(date => {
    const quantity = totals.get(date) ?? 0;
    const dailyCredits = quantity > 0 ? quantity : 0;
    cumulative += dailyCredits;
    return { date, dailyCredits, cumulativeCredits: cumulative };
  });
}

/**
 * Build daily Coding Agent usage time series without scanning raw rows.
 * Uses SKU-aware daily totals when available, with model-name matching as a
 * fallback for artifacts created before SKU-aware totals were added. Fills full
 * billing month.
 */
export function buildDailyCodingAgentUsageFromArtifacts(
  daily: DailyBucketsArtifacts
): DailyCodingAgentUsageDatum[] {
  if (daily.dailyCodingAgentTotals) {
    return buildDailyFeatureSeries(daily.dailyCodingAgentTotals, daily.dateRange?.min.slice(0, 7));
  }
  return buildDailyModelSubsetUsageFromArtifacts(daily.dailyUserModelTotals, isCodingAgentModel, daily.dateRange?.min.slice(0, 7));
}

// -----------------------------
// Code Review Adoption From Artifacts
// -----------------------------
export function analyzeCodeReviewAdoptionFromArtifacts(usage: UsageArtifacts, quota: QuotaArtifacts): CodeReviewAnalysis {
  if (usage.users.length === 0) {
    return { totalUsers: 0, totalUniqueUsers: 0, totalCodeReviewCredits: 0, adoptionRate: 0, users: [] };
  }

  const totalUniqueUsers = usage.userCount;
  const { users, totalFeatureCredits } = collectFeatureUsers(usage, quota, isCodeReviewModel);
  const totalReviewUsers = users.length;
  const codeReviewUsers: CodeReviewAnalysis['users'] = users.map(user => ({
    user: user.user,
    ...(user.userKey ? { userKey: user.userKey } : {}),
    ...(user.userId ? { userId: user.userId } : {}),
    totalCredits: user.totalCredits,
    codeReviewCredits: user.featureCredits,
    codeReviewPercentage: user.featurePercentage,
    quota: user.quota,
    models: user.models
  }));

  codeReviewUsers.sort((a, b) => b.codeReviewCredits - a.codeReviewCredits);
  const adoptionRate = totalUniqueUsers > 0 ? (totalReviewUsers / totalUniqueUsers) * 100 : 0;
  return { totalUsers: totalReviewUsers, totalUniqueUsers, totalCodeReviewCredits: totalFeatureCredits, adoptionRate, users: codeReviewUsers };
}

// -----------------------------
// Daily Code Review Usage From Artifacts
// -----------------------------
export function buildDailyCodeReviewUsageFromArtifacts(
  daily: DailyBucketsArtifacts
): DailyCodingAgentUsageDatum[] {
  return buildDailyModelSubsetUsageFromArtifacts(daily.dailyUserModelTotals, isCodeReviewModel, daily.dateRange?.min.slice(0, 7));
}
