import { fireEvent, render, screen, within } from '@testing-library/react';

import { CostCells, CostColumnHeaders, CostSummary } from '@/components/primitives/CostColumns';
import { Table, TableBody, TableHead, TableRow } from '@/components/primitives/Table';
import type { BillingCostLabels } from '@/utils/billingLabels';

const labels: BillingCostLabels = {
  gross: 'Reported gross',
  discount: 'Discount amount',
  discountSummary: 'Included amount',
  net: 'Net amount',
  netSummary: 'Additional amount',
};

describe('CostColumns', () => {
  it('renders summary labels and optional discount cells', () => {
    render(
      <Table aria-label="Summary costs">
        <TableHead>
          <TableRow>
            <CostColumnHeaders labels={labels} summaryLabels showDiscount={false} />
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <CostCells
              values={{ gross: 1.2, discount: 0.2, net: 1 }}
              showDiscount={false}
            />
          </TableRow>
        </TableBody>
      </Table>
    );

    const table = within(screen.getByRole('table', { name: 'Summary costs' }));
    expect(table.getByRole('columnheader', { name: 'Reported gross' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Additional amount' })).toBeInTheDocument();
    expect(table.queryByRole('columnheader', { name: 'Included amount' })).not.toBeInTheDocument();
    expect(table.queryByRole('cell', { name: '-$0.20' })).not.toBeInTheDocument();
  });

  it('preserves sortable headers and their callbacks', () => {
    const onSort = jest.fn();
    render(
      <Table aria-label="Sortable costs">
        <TableHead>
          <TableRow>
            <CostColumnHeaders
              labels={labels}
              sorts={{
                gross: { direction: 'desc', onSort },
                discount: { direction: null, onSort },
                net: { direction: 'asc', onSort },
              }}
            />
          </TableRow>
        </TableHead>
      </Table>
    );

    const gross = screen.getByRole('columnheader', { name: /Reported gross/ });
    expect(gross).toHaveAttribute('aria-sort', 'descending');
    fireEvent.click(within(gross).getByRole('button'));
    expect(onSort).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('columnheader', { name: /Discount amount/ })).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByRole('columnheader', { name: /Net amount/ })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('renders all default values and the semantic cost styles', () => {
    render(
      <Table aria-label="All costs">
        <TableBody>
          <TableRow>
            <CostCells values={{ gross: 1.2, discount: 0.2, net: 1 }} />
          </TableRow>
        </TableBody>
      </Table>
    );

    expect(screen.getByRole('cell', { name: '$1.20' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '-$0.20' })).toHaveClass('text-(--fgColor-success)');
    expect(screen.getByRole('cell', { name: '$1.00' })).toHaveClass('font-semibold', 'text-(--fgColor-default)');
  });

  it('supports net-only columns', () => {
    render(
      <Table aria-label="Net costs">
        <TableHead>
          <TableRow>
            <CostColumnHeaders labels={labels} showGross={false} showDiscount={false} />
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <CostCells values={{ gross: 0, discount: 0, net: 1 }} showGross={false} showDiscount={false} />
          </TableRow>
        </TableBody>
      </Table>
    );

    expect(screen.getAllByRole('columnheader')).toHaveLength(1);
    expect(screen.getAllByRole('cell')).toHaveLength(1);
    expect(screen.getByRole('cell', { name: '$1.00' })).toBeInTheDocument();
  });

  it('announces the exact formatted cost summary for compact non-table views', () => {
    render(
      <CostSummary
        labels={labels}
        values={{ gross: 1.2, discount: 0.2, net: 1 }}
      />
    );

    expect(screen.getByText('Reported gross: $1.20; Discount amount: -$0.20; Net amount: $1.00')).toHaveClass('sr-only');
    const visual = screen.getByText('$1.20').parentElement;
    expect(visual).toHaveAttribute('aria-hidden', 'true');
    expect(within(visual as HTMLElement).getByText('-$0.20')).toBeInTheDocument();
  });
});
