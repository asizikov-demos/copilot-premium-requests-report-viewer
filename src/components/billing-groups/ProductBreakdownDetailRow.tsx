import { CostCells, CostColumnHeaders } from '@/components/primitives/CostColumns';
import { Table, TableBody, TableCell, TableDetailRow, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatDecimalQuantity } from '@/utils/formatters';
import type { ProductCost } from '@/utils/productCosts';

interface ProductBreakdownDetailRowProps {
  ariaLabel: string;
  columnCount: number;
  id: string;
  products: ProductCost[];
  showCosts: boolean;
  costLabels: BillingCostLabels;
}

export function ProductBreakdownDetailRow({
  ariaLabel,
  columnCount,
  id,
  products,
  showCosts,
  costLabels,
}: ProductBreakdownDetailRowProps) {
  return (
    <TableDetailRow id={id} columnCount={columnCount}>
      <Table density="compact" aria-label={ariaLabel}>
        <TableHead>
          <TableRow>
            <TableHeader><span className="ml-7">Product</span></TableHeader>
            <TableHeader kind="number">AI Credits</TableHeader>
            {showCosts && <CostColumnHeaders labels={costLabels} />}
          </TableRow>
        </TableHead>
        <TableBody>
          {products.map((product) => (
            <TableRow key={product.label}>
              <TableRowHeader><span className="ml-7">{product.label}</span></TableRowHeader>
              <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
              {showCosts && <CostCells values={product} />}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableDetailRow>
  );
}
