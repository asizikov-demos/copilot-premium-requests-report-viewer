import { useId } from 'react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';

interface UserDailyModelBreakdownProps {
  dailyBreakdownRows: DetailArtifacts['dailyModels'];
  hasUserCostCenters: boolean;
  showTokens: boolean;
  hasBillingData: boolean;
  showIncludedCredits: boolean;
  userCostLabels: BillingCostLabels;
}

export function UserDailyModelBreakdown({
  dailyBreakdownRows, hasUserCostCenters, showTokens, hasBillingData, showIncludedCredits, userCostLabels,
}: UserDailyModelBreakdownProps) {
  const dailyBreakdownTitleId = useId();

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <h3 id={dailyBreakdownTitleId} className="text-sm font-medium text-(--fgColor-default)">Daily Model Usage Breakdown</h3>
        {showTokens && (
          <p className="text-xs text-(--fgColor-muted) mt-1">
            Cache success rate = cache read ÷ (input + cache read + cache write). Partial rates use rows with all three counts reported; — means no rows reported all counts or their combined total is zero.
          </p>
        )}
      </div>
      <Table aria-labelledby={dailyBreakdownTitleId}>
          <TableHead>
            <TableRow>
              <TableHeader className="w-28">Date</TableHeader>
              <TableHeader>Model</TableHeader>
              {hasUserCostCenters && (
                <TableHeader>Cost Center</TableHeader>
              )}
              <TableHeader kind="number">AI Credits</TableHeader>
              {showTokens && (
                <TableHeader kind="number">Cache Success Rate</TableHeader>
              )}
              {hasBillingData && (
                <>
                  <TableHeader kind="number">{userCostLabels.gross}</TableHeader>
                  {showIncludedCredits && (
                    <TableHeader kind="number">{userCostLabels.discountSummary}</TableHeader>
                  )}
                  <TableHeader kind="number">{userCostLabels.netSummary}</TableHeader>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {dailyBreakdownRows.map((row, idx) => (
              <TableRow key={`${row.date}-${row.model}-${idx}`}>
                {row.isFirstInDate && (
                  <TableRowHeader rowSpan={row.rowSpan} className="w-28 align-top">
                    {row.date}
                  </TableRowHeader>
                )}
                <TableCell className="whitespace-normal">- {row.model}</TableCell>
                {hasUserCostCenters && (
                  <TableCell>{row.costCenter ?? '—'}</TableCell>
                )}
                <TableCell kind="number" className="text-(--fgColor-default)">{formatDecimalQuantity(row.credits)}</TableCell>
                {showTokens && (
                  <TableCell kind="number">
                    {row.cacheSuccessRate ? (
                      <>
                        {row.cacheSuccessRate.percent.toFixed(1)}%
                        {row.cacheSuccessRate.reportedRows < row.cacheSuccessRate.totalRows && (
                          <span
                            className="ml-1 text-xs"
                            title={`${row.cacheSuccessRate.reportedRows} of ${row.cacheSuccessRate.totalRows} rows reported input, cache read, and cache write tokens`}
                          >
                            (partial)
                          </span>
                        )}
                      </>
                    ) : (
                      <span aria-label="Not reported">—</span>
                    )}
                  </TableCell>
                )}
                {hasBillingData && (
                  <>
                    <TableCell kind="number">{formatCurrency(row.gross)}</TableCell>
                    {showIncludedCredits && (
                      <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(row.discount)}</TableCell>
                    )}
                    <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(row.net)}</TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
      </Table>
    </div>
  );
}
