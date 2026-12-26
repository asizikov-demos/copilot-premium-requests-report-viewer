import { useId, useMemo } from 'react';
import { SearchIcon } from '@primer/octicons-react';
import { FormControl, TextInput } from '@primer/react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import { paginateRows, TablePagination } from '@/components/primitives/TablePagination';
import { UserDetailButton } from '@/components/users/UserDetailButton';
import { useOpenUserDetail, useReportEntryViewState } from '@/navigation/ReportNavigation';
import type { BillingCostLabels } from '@/utils/billingLabels';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { formatCurrency, formatDecimalQuantity, formatUsageAccount } from '@/utils/formatters';

interface BillingGroupUsersTableProps {
  groupLabel: string;
  userRows: DetailArtifacts['userRows'];
  showCosts: boolean;
  costLabels: BillingCostLabels;
}

const initialListState = { query: '', page: 0 };

export function BillingGroupUsersTable({ groupLabel, userRows, showCosts, costLabels }: BillingGroupUsersTableProps) {
  const openUser = useOpenUserDetail();
  const [{ query: userSearch, page: userPage }, setListState] = useReportEntryViewState('billingGroupUsers', initialListState);
  const accountsTitleId = useId();
  const hasApps = userRows.some((row) => row.appClientId !== undefined);
  const accountsLabel = hasApps ? 'Users and apps' : 'Users';

  const filteredUserRows = useMemo(() => {
    const query = userSearch.trim().toLowerCase();

    return query === '' ? userRows : userRows.filter((row) =>
      formatUsageAccount(row).toLowerCase().includes(query) || row.userId?.toLowerCase().includes(query)
    );
  }, [userRows, userSearch]);
  const { pageItems: paginatedUserRows, activePage: activeUserPage } = useMemo(
    () => paginateRows(filteredUserRows, userPage),
    [filteredUserRows, userPage]
  );

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default) flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 id={accountsTitleId} className="text-sm font-medium text-(--fgColor-default)">{accountsLabel}</h3>
          <p className="text-xs text-(--fgColor-muted) mt-0.5">
            Showing {filteredUserRows.length} of {userRows.length} {hasApps ? 'accounts' : userRows.length === 1 ? 'user' : 'users'} in this {groupLabel}.
          </p>
        </div>
        <FormControl>
          <FormControl.Label visuallyHidden>Search {accountsLabel.toLowerCase()}</FormControl.Label>
          <TextInput
            block
            leadingVisual={SearchIcon}
            value={userSearch}
            onChange={(event) => setListState({ query: event.target.value, page: 0 })}
            placeholder={hasApps ? 'Filter by user or app client ID...' : 'Filter by username...'}
            className="min-w-56"
          />
        </FormControl>
      </div>
      {filteredUserRows.length > 0 ? (
        <>
          <Table aria-labelledby={accountsTitleId}>
            <TableHead>
              <TableRow>
                <TableHeader>{hasApps ? 'User / app' : 'User'}</TableHeader>
                <TableHeader kind="number">AI Credits</TableHeader>
                {showCosts && (
                  <>
                    <TableHeader kind="number">{costLabels.gross}</TableHeader>
                    <TableHeader kind="number">{costLabels.discount}</TableHeader>
                    <TableHeader kind="number">{costLabels.net}</TableHeader>
                  </>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedUserRows.map((row) => (
                <TableRow key={row.userKey ?? row.user}>
                  <TableRowHeader>
                    <UserDetailButton account={row} onSelectUser={openUser} />
                    {row.userId && <span className="ml-2 text-xs font-normal text-(--fgColor-muted)">ID: {row.userId}</span>}
                  </TableRowHeader>
                  <TableCell kind="number">{formatDecimalQuantity(row.quantity)}</TableCell>
                  {showCosts && (
                    <>
                      <TableCell kind="number">{formatCurrency(row.gross)}</TableCell>
                      <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(row.discount)}</TableCell>
                      <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(row.net)}</TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            ariaLabel="Users pagination"
            currentPage={activeUserPage}
            itemCount={filteredUserRows.length}
            onPageChange={(page) => setListState({ query: userSearch, page })}
          />
        </>
      ) : (
        <div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">
          {userRows.length === 0 ? 'No data available' : `No ${hasApps ? 'users or apps' : 'users'} match "${userSearch}"`}
        </div>
      )}
    </div>
  );
}
