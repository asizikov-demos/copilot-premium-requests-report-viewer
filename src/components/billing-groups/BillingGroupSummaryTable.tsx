import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';

interface BillingGroupSummaryTableProps {
  groupName: string;
  totals: DetailArtifacts['totals'];
  costLabels: BillingCostLabels;
}

export function BillingGroupSummaryTable({ groupName, totals, costLabels }: BillingGroupSummaryTableProps) {
  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <Table aria-label={`${groupName} summary`}>
        <TableHead>
          <TableRow>
            <TableHeader kind="number">AI Credits</TableHeader>
            <TableHeader kind="number">{costLabels.gross}</TableHeader>
            <TableHeader kind="number">{costLabels.discountSummary}</TableHeader>
            <TableHeader kind="number">{costLabels.netSummary}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatDecimalQuantity(totals.quantity)}</TableCell>
            <TableCell kind="number">{formatCurrency(totals.gross)}</TableCell>
            <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(totals.discount)}</TableCell>
            <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(totals.net)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
