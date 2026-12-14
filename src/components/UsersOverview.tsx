'use client';

import { useState, useMemo, useCallback } from 'react';
import { SearchIcon, XIcon } from '@primer/octicons-react';
import { Button, FormControl, IconButton, Link, TextInput } from '@primer/react';

import { getQuotaTier } from '@/utils/analytics/quota';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useSortableTable } from '@/hooks/useSortableTable';
import type { UserSummary } from '@/utils/analytics';
import { formatCurrency, formatUsageAccount } from '@/utils/formatters';
import {
  BillingArtifacts,
  getUserQuota,
  QuotaArtifacts,
  UsageArtifacts,
} from '@/utils/ingestion';

import { UsersConsumptionHeatmap } from './charts/UsersConsumptionHeatmap';
import { UserDetailsView } from './UserDetailsView';
import { SortableColumnHeader } from './primitives/SortableColumnHeader';
import { SelectPanelDropdown } from './primitives/SelectPanelDropdown';
import { paginateRows, TablePagination } from './primitives/TablePagination';

type DailyCumulativeData = { date: string; [user: string]: string | number };
const ALL_FILTERS_VALUE = '__all__';
const NO_COST_CENTERS_FILTER_VALUE = '__no_cost_centers__';

function formatHeatmapAiCredits(value: number): string {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: value >= 10 ? 1 : 2,
  });
}

function getPlanDisplayName(quotaValue: number | 'unknown' | undefined): string {
  const tier = getQuotaTier(quotaValue);
  if (tier === 'access') return 'Access';
  if (tier === 'business') return 'Business';
  if (tier === 'enterprise') return 'Enterprise';
  return 'Unknown';
}

function formatUserCount(count: number): string {
  return `${count} ${count === 1 ? 'user' : 'users'}`;
}

function getUserKey(user: UserSummary): string {
  return user.userKey ?? user.user;
}

interface UsersOverviewProps {
  userData: UserSummary[];
  dailyCumulativeData: DailyCumulativeData[];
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
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const isMobile = useIsMobile();

  type ColumnKey = 'plan' | 'totalCredits' | 'aicGrossAmount' | 'gross' | 'discount' | 'net';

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
  const columns = useMemo<ColumnKey[]>(() => [
    'plan',
    'totalCredits',
    ...(hasCosts ? ['gross', 'discount', 'net'] as ColumnKey[] : [])
  ], [hasCosts]);

  const getSortableValue = useCallback((row: UserSummary, column: ColumnKey) => {
    if (column === 'plan') {
      const quota = getUserQuota(quotaArtifacts, getUserKey(row));
      return quota === 'unknown' ? Number.NEGATIVE_INFINITY : quota;
    }

    if (column === 'totalCredits') return userCredits.get(getUserKey(row)) ?? row.totalCredits;
    if (column === 'gross' || column === 'discount' || column === 'net' || column === 'aicGrossAmount') {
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

  const planSummary = useMemo(() => {
    let accessUsers = 0;
    let businessUsers = 0;
    let enterpriseUsers = 0;
    let totalUsers = 0;

    for (const user of userData) {
      if (user.appClientId !== undefined) continue;
      totalUsers++;
      const quota = getUserQuota(quotaArtifacts, getUserKey(user));
      const tier = getQuotaTier(quota);
      if (tier === 'access') {
        accessUsers += 1;
      } else if (tier === 'business') {
        businessUsers += 1;
      } else if (tier === 'enterprise') {
        enterpriseUsers += 1;
      }
    }

    return {
      accessUsers,
      businessUsers,
      enterpriseUsers,
      otherUsers: totalUsers - accessUsers - businessUsers - enterpriseUsers,
      totalUsers,
    };
  }, [quotaArtifacts, userData]);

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
    sortBy,
    sortDirection,
    handleSort
  } = useSortableTable({
    data: filteredUserData,
    columns,
    getSortableValue,
    defaultSort: { column: 'totalCredits', direction: 'desc' }
  });
  
  const chartUsers = useMemo(() => {
    return filteredUserData.filter((user) => user.appClientId === undefined).map(getUserKey);
  }, [filteredUserData]);

  const heatmapTitle = `User Consumption Density Over Time (${chartUsers.length} users)`;
  
  const { pageItems: paginatedUserData, activePage } = useMemo(
    () => paginateRows(sortedUserData, currentPage),
    [sortedUserData, currentPage]
  );
  const selectedUserAggregate = useMemo(
    () => userData.find((entry) => getUserKey(entry) === selectedUser),
    [selectedUser, userData]
  );

  // Reset to first page when sorting changes
  const handleSortWithReset = (column: ColumnKey) => {
    handleSort(column);
    setCurrentPage(0);
  };
  
  if (selectedUser) {
    return (
      <UserDetailsView
        user={selectedUserAggregate?.user ?? selectedUser}
        userKey={selectedUser}
        userQuotaValue={getUserQuota(quotaArtifacts, selectedUser)}
        userAggregate={selectedUserAggregate ?? null}
        onBack={() => setSelectedUser(null)}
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

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <table className="min-w-full" aria-label="Copilot plan summary">
          <thead>
            <tr className="border-b border-(--borderColor-default)">
              <th className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted)">
                Plan
              </th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted)">
                Users
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-(--borderColor-default)">
            {planSummary.accessUsers > 0 && (
              <tr className="hover:bg-(--bgColor-muted) transition-colors duration-150">
                <td className="px-5 py-3 whitespace-nowrap text-sm font-medium text-(--fgColor-default)">Copilot access</td>
                <td className="px-5 py-3 whitespace-nowrap text-sm font-mono tabular-nums text-(--fgColor-muted) text-right">{formatUserCount(planSummary.accessUsers)}</td>
              </tr>
            )}
            <tr className="hover:bg-(--bgColor-muted) transition-colors duration-150">
              <td className="px-5 py-3 whitespace-nowrap text-sm font-medium text-(--fgColor-default)">Copilot Business</td>
              <td className="px-5 py-3 whitespace-nowrap text-sm font-mono tabular-nums text-(--fgColor-muted) text-right">{formatUserCount(planSummary.businessUsers)}</td>
            </tr>
            <tr className="hover:bg-(--bgColor-muted) transition-colors duration-150">
              <td className="px-5 py-3 whitespace-nowrap text-sm font-medium text-(--fgColor-default)">Copilot Enterprise</td>
              <td className="px-5 py-3 whitespace-nowrap text-sm font-mono tabular-nums text-(--fgColor-muted) text-right">{formatUserCount(planSummary.enterpriseUsers)}</td>
            </tr>
            <tr className="hover:bg-(--bgColor-muted) transition-colors duration-150">
              <td className="px-5 py-3 whitespace-nowrap text-sm font-medium text-(--fgColor-default)">Others</td>
              <td className="px-5 py-3 whitespace-nowrap text-sm font-mono tabular-nums text-(--fgColor-muted) text-right">{formatUserCount(planSummary.otherUsers)}</td>
            </tr>
            <tr className="bg-(--bgColor-muted)">
              <td className="px-5 py-3 whitespace-nowrap text-sm font-semibold text-(--fgColor-default)">Total</td>
              <td className="px-5 py-3 whitespace-nowrap text-sm font-mono font-semibold tabular-nums text-(--fgColor-default) text-right">{formatUserCount(planSummary.totalUsers)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
        <FormControl>
          <FormControl.Label>{hasApps ? 'Search users and apps' : 'Search users'}</FormControl.Label>
          <TextInput
            block
            size="large"
            leadingVisual={SearchIcon}
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(0); }}
            placeholder={hasApps ? 'Filter by user or app client ID...' : 'Filter by username...'}
            className="min-w-56"
          />
        </FormControl>

        {organizationOptions.length > 0 && (
          <SelectPanelDropdown
            label="Organization"
            value={effectiveSelectedOrganization}
            onChange={(value) => {
              setSelectedOrganization(value);
              setCurrentPage(0);
            }}
            className="min-w-56"
            filterLabel="Filter organizations"
            options={[
              { value: ALL_FILTERS_VALUE, label: 'All organizations' },
              ...organizationOptions.map((organization) => ({ value: organization, label: organization })),
            ]}
          />
        )}

        {costCenterOptions.length > 0 && (
          <SelectPanelDropdown
            label="Cost center"
            value={effectiveSelectedCostCenter}
            onChange={(value) => {
              setSelectedCostCenter(value);
              setCurrentPage(0);
            }}
            className="min-w-56"
            filterLabel="Filter cost centers"
            options={[
              { value: ALL_FILTERS_VALUE, label: 'All cost centers' },
              { value: NO_COST_CENTERS_FILTER_VALUE, label: 'No cost centers' },
              ...costCenterOptions.map((costCenter) => ({ value: costCenter, label: costCenter })),
            ]}
          />
        )}

        {planOptions.length > 1 && (
          <SelectPanelDropdown
            label="Copilot Plan"
            value={effectiveSelectedPlan}
            onChange={(value) => {
              setSelectedPlan(value);
              setCurrentPage(0);
            }}
            className="min-w-56"
            filterLabel="Filter plans"
            options={[
              { value: ALL_FILTERS_VALUE, label: 'All plans' },
              ...planOptions.map((plan) => ({ value: plan, label: plan })),
            ]}
          />
        )}
      </div>

      {/* AI Credits Consumption Card */}
      {canShowChart && (!isMobile || showChart) && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-sm font-medium text-(--fgColor-default)">
                  AI Credits Consumption
                </h3>
                <p className="text-xs text-(--fgColor-muted) mt-0.5">
                  Daily cumulative AI Credits usage
                </p>
              </div>
              {isMobile && (
                <IconButton
                  icon={XIcon}
                  variant="invisible"
                  size="small"
                  aria-label="Hide chart"
                  onClick={() => setShowChart(false)}
                />
              )}
            </div>
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-96 2xl:h-[28rem] relative">
              <UsersConsumptionHeatmap
                dailyCumulativeData={dailyCumulativeData}
                users={chartUsers}
                title={heatmapTitle}
                valueAxisLabel="AI Credits Used"
                valueUnitLabel="AI Credits"
                formatValue={formatHeatmapAiCredits}
              />
            </div>
          </div>
        </div>
      )}

      {/* Users Table Card */}
      {(!isMobile || !showChart || !canShowChart) && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 className="text-sm font-medium text-(--fgColor-default)">{hasApps ? 'Users and apps' : 'Users'}</h3>
            <p className="text-xs text-(--fgColor-muted) mt-0.5">
              Showing {filteredUserData.length} of {userData.length} {hasApps ? 'users and apps' : 'users'}
            </p>
          </div>

          {/* Mobile Summary Cards */}
          {isMobile && (
            <div className="p-4 space-y-2 sm:hidden">
              {paginatedUserData.map((user) => {
                const userKey = getUserKey(user);
                const credits = userCredits.get(userKey) ?? user.totalCredits;
                const costs = userCosts?.get(userKey);
                const planDisplay = user.appClientId === undefined ? getUserPlanDisplayName(userKey) : '—';

                return (
                <button
                  key={userKey}
                  onClick={() => setSelectedUser(userKey)}
                  className="w-full bg-(--bgColor-muted) rounded-md p-4 hover:bg-(--bgColor-neutral-muted) transition-colors duration-150 text-left"
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-medium text-(--fgColor-default) truncate flex-1 mr-2">
                      {formatUsageAccount(user)}
                    </span>
                    <span className="text-sm font-mono text-(--fgColor-default)">
                      {credits.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-xs text-(--fgColor-muted)">
                    {planDisplay}
                    {user.userId && <span className="ml-2">ID: {user.userId}</span>}
                  </div>
                  {hasCosts && ((costs?.gross ?? 0) > 0 || (costs?.discount ?? 0) > 0 || (costs?.net ?? 0) > 0) && (
                    <div className="flex items-center gap-3 mt-1.5 text-xs font-mono tabular-nums">
                      <span className="text-(--fgColor-muted)">{formatCurrency(costs?.gross ?? 0)}</span>
                      <span className="text-(--fgColor-success)">-{formatCurrency(costs?.discount ?? 0)}</span>
                      <span className="font-semibold text-(--fgColor-default)">{formatCurrency(costs?.net ?? 0)}</span>
                    </div>
                  )}
                </button>
              )})}

              <TablePagination
                ariaLabel="Users pagination"
                currentPage={activePage}
                itemCount={sortedUserData.length}
                onPageChange={setCurrentPage}
              />
            </div>
          )}

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-auto">
            <table className="min-w-full" aria-label={hasApps ? 'Users and apps' : 'Users'}>
            <thead className="bg-(--bgColor-muted) sticky top-0 z-20">
              <tr>
                <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-(--fgColor-muted) uppercase tracking-[0.05em] bg-(--bgColor-muted) sticky left-0 z-30 min-w-40 border-r border-(--borderColor-default)">
                  User
                </th>
                <SortableColumnHeader
                  label="Plan"
                  active={sortBy === 'plan'}
                  direction={sortDirection}
                  onSort={() => handleSortWithReset('plan')}
                  className="min-w-24"
                />
                <SortableColumnHeader
                  label="Total AI Credits"
                  active={sortBy === 'totalCredits'}
                  direction={sortDirection}
                  onSort={() => handleSortWithReset('totalCredits')}
                  className="min-w-32"
                />
                {hasCosts && (
                  <>
                    <SortableColumnHeader
                      label={costLabels.gross}
                      active={sortBy === 'gross'}
                      direction={sortDirection}
                      onSort={() => handleSortWithReset('gross')}
                      className="min-w-28"
                    />
                    <SortableColumnHeader
                      label={costLabels.discount}
                      active={sortBy === 'discount'}
                      direction={sortDirection}
                      onSort={() => handleSortWithReset('discount')}
                      className="min-w-28"
                    />
                    <SortableColumnHeader
                      label={costLabels.net}
                      active={sortBy === 'net'}
                      direction={sortDirection}
                      onSort={() => handleSortWithReset('net')}
                      className="min-w-24"
                    />
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--borderColor-muted)">
              {paginatedUserData.map((user) => {
                const userKey = getUserKey(user);
                const credits = userCredits.get(userKey) ?? user.totalCredits;
                const planDisplay = user.appClientId === undefined ? getUserPlanDisplayName(userKey) : '—';
                const accountName = formatUsageAccount(user);

                return (
                <tr key={userKey} className="group hover:bg-(--bgColor-muted) transition-colors duration-150">
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-medium sticky left-0 z-10 bg-(--bgColor-default) group-hover:bg-(--bgColor-muted) transition-colors duration-150 border-r border-(--borderColor-default)">
                    <Link
                      as="button"
                      type="button"
                      onClick={() => setSelectedUser(userKey)}
                      title={`View details for ${accountName}${user.userId ? ` (user ID ${user.userId})` : ''}`}
                    >
                      {accountName}
                    </Link>
                    {user.userId && (
                      <span className="ml-2 text-xs text-(--fgColor-muted)">ID: {user.userId}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-(--fgColor-muted)">
                    {planDisplay}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-mono font-medium tabular-nums text-right text-(--fgColor-default)">
                    {credits.toFixed(2)}
                  </td>
                  {(() => {
                    const costs = userCosts?.get(userKey);
                    return (
                      <>
                        {hasCosts && (
                          <>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-(--fgColor-muted) font-mono tabular-nums text-right">
                              {formatCurrency(costs?.gross ?? 0)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-(--fgColor-success) font-mono tabular-nums text-right">
                              -{formatCurrency(costs?.discount ?? 0)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-(--fgColor-default) font-mono tabular-nums text-right">
                              {formatCurrency(costs?.net ?? 0)}
                            </td>
                          </>
                        )}
                      </>
                    );
                  })()}
                </tr>
              )})}
            </tbody>
          </table>

          {/* Desktop Pagination */}
          <TablePagination
            ariaLabel="Users pagination"
            currentPage={activePage}
            itemCount={sortedUserData.length}
            onPageChange={setCurrentPage}
          />
          </div>
        </div>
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
