import { fireEvent, render, screen, within } from '@testing-library/react';

import { BillingGroupRow, BillingGroupTable } from '@/components/BillingGroupTable';
import { getBillingCostLabels } from '@/utils/billingLabels';

interface OrganizationBillingGroupRow extends BillingGroupRow {
  users: number;
}

const billingRow: OrganizationBillingGroupRow = {
  name: 'test-org-one',
  users: 2,
  credits: 5,
  gross: 1.2,
  discount: 0.2,
  net: 1,
  products: [
    {
      category: 'Copilot',
      label: 'Copilot',
      credits: 5,
      gross: 1.2,
      discount: 0.2,
      net: 1,
      aicQuantity: 50,
    },
  ],
};

describe('BillingGroupTable', () => {
  it('renders extra columns and shared expandable product billing details', () => {
    render(
      <BillingGroupTable<OrganizationBillingGroupRow>
        title="Organizations"
        singularLabel="organization"
        nameColumnLabel="Organization"
        rows={[billingRow]}
        hasCosts={true}
        detailIdPrefix="organization-details"
        costLabels={getBillingCostLabels()}
        extraColumns={[{ key: 'users', header: 'Users', kind: 'number', render: (row) => row.users.toLocaleString() }]}
        endColumns={[{ key: 'details', header: 'Details', render: () => <button type="button">View details</button> }]}
      />
    );

    const table = within(screen.getByRole('table', { name: 'Organizations' }));
    expect(table.getByRole('columnheader', { name: 'Organization' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Users' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Details' })).toBeInTheDocument();
    expect(table.getByRole('button', { name: 'View details' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Gross Amount' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Included Credits' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Additional usage' })).toBeInTheDocument();

    const group = within(table.getByRole('rowheader', { name: 'test-org-one' })).getByRole('button');
    expect(group).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');

    const details = table.getByRole('table', { name: 'test-org-one product consumption' });
    expect(group).toHaveAttribute('aria-controls', 'organization-details-0');
    expect(document.getElementById('organization-details-0')).toContainElement(details);
    const detailsTable = within(details);
    expect(detailsTable.getByRole('columnheader', { name: 'Product' })).toBeInTheDocument();
    expect(detailsTable.getByRole('rowheader', { name: 'Copilot' })).toBeInTheDocument();
    expect(detailsTable.getByRole('cell', { name: '$1.20' })).toBeInTheDocument();
    expect(detailsTable.getByRole('cell', { name: '-$0.20' })).toBeInTheDocument();

    fireEvent.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'false');
    expect(table.queryByRole('table', { name: 'test-org-one product consumption' })).not.toBeInTheDocument();
  });

  it('omits org-only and commercial cost columns when they are not requested', () => {
    render(
      <BillingGroupTable
        title="Cost Centers"
        singularLabel="cost center"
        nameColumnLabel="Cost Center"
        rows={[billingRow]}
        hasCosts={false}
        detailIdPrefix="cost-center-details"
        costLabels={getBillingCostLabels()}
      />
    );

    expect(screen.getByRole('columnheader', { name: 'Cost Center' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Users' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Discount' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Net' })).not.toBeInTheDocument();

    const group = within(screen.getByRole('rowheader', { name: 'test-org-one' })).getByRole('button');
    fireEvent.click(group);
    const details = within(screen.getByRole('table', { name: 'test-org-one product consumption' }));
    expect(details.getAllByRole('columnheader')).toHaveLength(2);
    expect(details.queryByRole('columnheader', { name: 'Gross Amount' })).not.toBeInTheDocument();
  });

  it('renders usage-based cost labels when supplied', () => {
    render(
      <BillingGroupTable
        title="Cost Centers"
        singularLabel="cost center"
        nameColumnLabel="Cost Center"
        rows={[billingRow]}
        hasCosts={true}
        detailIdPrefix="cost-center-details"
        costLabels={{
          gross: 'Custom gross',
          discount: 'Custom discount',
          discountSummary: 'Custom discount summary',
          net: 'Custom net',
          netSummary: 'Custom net summary',
        }}
      />
    );

    expect(screen.getByRole('columnheader', { name: 'Custom gross' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Custom discount' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Custom net' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Discount' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Net' })).not.toBeInTheDocument();
  });
});
