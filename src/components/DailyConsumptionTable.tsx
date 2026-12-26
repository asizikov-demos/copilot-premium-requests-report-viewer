'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronRightIcon } from '@primer/octicons-react';

import { buildDailyConsumptionRows, type DailyConsumptionRow } from '@/utils/dailyConsumption';
import type { ModelDailyArtifacts } from '@/utils/ingestion/ModelDailyAggregator';
import { formatCurrency, formatDecimalQuantity, formatUtcDateLabel } from '@/utils/formatters';
import type { DailyModelUsageDatum } from '@/utils/ingestion/analytics';

import { Table, TableBody, TableCell, TableDetailRow, TableHead, TableHeader, TableRow, TableRowHeader } from './primitives/Table';

interface DailyConsumptionTableProps {
  data: DailyModelUsageDatum[];
  models: string[];
  commercialByDay: ModelDailyArtifacts['commercialByDay'];
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <ChevronRightIcon
      size={16}
      className={`shrink-0 text-(--fgColor-muted) transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
    />
  );
}

function UsageCells({ row, emphasized = false }: { row: Omit<DailyConsumptionRow, 'date' | 'models'>; emphasized?: boolean }) {
  return (
    <>
      <TableCell kind="number" className={emphasized ? 'font-semibold text-(--fgColor-default)' : undefined}>
        {formatDecimalQuantity(row.includedCredits)}
      </TableCell>
      <TableCell kind="number">
        {formatDecimalQuantity(row.additionalCredits)}
      </TableCell>
      <TableCell kind="number">
        {formatCurrency(row.grossAmount)}
      </TableCell>
      <TableCell kind="number" className={row.additionalUsage > 0 ? 'font-medium text-(--fgColor-danger)' : emphasized ? 'font-semibold text-(--fgColor-default)' : undefined}>
        {formatCurrency(row.additionalUsage)}
      </TableCell>
    </>
  );
}

export function DailyConsumptionTable({
  data,
  models,
  commercialByDay,
}: DailyConsumptionTableProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const id = useId();
  const rows = useMemo(
    () => buildDailyConsumptionRows(data, models, commercialByDay),
    [data, models, commercialByDay]
  );
  const columnCount = 5;

  return (
    <div className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
      <div className="border-b border-(--borderColor-default) px-5 py-4">
        <h3 className="text-sm font-medium text-(--fgColor-default)">Daily Consumption</h3>
        <p className="mt-0.5 text-xs text-(--fgColor-muted)">
          Expand a day to view consumption by model.
        </p>
      </div>
      <Table aria-label="Daily consumption">
        <TableHead>
          <TableRow>
            <TableHeader>Date</TableHeader>
            <TableHeader kind="number">Included credits</TableHeader>
            <TableHeader kind="number">Additional credits</TableHeader>
            <TableHeader kind="number">Gross amount</TableHeader>
            <TableHeader kind="number">Additional usage</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => {
            const isExpanded = expandedDate === row.date;
            const detailsId = `${id}-${row.date}`;
            const dateLabel = formatUtcDateLabel(row.date);

            return (
              <React.Fragment key={row.date}>
                <TableRow
                  className="cursor-pointer"
                  onClick={() => setExpandedDate(isExpanded ? null : row.date)}
                >
                  <TableRowHeader>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 text-left"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                    >
                      <ChevronIcon expanded={isExpanded} />
                      {dateLabel}
                    </button>
                  </TableRowHeader>
                  <UsageCells row={row} emphasized />
                </TableRow>
                {isExpanded && (
                  <TableDetailRow columnCount={columnCount} id={detailsId}>
                    <Table density="compact" aria-label={`${dateLabel} model consumption`}>
                      <TableHead>
                        <TableRow>
                          <TableHeader><span className="ml-7">Model</span></TableHeader>
                          <TableHeader kind="number">Included credits</TableHeader>
                          <TableHeader kind="number">Additional credits</TableHeader>
                          <TableHeader kind="number">Gross amount</TableHeader>
                          <TableHeader kind="number">Additional usage</TableHeader>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {row.models.map((model) => (
                          <TableRow key={model.model}>
                            <TableRowHeader><span className="ml-7">{model.model}</span></TableRowHeader>
                            <UsageCells row={model} />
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
  );
}
