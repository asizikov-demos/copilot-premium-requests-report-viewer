'use client';

import { SearchIcon } from '@primer/octicons-react';
import { FormControl, TextInput } from '@primer/react';

import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import { paginateRows, TablePagination } from '@/components/primitives/TablePagination';
import { UserDetailButton } from '@/components/users/UserDetailButton';
import { useOpenUserDetail, useReportEntryViewState } from '@/navigation/ReportNavigation';
import type { UserConsumptionCategory } from '@/utils/analytics/insights';
import { formatDecimalQuantity } from '@/utils/formatters';

interface UserCategoryTableProps {
  users: UserConsumptionCategory[];
}

const initialListState = { query: '', page: 0 };

export function UserCategoryTable({ users }: UserCategoryTableProps) {
  const openUser = useOpenUserDetail();
  const [{ query, page }, setListState] = useReportEntryViewState('categoryUsers', initialListState);
  const matchingUsers = users.filter(user =>
    user.user.toLowerCase().includes(query.trim().toLowerCase()) ||
    user.userId?.toLowerCase().includes(query.trim().toLowerCase())
  );
  const { pageItems: visibleUsers, activePage } = paginateRows(matchingUsers, page);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--borderColor-default) px-5 py-3">
        <FormControl className="max-w-full">
          <FormControl.Label visuallyHidden>Search users in this group</FormControl.Label>
          <TextInput type="search" leadingVisual={SearchIcon} value={query} onChange={event => setListState({ query: event.target.value, page: 0 })} placeholder="Find a user..." className="w-56 max-w-full" />
        </FormControl>
        <span className="text-xs text-(--fgColor-muted)" role="status">{matchingUsers.length} matching {matchingUsers.length === 1 ? 'user' : 'users'}</span>
      </div>
      <Table aria-label="Users in this group">
        <TableHead>
          <TableRow>
            <TableHeader>User</TableHeader>
            <TableHeader kind="number">AI Credits</TableHeader>
            <TableHeader kind="number">Included quota</TableHeader>
            <TableHeader kind="number">Used</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {visibleUsers.map(user => (
            <TableRow key={user.userKey ?? user.user}>
              <TableRowHeader>
                <UserDetailButton account={user} onSelectUser={openUser} />
                {user.userId && <span className="ml-2 text-xs font-normal text-(--fgColor-muted)">ID: {user.userId}</span>}
              </TableRowHeader>
              <TableCell kind="number">{formatDecimalQuantity(user.totalCredits)}</TableCell>
              <TableCell kind="number">{user.quota === 'unknown' ? 'Unknown' : user.quota.toLocaleString()}</TableCell>
              <TableCell kind="number">{user.quota === 'unknown' ? 'Unknown' : `${user.consumptionPercentage.toFixed(1)}%`}</TableCell>
            </TableRow>
          ))}
          {visibleUsers.length === 0 && (
            <TableEmptyRow columnCount={4}>
              {users.length === 0 ? 'No users in this consumption group.' : 'No users match your search.'}
            </TableEmptyRow>
          )}
        </TableBody>
      </Table>
      <TablePagination
        ariaLabel="User category pagination"
        currentPage={activePage}
        itemCount={matchingUsers.length}
        onPageChange={(nextPage) => setListState({ query, page: nextPage })}
      />
    </div>
  );
}
