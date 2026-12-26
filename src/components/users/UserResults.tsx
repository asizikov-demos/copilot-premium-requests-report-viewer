import { useId } from 'react';
import { Link } from '@primer/react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import { TablePagination } from '@/components/primitives/TablePagination';
import type { ColumnSort } from '@/hooks/useSortableTable';
import type { UserSummary } from '@/utils/analytics';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatCurrency, formatDecimalQuantity, formatUsageAccount } from '@/utils/formatters';
import type { BillingArtifacts } from '@/utils/ingestion';

export type UserSortColumn = 'plan' | 'totalCredits' | 'gross' | 'discount' | 'net';

interface UserResultsProps {
  paginatedUserData: UserSummary[];
  userCredits: ReadonlyMap<string, number>;
  userCosts?: BillingArtifacts['userMap'];
  costLabels: BillingCostLabels;
  hasCosts: boolean;
  hasApps: boolean;
  isMobile: boolean;
  filteredCount: number;
  totalCount: number;
  sortedCount: number;
  activePage: number;
  onPageChange: (page: number) => void;
  onSelectUser: (user: string) => void;
  getColumnSort: (column: UserSortColumn) => ColumnSort;
  getUserPlanDisplayName: (user: string) => string;
}

export function UserResults({
  paginatedUserData,
  userCredits,
  userCosts,
  costLabels,
  hasCosts,
  hasApps,
  isMobile,
  filteredCount,
  totalCount,
  sortedCount,
  activePage,
  onPageChange,
  onSelectUser,
  getColumnSort,
  getUserPlanDisplayName,
}: UserResultsProps) {
  const usersTitleId = useId();

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <h3 id={usersTitleId} className="text-sm font-medium text-(--fgColor-default)">{hasApps ? 'Users and apps' : 'Users'}</h3>
        <p className="text-xs text-(--fgColor-muted) mt-0.5">
          Showing {filteredCount} of {totalCount} {hasApps ? 'users and apps' : 'users'}
        </p>
      </div>

      {/* Mobile Summary Cards */}
      {isMobile && (
        <div className="p-4 space-y-2 sm:hidden">
          {paginatedUserData.map((user) => {
            const userKey = user.userKey ?? user.user;
            const credits = userCredits.get(userKey) ?? user.totalCredits;
            const costs = userCosts?.get(userKey);
            const planDisplay = user.appClientId === undefined ? getUserPlanDisplayName(userKey) : '—';

            return (
              <button
                key={userKey}
                onClick={() => onSelectUser(userKey)}
                className="w-full bg-(--bgColor-muted) rounded-md p-4 hover:bg-(--bgColor-neutral-muted) transition-colors duration-150 text-left"
              >
                <div className="flex justify-between items-start mb-1">
                  <span className="font-medium text-(--fgColor-default) truncate flex-1 mr-2">
                    {formatUsageAccount(user)}
                  </span>
                  <span className="text-sm font-mono text-(--fgColor-default)">
                    {formatDecimalQuantity(credits)}
                  </span>
                </div>
                <div className="text-xs text-(--fgColor-muted)">
                  {planDisplay}
                  {user.userId && <span className="ml-2">ID: {user.userId}</span>}
                </div>
                {hasCosts && ((costs?.gross ?? 0) > 0 || (costs?.discount ?? 0) > 0 || (costs?.net ?? 0) > 0) && (
                  <div className="mt-1.5 text-xs font-mono tabular-nums">
                    <span className="sr-only">
                      {`${costLabels.gross}: ${formatCurrency(costs?.gross ?? 0)}; ${costLabels.discount}: -${formatCurrency(costs?.discount ?? 0)}; ${costLabels.net}: ${formatCurrency(costs?.net ?? 0)}`}
                    </span>
                    <div aria-hidden="true" className="flex items-center gap-3">
                      <span className="text-(--fgColor-muted)">{formatCurrency(costs?.gross ?? 0)}</span>
                      <span className="text-(--fgColor-success)">-{formatCurrency(costs?.discount ?? 0)}</span>
                      <span className="font-semibold text-(--fgColor-default)">{formatCurrency(costs?.net ?? 0)}</span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}

          <TablePagination
            ariaLabel="Users pagination"
            currentPage={activePage}
            itemCount={sortedCount}
            onPageChange={onPageChange}
          />
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden sm:block">
        <Table aria-labelledby={usersTitleId}>
          <TableHead>
            <TableRow>
              <TableHeader className="sticky left-0 z-30 min-w-40 border-r border-(--borderColor-default) bg-(--bgColor-muted)">
                User
              </TableHeader>
              <TableHeader sort={getColumnSort('plan')} className="min-w-24">Plan</TableHeader>
              <TableHeader kind="number" sort={getColumnSort('totalCredits')} className="min-w-32">Total AI Credits</TableHeader>
              {hasCosts && (
                <>
                  <TableHeader kind="number" sort={getColumnSort('gross')} className="min-w-28">{costLabels.gross}</TableHeader>
                  <TableHeader kind="number" sort={getColumnSort('discount')} className="min-w-28">{costLabels.discount}</TableHeader>
                  <TableHeader kind="number" sort={getColumnSort('net')} className="min-w-24">{costLabels.net}</TableHeader>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {paginatedUserData.map((user) => {
              const userKey = user.userKey ?? user.user;
              const credits = userCredits.get(userKey) ?? user.totalCredits;
              const costs = userCosts?.get(userKey);
              const planDisplay = user.appClientId === undefined ? getUserPlanDisplayName(userKey) : '—';
              const accountName = formatUsageAccount(user);

              return (
                <TableRow key={userKey} className="group">
                  <TableRowHeader className="sticky left-0 z-10 border-r border-(--borderColor-default) bg-(--bgColor-default) group-hover:bg-(--bgColor-muted) transition-colors duration-150">
                    <Link
                      as="button"
                      type="button"
                      onClick={() => onSelectUser(userKey)}
                      title={`View details for ${accountName}${user.userId ? ` (user ID ${user.userId})` : ''}`}
                    >
                      {accountName}
                    </Link>
                    {user.userId && (
                      <span className="ml-2 text-xs text-(--fgColor-muted)">ID: {user.userId}</span>
                    )}
                  </TableRowHeader>
                  <TableCell>{planDisplay}</TableCell>
                  <TableCell kind="number" className="font-medium text-(--fgColor-default)">
                    {formatDecimalQuantity(credits)}
                  </TableCell>
                  {hasCosts && (
                    <>
                      <TableCell kind="number">{formatCurrency(costs?.gross ?? 0)}</TableCell>
                      <TableCell kind="number" className="text-(--fgColor-success)">
                        -{formatCurrency(costs?.discount ?? 0)}
                      </TableCell>
                      <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                        {formatCurrency(costs?.net ?? 0)}
                      </TableCell>
                    </>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <TablePagination
          ariaLabel="Users pagination"
          currentPage={activePage}
          itemCount={sortedCount}
          onPageChange={onPageChange}
        />
      </div>
    </div>
  );
}
