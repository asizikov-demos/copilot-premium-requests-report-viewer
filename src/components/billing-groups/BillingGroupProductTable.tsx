import { useId } from 'react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';

interface BillingGroupProductTableProps {
  groupLabel: string;
  productCosts: DetailArtifacts['productCosts'];
  showCosts: boolean;
  costLabels: BillingCostLabels;
}

export function BillingGroupProductTable({ groupLabel, productCosts, showCosts, costLabels }: BillingGroupProductTableProps) {
  const productTitleId = useId();

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <h3 id={productTitleId} className="text-sm font-medium text-(--fgColor-default)">Spend per Product</h3>
        <p className="text-xs text-(--fgColor-muted) mt-0.5">
          AI credit consumption attributed to this {groupLabel}.
        </p>
      </div>
      {productCosts.length > 0 ? (
        <Table aria-labelledby={productTitleId}>
          <TableHead>
            <TableRow>
              <TableHeader>Product</TableHeader>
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
            {productCosts.map((product) => (
              <TableRow key={product.label}>
                <TableRowHeader>{product.label}</TableRowHeader>
                <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
                {showCosts && (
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
      ) : (
        <div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">
          No data available
        </div>
      )}
    </div>
  );
}
