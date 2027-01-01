import { CostCells, CostColumnHeaders } from '@/components/primitives/CostColumns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { formatDecimalQuantity } from '@/utils/formatters';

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
            <CostColumnHeaders labels={costLabels} summaryLabels />
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatDecimalQuantity(totals.quantity)}</TableCell>
            <CostCells values={totals} />
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
