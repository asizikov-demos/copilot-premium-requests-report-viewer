import { Fragment, useId, useState } from 'react';
import { ChevronRightIcon } from '@primer/octicons-react';

import { CostCells, CostColumnHeaders } from '@/components/primitives/CostColumns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatDecimalQuantity, formatUtcDateLabel } from '@/utils/formatters';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';

import { ProductBreakdownDetailRow } from './ProductBreakdownDetailRow';

interface BillingGroupDailyTableProps {
  dailyRows: DetailArtifacts['dailyRows'];
  detailIdPrefix: string;
  showCosts: boolean;
  costLabels: BillingCostLabels;
}

export function BillingGroupDailyTable({ dailyRows, detailIdPrefix, showCosts, costLabels }: BillingGroupDailyTableProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const dailyTitleId = useId();
  const detailColSpan = 2 + (showCosts ? 3 : 0);

  if (dailyRows.length === 0) return null;

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <h3 id={dailyTitleId} className="text-sm font-medium text-(--fgColor-default)">Daily Consumption Breakdown</h3>
        <p className="text-xs text-(--fgColor-muted) mt-0.5">Expand a day to view consumption by product.</p>
      </div>
      <Table aria-labelledby={dailyTitleId}>
        <TableHead>
          <TableRow>
            <TableHeader>Date</TableHeader>
            <TableHeader kind="number">AI Credits</TableHeader>
            {showCosts && <CostColumnHeaders labels={costLabels} />}
          </TableRow>
        </TableHead>
        <TableBody>
          {dailyRows.map((row, index) => {
            const isExpanded = expandedDate === row.date;
            const detailsId = `${detailIdPrefix}-${index}`;

            return (
              <Fragment key={row.date}>
                <TableRow>
                  <TableRowHeader>
                    {row.products.length > 0 ? (
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 text-left"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        onClick={() => setExpandedDate(isExpanded ? null : row.date)}
                      >
                        <ChevronRightIcon
                          size={16}
                          className={`shrink-0 text-(--fgColor-muted) transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
                        />
                        {formatUtcDateLabel(row.date)}
                      </button>
                    ) : (
                      <span className="flex items-center gap-3 pl-7">{formatUtcDateLabel(row.date)}</span>
                    )}
                  </TableRowHeader>
                  <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                    {formatDecimalQuantity(row.quantity)}
                  </TableCell>
                  {showCosts && <CostCells values={row} />}
                </TableRow>
                {isExpanded && row.products.length > 0 && (
                  <ProductBreakdownDetailRow
                    id={detailsId}
                    columnCount={detailColSpan}
                    ariaLabel={`${formatUtcDateLabel(row.date)} product consumption`}
                    products={row.products}
                    showCosts={showCosts}
                    costLabels={costLabels}
                  />
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
