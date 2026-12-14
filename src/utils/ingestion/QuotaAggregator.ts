/**
 * QuotaAggregator - builds quota mapping during streaming ingestion.
 * Eliminates O(U*R) repeated lookups by maintaining O(1) map.
 */

import { getQuotaTier, recordQuotaReading, resolveQuotaReadings, type QuotaReadings } from '@/utils/analytics/quota';
import { isSupportedUsageUnitType } from '@/utils/unitType';

import {
  Aggregator,
  AggregatorContext,
  NormalizedRow,
  QuotaArtifacts,
  SpecialUsageBucketKey,
  getUserIdentityKey,
} from './types';

export class QuotaAggregator implements Aggregator<QuotaArtifacts> {
  readonly id = 'quota';
  
  private readingsByUser = new Map<string, QuotaReadings>();
  private conflicts = new Map<string, Set<number | 'unknown'>>();
  private specialBucketQuotas = new Map<SpecialUsageBucketKey, 0>();
  
  init(_ctx: AggregatorContext): void {
    void _ctx;
    // Reset state
    this.readingsByUser.clear();
    this.conflicts.clear();
    this.specialBucketQuotas.clear();
  }

  onRow(row: NormalizedRow, _ctx: AggregatorContext): void {
    void _ctx;
    if (row.app_client_id !== undefined) return;
    if (row.isUnattributedUsage && row.usageBucket) {
      this.specialBucketQuotas.set(row.usageBucket, 0);
      return;
    }

    if (!isSupportedUsageUnitType(row.unitType, row.sku)) return;
    
    const userKey = getUserIdentityKey(row);
    const readings = this.readingsByUser.get(userKey);
    const existing = readings?.preferred;
    const current = row.quotaValue ?? 'unknown';
    
    if (existing !== undefined && existing !== current) {
      // Conflict detected
      let set = this.conflicts.get(userKey);
      if (!set) {
        set = new Set([existing]);
        this.conflicts.set(userKey, set);
      }
      set.add(current);
    }

    this.readingsByUser.set(userKey, recordQuotaReading(readings, current, row.day));
  }
  finalize(): QuotaArtifacts {
    // Prefer a current no-allowance reading to older or same-day rollout artifacts.
    const quotaByUser = new Map(
      Array.from(this.readingsByUser, ([user, readings]) => [user, resolveQuotaReadings(readings)])
    );
    const distinctQuotas = new Set(
      Array.from(quotaByUser.values()).filter((value): value is number => typeof value === 'number')
    );
    const distinctTiers = new Set(
      Array.from(distinctQuotas)
        .map((quota) => getQuotaTier(quota))
        .filter((tier) => tier !== null)
    );
    const hasMixedLicenses = distinctTiers.size > 1;
    
    const hasUnknown = Array.from(quotaByUser.values()).includes('unknown');
    const hasMixedQuotas = distinctTiers.size > 1 || (distinctTiers.size >= 1 && hasUnknown);
    
    return {
      quotaByUser,
      conflicts: this.conflicts,
      distinctQuotas,
      hasMixedQuotas,
      hasMixedLicenses,
      specialBucketQuotas: this.specialBucketQuotas,
    };
  }
}
