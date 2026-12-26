'use client';

import React from 'react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import { paginateRows, TablePagination } from '@/components/primitives/TablePagination';
import { UserDetailButton } from '@/components/users/UserDetailButton';
import { useOpenUserDetail } from '@/navigation/ReportNavigation';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';

export interface AgentUsageTableRow {
  user: string;
  userKey?: string;
  userId?: string;
  appClientId?: string;
  quantity: number;
  gross: number;
  included: number;
  additional: number;
}

interface AgentUsersTableProps {
  tableTitle: string;
  rows: AgentUsageTableRow[];
  showCosts: boolean;
  costLabels: BillingCostLabels;
}

export function AgentUsersTable({
  tableTitle,
  rows,
  showCosts,
  costLabels,
}: AgentUsersTableProps) {
  const openUser = useOpenUserDetail();
  const titleId = React.useId();
  const [paginationState, setPaginationState] = React.useState({ rows, page: 0 });
  const currentPage = paginationState.rows === rows ? paginationState.page : 0;
  const { pageItems: visibleRows, activePage } = paginateRows(rows, currentPage);

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <h3 id={titleId} className="text-sm font-medium text-(--fgColor-default)">{tableTitle}</h3>
      </div>
      <Table aria-labelledby={titleId}>
        <TableHead>
          <TableRow>
            <TableHeader>{rows.some((row) => row.appClientId !== undefined) ? 'User / app' : 'User'}</TableHeader>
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
          {visibleRows.map((user) => (
            <TableRow key={user.userKey ?? user.user}>
              <TableRowHeader>
                <UserDetailButton account={user} onSelectUser={openUser} />
                {user.userId && <span className="ml-2 text-xs font-normal text-(--fgColor-muted)">ID: {user.userId}</span>}
              </TableRowHeader>
              <TableCell kind="number" className="text-(--fgColor-default)">
                {formatDecimalQuantity(user.quantity)}
              </TableCell>
              {showCosts && (
                <>
                  <TableCell kind="number">{formatCurrency(user.gross)}</TableCell>
                  <TableCell kind="number" className="text-(--fgColor-success)">
                    -{formatCurrency(user.included)}
                  </TableCell>
                  <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                    {formatCurrency(user.additional)}
                  </TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePagination
        ariaLabel={`${tableTitle} pagination`}
        currentPage={activePage}
        itemCount={rows.length}
        onPageChange={(page) => setPaginationState({ rows, page })}
      />
    </div>
  );
}
