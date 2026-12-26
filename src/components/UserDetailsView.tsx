'use client';

import { useContext, useMemo } from 'react';

import { UserDetailsHeader } from '@/components/UserDetailsHeader';
import { UserConsumptionMetrics } from '@/components/UserConsumptionMetrics';
import { DailyConsumptionChart } from '@/components/charts/DailyConsumptionChart';
import { AnalysisContext, useAnalysisContext } from '@/context/AnalysisContext';
import type { UserSummary } from '@/utils/analytics';
import { getQuotaTier, isKnownQuotaValue } from '@/utils/analytics/quota';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { getUserQuota } from '@/utils/ingestion';
import { selectDetailTimeline } from '@/utils/ingestion/DetailAggregator';
import { selectUserDetails, type UserDetailResult } from '@/utils/ingestion/DetailPagesAggregator';
import { summarizeUserHeader } from '@/utils/userHeaderSummary';

import { UserBillingTables } from './users/UserBillingTables';
import { UserDailyModelBreakdown } from './users/UserDailyModelBreakdown';
import { UserDailyModelUsage } from './users/UserDailyModelUsage';
import { UserTokenBreakdown } from './users/UserTokenBreakdown';

export interface UserDetailsViewProps {
  user: string;
  userKey?: string;
  userQuotaValue: number | 'unknown';
  userAggregate?: UserSummary | null;
  backLabel?: string;
  onBack: () => void;
}

export function UserDetailsView({
  ...props
}: UserDetailsViewProps) {
  const { detailPagesArtifacts, reportMonth } = useAnalysisContext();
  const userKey = props.userKey ?? props.user;
  const data = useMemo(() => selectUserDetails(detailPagesArtifacts, userKey), [detailPagesArtifacts, userKey]);
  return <UserDetailsContent {...props} data={data} reportMonth={reportMonth} />;
}

export function UserDetailsContent({
  user,
  userKey = user,
  userQuotaValue,
  userAggregate,
  backLabel,
  onBack,
  data,
  reportMonth,
}: UserDetailsViewProps & { data: UserDetailResult; reportMonth?: string }) {
  const analysisCtx = useContext(AnalysisContext);
  const { details, tokens } = data;
  const usageArtifacts = analysisCtx?.usageArtifacts;
  const quotaArtifacts = analysisCtx?.quotaArtifacts;

  const artifactUserQuota = quotaArtifacts ? getUserQuota(quotaArtifacts, userKey) : undefined;
  const effectiveUserQuotaValue = artifactUserQuota !== undefined ? artifactUserQuota : userQuotaValue;

  const hasBillingData = details.hasBillingData;
  const userCostLabels = useMemo(() => getBillingCostLabels(), []);

  const { userDailyData, dailyConsumption } = useMemo(
    () => selectDetailTimeline(details, reportMonth), [details, reportMonth]);

  const effectiveUserAggregate = useMemo(
    () => userAggregate === undefined
      ? usageArtifacts?.users.find((entry) => (entry.userKey ?? entry.user) === userKey)
      : userAggregate ?? undefined,
    [userKey, userAggregate, usageArtifacts]
  );
  const { organization, costCenter } = useMemo(() => {
    if (effectiveUserAggregate) {
      return {
        organization: effectiveUserAggregate.organization,
        costCenter: effectiveUserAggregate.costCenter,
      };
    }

    return { organization: undefined, costCenter: undefined };
  }, [effectiveUserAggregate]);

  const quotaValue = isKnownQuotaValue(effectiveUserQuotaValue)
    ? effectiveUserQuotaValue
    : 'unknown';

  const showTokens = analysisCtx?.tokenArtifacts !== null && tokens.hasAnyTokenData;
  const userTokenTotals = showTokens ? tokens.totals : null;
  const hasUserCostCenters = details.header.costCenters.length > 0;
  const dailyBreakdownRows = hasBillingData || showTokens ? details.dailyModels : [];
  const productCosts = hasBillingData ? details.productCosts : [];
  const costCenterCosts = hasBillingData ? details.costCenterCosts : [];

  const userActualPlan = getQuotaTier(effectiveUserQuotaValue);
  const appClientId = effectiveUserAggregate?.appClientId;
  const planName = userActualPlan === 'access' ? 'Copilot access'
    : userActualPlan === 'business' ? 'Copilot Business'
      : userActualPlan === 'enterprise' ? 'Copilot Enterprise' : 'Unknown';
  const showIncludedCredits = userActualPlan !== 'access';

  const headerSummary = useMemo(
    () => {
      const summary = summarizeUserHeader(details.header, quotaValue, hasBillingData);
      return {
        ...summary,
        organizations: summary.organizations.length > 0 ? summary.organizations : organization ? [organization] : [],
        costCenters: summary.costCenters.length > 0 ? summary.costCenters : costCenter ? [costCenter] : [],
      };
    },
    [details.header, quotaValue, hasBillingData, organization, costCenter]
  );

  const handleCopyUser = async () => {
    try {
      await navigator.clipboard.writeText(appClientId ?? user);
    } catch (error) {
      console.error('Failed to copy user to clipboard:', error);
    }
  };

  return (
    <div className="space-y-6">
      <UserDetailsHeader
        user={user}
        userId={effectiveUserAggregate?.userId}
        appClientId={appClientId}
        reportedUsernames={effectiveUserAggregate?.reportedUsernames}
        reportedUserIds={effectiveUserAggregate?.reportedUserIds}
        planName={planName}
        summary={headerSummary}
        showIncluded={appClientId === undefined && showIncludedCredits}
        backLabel={backLabel}
        onBack={onBack}
        onCopyUser={handleCopyUser}
      />

      {userTokenTotals && <UserTokenBreakdown userTokenTotals={userTokenTotals} />}

      <UserBillingTables
        costCenterCosts={costCenterCosts}
        productCosts={productCosts}
        showIncludedCredits={showIncludedCredits}
        userCostLabels={userCostLabels}
      />

      {dailyConsumption.length > 0 && (
        <section aria-labelledby="user-daily-consumption-title" className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden min-h-[20rem]">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id="user-daily-consumption-title" className="text-sm font-medium text-(--fgColor-default)">Daily Consumption</h3>
            <p className="text-xs text-(--fgColor-muted) mt-1">
              {showIncludedCredits ? 'Included and additional usage by day in USD' : 'Additional usage by day in USD'}
            </p>
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-96 2xl:h-[28rem] w-full">
              <DailyConsumptionChart data={dailyConsumption} showIncluded={showIncludedCredits} />
            </div>
          </div>
        </section>
      )}

      <UserDailyModelUsage userDailyData={userDailyData} userModels={details.models} />

      <UserConsumptionMetrics
        key={userKey}
        metrics={{ ...details.consumption, tokens: analysisCtx?.tokenArtifacts !== null ? tokens : undefined }}
        reportMonth={reportMonth}
      />

      {dailyBreakdownRows.length > 0 && (
        <UserDailyModelBreakdown
          dailyBreakdownRows={dailyBreakdownRows}
          hasUserCostCenters={hasUserCostCenters}
          showTokens={showTokens}
          hasBillingData={hasBillingData}
          showIncludedCredits={showIncludedCredits}
          userCostLabels={userCostLabels}
        />
      )}
    </div>
  );
}
