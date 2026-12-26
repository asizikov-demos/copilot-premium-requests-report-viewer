import { useId } from 'react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';

interface UserBillingTablesProps {
  costCenterCosts: DetailArtifacts['costCenterCosts'];
  productCosts: DetailArtifacts['productCosts'];
  userCostLabels: BillingCostLabels;
  showIncludedCredits: boolean;
}

export function UserBillingTables({
  costCenterCosts, productCosts, userCostLabels, showIncludedCredits,
}: UserBillingTablesProps) {
  const costCenterTitleId = useId();
  const productTitleId = useId();

  return (
    <>
      {costCenterCosts.length > 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={costCenterTitleId} className="text-sm font-medium text-(--fgColor-default)">Cost per Cost Center</h3>
          </div>
          <Table aria-labelledby={costCenterTitleId}>
              <TableHead>
                <TableRow>
                  <TableHeader>Cost Center</TableHeader>
                  <TableHeader kind="number">AI Credits</TableHeader>
                  <TableHeader kind="number">{userCostLabels.gross}</TableHeader>
                  {showIncludedCredits && (
                    <TableHeader kind="number">{userCostLabels.discount}</TableHeader>
                  )}
                  <TableHeader kind="number">{userCostLabels.net}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {costCenterCosts.map((costCenter) => (
                  <TableRow key={costCenter.name}>
                    <TableRowHeader className="whitespace-normal">{costCenter.name}</TableRowHeader>
                    <TableCell kind="number">{formatDecimalQuantity(costCenter.quantity)}</TableCell>
                    <TableCell kind="number">{formatCurrency(costCenter.gross)}</TableCell>
                    {showIncludedCredits && (
                      <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(costCenter.discount)}</TableCell>
                    )}
                    <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(costCenter.net)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
          </Table>
        </div>
      )}

      {productCosts.length > 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={productTitleId} className="text-sm font-medium text-(--fgColor-default)">Cost per Product</h3>
          </div>
          <Table aria-labelledby={productTitleId}>
              <TableHead>
                <TableRow>
                  <TableHeader>Product</TableHeader>
                  <TableHeader kind="number">AI Credits</TableHeader>
                  <TableHeader kind="number">{userCostLabels.gross}</TableHeader>
                  {showIncludedCredits && (
                    <TableHeader kind="number">{userCostLabels.discount}</TableHeader>
                  )}
                  <TableHeader kind="number">{userCostLabels.net}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {productCosts.map((product) => (
                  <TableRow key={product.label}>
                    <TableRowHeader className="whitespace-normal">{product.label}</TableRowHeader>
                    <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
                    <TableCell kind="number">{formatCurrency(product.gross)}</TableCell>
                    {showIncludedCredits && (
                      <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(product.discount)}</TableCell>
                    )}
                    <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(product.net)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
