'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronRightIcon } from '@primer/octicons-react';
import { Link } from '@primer/react';

import { Table, TableBody, TableCell, TableDetailRow, TableHead, TableHeader, TableRow, TableRowHeader, type TableColumnKind } from '@/components/primitives/Table';
import { buildBillingGroupRows, type BillingGroupTotals, type BillingPageGroup } from '@/utils/ingestion';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';
import {
  ProductCost,
} from '@/utils/productCosts';

export interface BillingGroupRow {
  name: string;
  credits: number;
  gross: number;
  discount: number;
  net: number;
  products: ProductCost[];
}

export function useBillingGroupRows(
  groups: Map<string, BillingPageGroup>,
  billingTotals: Map<string, BillingGroupTotals> | undefined,
): Array<BillingGroupRow & { users: number }> {
  return useMemo(() => buildBillingGroupRows(groups).map(row => {
    const totals = billingTotals?.get(row.name);
    return {
      ...row,
      gross: totals?.gross ?? 0,
      discount: totals?.discount ?? 0,
      net: totals?.net ?? 0,
    };
  }).sort((a, b) => b.net - a.net), [groups, billingTotals]);
}

interface BillingGroupExtraColumn<T extends BillingGroupRow> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  kind?: TableColumnKind;
}

/** Trailing "Details" column that links each group row to its drill-down view. */
export function createDetailsColumn<T extends BillingGroupRow>(
  onSelect: (name: string) => void
): BillingGroupExtraColumn<T> {
  return {
    key: 'details',
    header: 'Details',
    render: (row) => (
      <Link as="button" type="button" className="font-medium" onClick={() => onSelect(row.name)}>
        View details
      </Link>
    ),
  };
}

interface BillingGroupTableProps<T extends BillingGroupRow> {
  title: string;
  singularLabel: string;
  nameColumnLabel: string;
  rows: T[];
  hasCosts: boolean;
  detailIdPrefix: string;
  grossColumnLabel?: string;
  discountColumnLabel?: string;
  netColumnLabel?: string;
  extraColumns?: Array<BillingGroupExtraColumn<T>>;
  endColumns?: Array<BillingGroupExtraColumn<T>>;
}

export function BillingGroupTable<T extends BillingGroupRow>({
  title,
  singularLabel,
  nameColumnLabel,
  rows,
  hasCosts,
  detailIdPrefix,
  grossColumnLabel = 'Gross',
  discountColumnLabel = 'Discount',
  netColumnLabel = 'Net',
  extraColumns = [],
  endColumns = [],
}: BillingGroupTableProps<T>) {
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const titleId = useId();
  const detailColSpan = 2 + extraColumns.length + endColumns.length + (hasCosts ? 3 : 0);

  return (
    <div className="space-y-6">
      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden opacity-0 animate-fade-in-up" style={{ animationDelay: '50ms' }}>
        <div className="px-6 py-4 border-b border-(--borderColor-default)">
          <h3 id={titleId} className="text-lg font-semibold text-(--fgColor-default)">{title}</h3>
          <p className="text-xs text-(--fgColor-muted) mt-1">{rows.length} {singularLabel}{rows.length !== 1 ? 's' : ''}</p>
        </div>
          <Table aria-labelledby={titleId}>
            <TableHead>
              <TableRow>
                <TableHeader>{nameColumnLabel}</TableHeader>
                {extraColumns.map((column) => (
                  <TableHeader key={column.key} kind={column.kind}>
                    {column.header}
                  </TableHeader>
                ))}
                <TableHeader kind="number">AI Credits</TableHeader>
                {hasCosts && (
                  <>
                    <TableHeader kind="number">{grossColumnLabel}</TableHeader>
                    <TableHeader kind="number">{discountColumnLabel}</TableHeader>
                    <TableHeader kind="number">{netColumnLabel}</TableHeader>
                  </>
                )}
                {endColumns.map((column) => (
                  <TableHeader key={column.key} kind={column.kind}>
                    {column.header}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, index) => {
                const detailsId = `${detailIdPrefix}-${index}`;
                const isExpanded = expandedGroup === row.name;

                return (
                  <React.Fragment key={row.name}>
                    <TableRow>
                      <TableRowHeader>
                        {row.products.length > 0 ? (
                          <button
                            type="button"
                            className="flex items-center gap-2 text-left w-full"
                            aria-expanded={isExpanded}
                            aria-controls={detailsId}
                            onClick={() => setExpandedGroup(isExpanded ? null : row.name)}
                          >
                            <ChevronRightIcon
                              size={16}
                              className={`shrink-0 text-(--fgColor-muted) transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
                            />
                            {row.name}
                          </button>
                        ) : (
                          <span>{row.name}</span>
                        )}
                      </TableRowHeader>
                      {extraColumns.map((column) => (
                        <TableCell key={column.key} kind={column.kind}>
                          {column.render(row)}
                        </TableCell>
                      ))}
                      <TableCell kind="number">
                        {formatDecimalQuantity(row.credits)}
                      </TableCell>
                      {hasCosts && (
                        <>
                          <TableCell kind="number">
                            {formatCurrency(row.gross)}
                          </TableCell>
                          <TableCell kind="number" className="text-(--fgColor-success)">
                            -{formatCurrency(row.discount)}
                          </TableCell>
                          <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                            {formatCurrency(row.net)}
                          </TableCell>
                        </>
                      )}
                      {endColumns.map((column) => (
                        <TableCell key={column.key} kind={column.kind}>
                          {column.render(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                    {isExpanded && row.products.length > 0 && (
                      <TableDetailRow id={detailsId} columnCount={detailColSpan}>
                        <Table density="compact" aria-label={`${row.name} product consumption`}>
                          <TableHead>
                            <TableRow>
                              <TableHeader><span className="ml-7">Product</span></TableHeader>
                              <TableHeader kind="number">AI Credits</TableHeader>
                              {hasCosts && (
                                <>
                                  <TableHeader kind="number">{grossColumnLabel}</TableHeader>
                                  <TableHeader kind="number">{discountColumnLabel}</TableHeader>
                                  <TableHeader kind="number">{netColumnLabel}</TableHeader>
                                </>
                              )}
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {row.products.map((product) => (
                              <TableRow key={product.label}>
                                <TableRowHeader><span className="ml-7">{product.label}</span></TableRowHeader>
                                <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
                                {hasCosts && (
                                  <>
                                    <TableCell kind="number">{formatCurrency(product.gross)}</TableCell>
                                    <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(product.discount)}</TableCell>
                                    <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(product.net)}</TableCell>
                                  </>
                                )}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableDetailRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
      </div>
    </div>
  );
}
