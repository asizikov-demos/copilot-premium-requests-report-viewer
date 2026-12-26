'use client';

import { useState, useMemo, useCallback } from 'react';
import { Button } from '@primer/react';

import type { UsersConsumptionHeatmapProps } from '@/components/charts/UsersConsumptionHeatmap';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useSortableTable } from '@/hooks/useSortableTable';
import { useDetailSelection } from '@/navigation/ReportNavigation';
import { VIEW_LABELS } from '@/navigation/routes';
import type { UserSummary } from '@/utils/analytics';
import { getQuotaTier } from '@/utils/analytics/quota';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { formatUsageAccount } from '@/utils/formatters';
import { getUserQuota, type BillingArtifacts, type QuotaArtifacts, type UsageArtifacts } from '@/utils/ingestion';

import { UserDetailsView } from './UserDetailsView';
import { paginateRows } from './primitives/TablePagination';
import { CopilotPlanSummary } from './users/CopilotPlanSummary';
import { UserConsumptionHeatmapCard } from './users/UserConsumptionHeatmapCard';
import { UserFilters, ALL_FILTERS_VALUE, NO_COST_CENTERS_FILTER_VALUE } from './users/UserFilters';
import { UserResults, type UserSortColumn } from './users/UserResults';

function getPlanDisplayName(quotaValue: number | 'unknown' | undefined): string {
  const tier = getQuotaTier(quotaValue);
  if (tier === 'access') return 'Access';
  if (tier === 'business') return 'Business';
  if (tier === 'enterprise') return 'Enterprise';
  return 'Unknown';
}

function getUserKey(user: UserSummary): string {
  return user.userKey ?? user.user;
}

interface UsersOverviewProps {
  userData: UserSummary[];
  dailyCumulativeData: UsersConsumptionHeatmapProps['dailyCumulativeData'];
  quotaArtifacts: QuotaArtifacts;
  usageArtifacts: UsageArtifacts;
  billingArtifacts?: BillingArtifacts;
}

export function UsersOverview({ userData, dailyCumulativeData, quotaArtifacts, usageArtifacts, billingArtifacts }: UsersOverviewProps) {
  const [showChart, setShowChart] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedOrganization, setSelectedOrganization] = useState(ALL_FILTERS_VALUE);
  const [selectedCostCenter, setSelectedCostCenter] = useState(ALL_FILTERS_VALUE);
  const [selectedPlan, setSelectedPlan] = useState(ALL_FILTERS_VALUE);
  const [searchQuery, setSearchQuery] = useState('');
  const { selected: selectedUser, parentView, open: openUser, close: closeUser } = useDetailSelection('users', 'user');
  const isMobile = useIsMobile();
  const userCosts = billingArtifacts?.userMap;
  const hasApps = userData.some((user) => user.appClientId !== undefined);
  const canShowChart = !hasApps || usageArtifacts.userCount > 0;

  const hasCosts = useMemo(() => {
    for (const costs of userCosts?.values() ?? []) {
      if ((costs.gross ?? 0) > 0 || (costs.net ?? 0) > 0) {
        return true;
      }
    }

    return false;
  }, [userCosts]);

  const costLabels = useMemo(() => getBillingCostLabels(), []);
  const userCredits = useMemo(
    () => new Map(usageArtifacts.users.map((user) => [user.userKey ?? user.user, user.totalCredits])),
    [usageArtifacts.users]
  );
  const columns = useMemo<UserSortColumn[]>(() => [
    'plan',
    'totalCredits',
    ...(hasCosts ? ['gross', 'discount', 'net'] as UserSortColumn[] : [])
  ], [hasCosts]);

  const getSortableValue = useCallback((row: UserSummary, column: UserSortColumn) => {
    if (column === 'plan') {
      const quota = getUserQuota(quotaArtifacts, getUserKey(row));
      return quota === 'unknown' ? Number.NEGATIVE_INFINITY : quota;
    }

    if (column === 'totalCredits') return userCredits.get(getUserKey(row)) ?? row.totalCredits;
    if (column === 'gross' || column === 'discount' || column === 'net') {
      return userCosts?.get(getUserKey(row))?.[column] ?? 0;
    }
    return 0;
  }, [quotaArtifacts, userCosts, userCredits]);

  const organizationOptions = useMemo(() => {
    const organizations = userData
      .map((user) => user.organization)
      .filter((organization): organization is string => Boolean(organization));

    return Array.from(new Set(organizations)).sort((a, b) => a.localeCompare(b));
  }, [userData]);

  const costCenterOptions = useMemo(() => {
    const costCenters = userData.flatMap((user) => (
      user.costCenters ?? (user.costCenter ? [user.costCenter] : [])
    ));

    return Array.from(new Set(costCenters)).sort((a, b) => a.localeCompare(b));
  }, [userData]);

  const getUserPlanLabel = useCallback((user: string): string | null => {
    const q = getUserQuota(quotaArtifacts, user);
    const tier = getQuotaTier(q);
    if (tier === 'access') return 'Copilot access';
    if (tier === 'enterprise') return 'Copilot Enterprise';
    if (tier === 'business') return 'Copilot Business';
    return null;
  }, [quotaArtifacts]);

  const getUserPlanDisplayName = useCallback((user: string): string => (
    getPlanDisplayName(getUserQuota(quotaArtifacts, user))
  ), [quotaArtifacts]);

  const planOptions = useMemo(() => {
    const plans = new Set<string>();
    for (const user of userData) {
      const plan = getUserPlanLabel(getUserKey(user));
      if (plan) plans.add(plan);
    }
    return Array.from(plans).sort();
  }, [userData, getUserPlanLabel]);

  const effectiveSelectedOrganization = organizationOptions.includes(selectedOrganization)
    ? selectedOrganization
    : ALL_FILTERS_VALUE;

  const effectiveSelectedCostCenter = selectedCostCenter === NO_COST_CENTERS_FILTER_VALUE || costCenterOptions.includes(selectedCostCenter)
    ? selectedCostCenter
    : ALL_FILTERS_VALUE;

  const effectiveSelectedPlan = planOptions.includes(selectedPlan)
    ? selectedPlan
    : ALL_FILTERS_VALUE;

  const filteredUserData = useMemo(() => (
    userData.filter((user) => {
      const query = searchQuery.toLowerCase();
      const matchesSearch = query === '' || formatUsageAccount(user).toLowerCase().includes(query)
        || user.userId?.toLowerCase().includes(query)
        || user.reportedUsernames?.some((name) => name.toLowerCase().includes(query))
        || user.reportedUserIds?.some((id) => id.toLowerCase().includes(query));
      const matchesOrganization = effectiveSelectedOrganization === ALL_FILTERS_VALUE || user.organization === effectiveSelectedOrganization;
      const userCostCenters = user.costCenters ?? (user.costCenter ? [user.costCenter] : []);
      const matchesCostCenter = effectiveSelectedCostCenter === ALL_FILTERS_VALUE
        || (effectiveSelectedCostCenter === NO_COST_CENTERS_FILTER_VALUE
          ? userCostCenters.length === 0
          : userCostCenters.includes(effectiveSelectedCostCenter));
      const matchesPlan = effectiveSelectedPlan === ALL_FILTERS_VALUE || getUserPlanLabel(getUserKey(user)) === effectiveSelectedPlan;

      return matchesSearch && matchesOrganization && matchesCostCenter && matchesPlan;
    })
  ), [userData, searchQuery, effectiveSelectedOrganization, effectiveSelectedCostCenter, effectiveSelectedPlan, getUserPlanLabel]);

  const {
    sortedData: sortedUserData,
    getColumnSort,
  } = useSortableTable({
    data: filteredUserData,
    columns,
    getSortableValue,
    defaultSort: { column: 'totalCredits', direction: 'desc' }
  });

  const chartUsers = useMemo(() => {
    return filteredUserData.filter((user) => user.appClientId === undefined).map(getUserKey);
  }, [filteredUserData]);

  const { pageItems: paginatedUserData, activePage } = useMemo(
    () => paginateRows(sortedUserData, currentPage),
    [sortedUserData, currentPage]
  );
  const selectedUserAggregate = useMemo(
    () => userData.find((entry) => getUserKey(entry) === selectedUser),
    [selectedUser, userData]
  );

  const getColumnSortWithReset = (column: UserSortColumn) => {
    const sort = getColumnSort(column);
    return {
      ...sort,
      onSort: () => {
        sort.onSort();
        setCurrentPage(0);
      },
    };
  };

  if (selectedUser) {
    return (
      <UserDetailsView
        user={selectedUserAggregate?.user ?? selectedUser}
        userKey={selectedUser}
        userQuotaValue={getUserQuota(quotaArtifacts, selectedUser)}
        userAggregate={selectedUserAggregate ?? null}
        backLabel={parentView ? VIEW_LABELS[parentView] : undefined}
        onBack={closeUser}
      />
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">Users Overview</h2>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {isMobile && canShowChart && (
            <Button size="small" onClick={() => setShowChart(!showChart)}>
              {showChart ? 'Show Table' : 'Show Chart'}
            </Button>
          )}

        </div>
      </div>

      <CopilotPlanSummary userData={userData} quotaArtifacts={quotaArtifacts} />

      <UserFilters
        hasApps={hasApps}
        searchQuery={searchQuery}
        organizationOptions={organizationOptions}
        costCenterOptions={costCenterOptions}
        planOptions={planOptions}
        selectedOrganization={effectiveSelectedOrganization}
        selectedCostCenter={effectiveSelectedCostCenter}
        selectedPlan={effectiveSelectedPlan}
        onSearchChange={(value) => { setSearchQuery(value); setCurrentPage(0); }}
        onOrganizationChange={(value) => { setSelectedOrganization(value); setCurrentPage(0); }}
        onCostCenterChange={(value) => { setSelectedCostCenter(value); setCurrentPage(0); }}
        onPlanChange={(value) => { setSelectedPlan(value); setCurrentPage(0); }}
      />

      {canShowChart && (!isMobile || showChart) && (
        <UserConsumptionHeatmapCard
          dailyCumulativeData={dailyCumulativeData}
          chartUsers={chartUsers}
          isMobile={isMobile}
          onHideChart={() => setShowChart(false)}
        />
      )}

      {(!isMobile || !showChart || !canShowChart) && (
        <UserResults
          paginatedUserData={paginatedUserData}
          userCredits={userCredits}
          userCosts={userCosts}
          costLabels={costLabels}
          hasCosts={hasCosts}
          hasApps={hasApps}
          isMobile={isMobile}
          filteredCount={filteredUserData.length}
          totalCount={userData.length}
          sortedCount={sortedUserData.length}
          activePage={activePage}
          onPageChange={setCurrentPage}
          onSelectUser={openUser}
          getColumnSort={getColumnSortWithReset}
          getUserPlanDisplayName={getUserPlanDisplayName}
        />
      )}

      {userData.length === 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md px-6 py-8 text-center text-(--fgColor-muted)">
          No user data available
        </div>
      )}

      {userData.length > 0 && filteredUserData.length === 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md px-6 py-8 text-center text-(--fgColor-muted)">
          No {hasApps ? 'users or apps' : 'users'} match the current filters
        </div>
      )}
    </div>
  );
}
