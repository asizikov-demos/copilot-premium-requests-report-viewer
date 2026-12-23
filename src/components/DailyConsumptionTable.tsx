'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronRightIcon } from '@primer/octicons-react';

import { buildDailyConsumptionRows, type DailyConsumptionRow } from '@/utils/dailyConsumption';
import type { ModelDailyArtifacts } from '@/utils/ingestion/ModelDailyAggregator';
import { formatCurrency, formatDecimalQuantity, formatUtcDateLabel } from '@/utils/formatters';
import type { DailyModelUsageDatum } from '@/utils/ingestion/analytics';
import { isImageGenerationUsage } from '@/utils/productClassification';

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

function UsageCells({ row, showTotal, emphasized = false }: {
  row: Omit<DailyConsumptionRow, 'date' | 'models'>; showTotal: boolean; emphasized?: boolean;
}) {
  return (
    <>
      {showTotal && (
        <TableCell kind="number" className="text-(--fgColor-default)">
          {formatDecimalQuantity(row.consumption)}
        </TableCell>
      )}
      <TableCell kind="number" className={emphasized ? 'font-semibold text-(--fgColor-default)' : undefined}>
        {row.includedCredits === undefined ? '—' : formatDecimalQuantity(row.includedCredits)}
      </TableCell>
      <TableCell kind="number">
        {row.additionalCredits === undefined ? '—' : formatDecimalQuantity(row.additionalCredits)}
      </TableCell>
      <TableCell kind="number">
        {row.grossAmount === undefined ? '—' : formatCurrency(row.grossAmount)}
      </TableCell>
      <TableCell kind="number" className={(row.additionalUsage ?? 0) > 0 ? 'font-medium text-(--fgColor-danger)' : emphasized ? 'font-semibold text-(--fgColor-default)' : undefined}>
        {row.additionalUsage === undefined ? '—' : formatCurrency(row.additionalUsage)}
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
  const showTotal = models.some(model => isImageGenerationUsage(model));
  const totalHeader = showTotal && <TableHeader kind="number">Total AI Credits</TableHeader>;
  const columnCount = showTotal ? 6 : 5;

  return (
    <div className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
      <div className="border-b border-(--borderColor-default) px-5 py-4">
        <h3 className="text-sm font-medium text-(--fgColor-default)">Daily Consumption</h3>
        <p className="mt-0.5 text-xs text-(--fgColor-muted)">
          Expand a day to view consumption by model.
          {showTotal && ' For image generation, the report gives total credits, not an included/additional credit split.'}
        </p>
      </div>
      <Table aria-label="Daily consumption">
        <TableHead>
          <TableRow>
            <TableHeader>Date</TableHeader>
            {totalHeader}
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
                <TableRow>
                  <TableRowHeader>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 text-left"
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      onClick={() => setExpandedDate(isExpanded ? null : row.date)}
                    >
                      <ChevronIcon expanded={isExpanded} />
                      {dateLabel}
                    </button>
                  </TableRowHeader>
                  <UsageCells row={row} showTotal={showTotal} emphasized />
                </TableRow>
                {isExpanded && (
                  <TableDetailRow columnCount={columnCount} id={detailsId}>
                    <Table density="compact" aria-label={`${dateLabel} model consumption`}>
                      <TableHead>
                        <TableRow>
                          <TableHeader><span className="ml-7">Model</span></TableHeader>
                          {totalHeader}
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
                            <UsageCells row={model} showTotal={showTotal} />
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
