import type { ColumnSort } from '@/hooks/useSortableTable';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatCurrency } from '@/utils/formatters';

import { TableCell, TableHeader } from './Table';

type CostColumn = 'gross' | 'discount' | 'net';
const DISCOUNT_CLASS = 'text-(--fgColor-success)';
const NET_CLASS = 'font-semibold text-(--fgColor-default)';

interface CostColumnVisibility {
  showGross?: boolean;
  showDiscount?: boolean;
  showNet?: boolean;
}

interface CostColumnHeadersProps extends CostColumnVisibility {
  labels: BillingCostLabels;
  summaryLabels?: boolean;
  sorts?: Partial<Record<CostColumn, ColumnSort>>;
  classNames?: Partial<Record<CostColumn, string>>;
}

export function CostColumnHeaders({
  labels,
  summaryLabels = false,
  showGross = true,
  showDiscount = true,
  showNet = true,
  sorts = {},
  classNames = {},
}: CostColumnHeadersProps) {
  return (
    <>
      {showGross && (
        <TableHeader kind="number" sort={sorts.gross} className={classNames.gross}>
          {labels.gross}
        </TableHeader>
      )}
      {showDiscount && (
        <TableHeader kind="number" sort={sorts.discount} className={classNames.discount}>
          {summaryLabels ? labels.discountSummary : labels.discount}
        </TableHeader>
      )}
      {showNet && (
        <TableHeader kind="number" sort={sorts.net} className={classNames.net}>
          {summaryLabels ? labels.netSummary : labels.net}
        </TableHeader>
      )}
    </>
  );
}

interface CostValues {
  gross: number;
  discount: number;
  net: number;
}

interface CostDisplay {
  gross: string;
  discount: string;
  net: string;
}

function formatCostDisplay(values: CostValues): CostDisplay {
  return {
    gross: formatCurrency(values.gross),
    discount: `-${formatCurrency(values.discount)}`,
    net: formatCurrency(values.net),
  };
}

interface CostSummaryProps {
  labels: BillingCostLabels;
  values: CostValues;
  className?: string;
}

export function CostSummary({ labels, values, className = '' }: CostSummaryProps) {
  const display = formatCostDisplay(values);

  return (
    <div className={`${className} text-xs font-mono tabular-nums`}>
      <span className="sr-only">
        {`${labels.gross}: ${display.gross}; ${labels.discount}: ${display.discount}; ${labels.net}: ${display.net}`}
      </span>
      <div aria-hidden="true" className="flex items-center gap-3">
        <span className="text-(--fgColor-muted)">{display.gross}</span>
        <span className={DISCOUNT_CLASS}>{display.discount}</span>
        <span className={NET_CLASS}>{display.net}</span>
      </div>
    </div>
  );
}

interface CostCellsProps extends CostColumnVisibility {
  values: CostValues;
}

export function CostCells({
  values,
  showGross = true,
  showDiscount = true,
  showNet = true,
}: CostCellsProps) {
  const display = formatCostDisplay(values);

  return (
    <>
      {showGross && (
        <TableCell kind="number">
          {display.gross}
        </TableCell>
      )}
      {showDiscount && (
        <TableCell kind="number" className={DISCOUNT_CLASS}>
          {display.discount}
        </TableCell>
      )}
      {showNet && (
        <TableCell kind="number" className={NET_CLASS}>
          {display.net}
        </TableCell>
      )}
    </>
  );
}
