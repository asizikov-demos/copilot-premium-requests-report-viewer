import { fireEvent, render, screen, within } from '@testing-library/react';

import { BillingGroupDetailsView } from '../helpers/detailFixtures';
import type { NormalizedRow } from '@/utils/ingestion';
import { getBillingCostLabels } from '@/utils/billingLabels';
import type { DailyConsumptionDatum } from '@/utils/dailyConsumption';

jest.mock('@/components/charts/DailyConsumptionChart', () => ({
  DailyConsumptionChart: ({ data }: { data: DailyConsumptionDatum[] }) => (
    <div data-testid="daily-usd-consumption-chart">{JSON.stringify(data)}</div>
  ),
}));

jest.mock('@/components/charts/ModelDailyStackedChart', () => ({
  ModelDailyStackedChart: ({ data, models }: { data: Record<string, unknown>[]; models: string[] }) => (
    <div data-testid="daily-product-chart">{JSON.stringify({ models, data })}</div>
  ),
}));

function makeRow(overrides: Partial<NormalizedRow> & { day: string }): NormalizedRow {
  return {
    date: overrides.day,
    user: 'test-user-one',
    model: 'Test Model',
    quantity: 1,
    quotaRaw: '300',
    quotaValue: 300,
    organization: 'test-org-one',
    grossAmount: 0,
    discountAmount: 0,
    netAmount: 0,
    ...overrides,
  };
}

const rows: NormalizedRow[] = [
  makeRow({
    day: '2026-03-01',
    user: 'test-user-one',
    model: 'Test Model',
    quantity: 4,
    grossAmount: 0.16,
    discountAmount: 0.04,
    netAmount: 0.12,
  }),
  makeRow({
    day: '2026-03-03',
    user: 'test-user-two',
    model: 'Coding Agent model',
    quantity: 2,
    grossAmount: 0.08,
    discountAmount: 0,
    netAmount: 0.08,
  }),
];

function renderView(onBack = jest.fn()) {
  render(
    <BillingGroupDetailsView
      groupName="test-org-one"
      groupLabel="organization"
      groupsLabel="organizations"
      detailIdPrefix="organization-daily-details"
      rows={rows}
      costLabels={getBillingCostLabels()}
      onBack={onBack}
    />
  );

  return onBack;
}

describe('BillingGroupDetailsView', () => {
  it.each([
    { groupName: 'test-org-one', groupLabel: 'organization', groupsLabel: 'organizations' },
    { groupName: 'test-cost-center-one', groupLabel: 'cost center', groupsLabel: 'cost centers' },
  ])('places full-period USD consumption above product spend for a $groupLabel', ({ groupName, groupLabel, groupsLabel }) => {
    const periodRows = [
      ...rows,
      makeRow({ day: '2026-03-15', organization: 'test-org-two', costCenter: 'test-cost-center-two', netAmount: 100 }),
    ];
    const props = {
      groupName,
      groupLabel,
      groupsLabel,
      detailIdPrefix: 'test-group-daily-details',
      rows,
      periodRows,
      costLabels: getBillingCostLabels(),
      onBack: jest.fn(),
    };
    const { rerender } = render(<BillingGroupDetailsView {...props} />);
    const consumption = screen.getByRole('region', { name: 'Daily Consumption (USD)' });
    const productTable = screen.getByRole('table', { name: 'Spend per Product' });
    expect(consumption.compareDocumentPosition(productTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(consumption).getByText('Included and additional usage by day in USD')).toBeInTheDocument();
    expect(JSON.parse(within(consumption).getByTestId('daily-usd-consumption-chart').textContent ?? '')).toEqual([
      ...Array.from({ length: 31 }, (_, index) => ({
        date: `2026-03-${String(index + 1).padStart(2, '0')}`,
        included: index === 0 ? 0.04 : 0,
        additional: index === 0 ? 0.12 : index === 2 ? 0.08 : 0,
      })),
    ]);

    rerender(<BillingGroupDetailsView {...props} periodRows={rows} />);
    const chartData = JSON.parse(screen.getByTestId('daily-usd-consumption-chart').textContent ?? '');
    expect(chartData).toHaveLength(31);
    expect(chartData[30]).toEqual({ date: '2026-03-31', included: 0, additional: 0 });
  });

  it.each([
    { rows: [] },
    { rows: [makeRow({ day: '2026-03-15', grossAmount: undefined, discountAmount: undefined, netAmount: undefined, inputTokens: 100 })] },
    { rows: [makeRow({ day: '2026-03-15', grossAmount: 1, discountAmount: undefined, netAmount: undefined })] },
  ])('omits the USD chart without reported daily monetary amounts (%#)', ({ rows }) => {
    render(
      <BillingGroupDetailsView
        groupName="test-org-one"
        groupLabel="organization"
        groupsLabel="organizations"
        detailIdPrefix="organization-daily-details"
        rows={rows}
        costLabels={getBillingCostLabels()}
        onBack={jest.fn()}
      />
    );
    expect(screen.queryByRole('region', { name: 'Daily Consumption (USD)' })).not.toBeInTheDocument();
  });

  it('renders the group header with aggregated totals', () => {
    renderView();

    expect(screen.getByRole('button', { name: /test-org-one/ })).toBeInTheDocument();
    expect(screen.getByText('2 users')).toBeInTheDocument();
    const summary = within(screen.getByRole('table', { name: 'test-org-one summary' }));
    expect(summary.getByRole('cell', { name: '6.00' })).toBeInTheDocument();
  });

  it('breaks spend down per product', () => {
    renderView();

    const productTable = within(screen.getByRole('table', { name: 'Spend per Product' }));
    expect(productTable.getByRole('rowheader', { name: 'Copilot' })).toBeInTheDocument();
    expect(productTable.getByRole('rowheader', { name: 'Cloud Agent' })).toBeInTheDocument();
    expect(productTable.getByRole('cell', { name: '$0.12' })).toBeInTheDocument();
    expect(productTable.getAllByRole('cell', { name: '$0.08' }).length).toBeGreaterThan(0);
  });

  it('lists daily consumption including days without usage and expands product details', () => {
    renderView();

    const dailyTable = within(screen.getByRole('table', { name: 'Daily Consumption Breakdown' }));
    // Mar 1 through Mar 3 inclusive, with Mar 2 filled as a zero-usage day.
    expect(dailyTable.getAllByRole('row')).toHaveLength(4);

    const date = within(dailyTable.getByRole('rowheader', { name: 'Mar 1, 2026' })).getByRole('button');
    expect(date).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(date);
    expect(date).toHaveAttribute('aria-expanded', 'true');

    const products = within(dailyTable.getByRole('table', { name: 'Mar 1, 2026 product consumption' }));
    expect(products.getByRole('rowheader', { name: 'Copilot' })).toBeInTheDocument();
    expect(products.getByRole('cell', { name: '4.00' })).toBeInTheDocument();
  });

  it('charts every product with daily activity, even when its month nets to zero', () => {
    render(
      <BillingGroupDetailsView
        groupName="test-org-one"
        groupLabel="organization"
        groupsLabel="organizations"
        detailIdPrefix="organization-daily-details"
        rows={[
          makeRow({ day: '2026-03-01', quantity: 2 }),
          makeRow({ day: '2026-03-02', quantity: -2 }),
          makeRow({ day: '2026-03-01', model: 'GPT Image 2.5 Flare', quantity: 5 }),
          makeRow({ day: '2026-03-02', model: 'GPT Image 2.5 Flare', quantity: -5 }),
        ]}
        costLabels={getBillingCostLabels()}
        onBack={jest.fn()}
      />
    );
    const chart = JSON.parse(screen.getByTestId('daily-product-chart').textContent ?? '');
    expect(chart.models).toEqual(['Copilot', 'Image Generation']);
    expect(chart.data.slice(0, 2)).toEqual([
      { date: '2026-03-01', totalCredits: 7, Copilot: 2, 'Image Generation': 5 },
      { date: '2026-03-02', totalCredits: -7, Copilot: -2, 'Image Generation': -5 },
    ]);
  });

  it('navigates back to the organizations list', () => {
    const onBack = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'organizations' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('labels the breadcrumb and detail ids for cost centers', () => {
    const onBack = jest.fn();

    render(
      <BillingGroupDetailsView
        groupName="test-cost-center-one"
        groupLabel="cost center"
        groupsLabel="cost centers"
        detailIdPrefix="cost-center-daily-details"
        rows={rows.map((row) => ({ ...row, costCenter: 'test-cost-center-one' }))}
        costLabels={getBillingCostLabels()}
        onBack={onBack}
      />
    );

    expect(screen.getByRole('button', { name: /test-cost-center-one/ })).toBeInTheDocument();
    expect(screen.getByText(/attributed to this cost center/)).toBeInTheDocument();

    const dailyTable = within(screen.getByRole('table', { name: 'Daily Consumption Breakdown' }));
    const date = dailyTable.getByRole('button', { name: /Mar 1, 2026/ });
    fireEvent.click(date);
    expect(date).toHaveAttribute('aria-controls', 'cost-center-daily-details-0');
    const products = dailyTable.getByRole('table', { name: 'Mar 1, 2026 product consumption' });
    expect(document.getElementById('cost-center-daily-details-0')).toContainElement(products);

    fireEvent.click(screen.getByRole('button', { name: 'cost centers' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  describe('users table', () => {
    function renderWithUsers() {
      render(
        <BillingGroupDetailsView
          groupName="test-cost-center-one"
          groupLabel="cost center"
          groupsLabel="cost centers"
          detailIdPrefix="cost-center-daily-details"
          rows={rows}
          costLabels={getBillingCostLabels()}
          onBack={jest.fn()}
        />
      );
    }

    it('aggregates spend per user sorted by net descending', () => {
      renderWithUsers();

      const usersTable = within(screen.getByRole('table', { name: 'Users' }));
      const bodyRows = usersTable.getAllByRole('row').slice(1);

      expect(bodyRows).toHaveLength(2);
      expect(within(bodyRows[0]).getByRole('rowheader', { name: 'test-user-one' })).toBeInTheDocument();
      expect(within(bodyRows[0]).getByRole('cell', { name: '4.00' })).toBeInTheDocument();
      expect(within(bodyRows[0]).getByRole('cell', { name: '$0.12' })).toBeInTheDocument();
      expect(within(bodyRows[1]).getByRole('rowheader', { name: 'test-user-two' })).toBeInTheDocument();
    });

    it('excludes non-attributable usage rows', () => {
      render(
        <BillingGroupDetailsView
          groupName="test-cost-center-one"
          groupLabel="cost center"
          groupsLabel="cost centers"
          detailIdPrefix="cost-center-daily-details"
          rows={[
            ...rows,
            makeRow({
              day: '2026-03-02',
              user: 'test-user-three',
              isUnattributedUsage: true,
              usageBucket: 'unattributed_ai_credit',
            }),
          ]}
          costLabels={getBillingCostLabels()}
          onBack={jest.fn()}
        />
      );

      const usersTable = within(screen.getByRole('table', { name: 'Users' }));
      expect(usersTable.queryByText('test-user-three')).not.toBeInTheDocument();
    });

    it('filters users by the search query', () => {
      renderWithUsers();

      fireEvent.change(screen.getByRole('textbox', { name: 'Search users' }), {
        target: { value: 'user-two' },
      });

      const usersTable = within(screen.getByRole('table', { name: 'Users' }));
      expect(usersTable.getByText('test-user-two')).toBeInTheDocument();
      expect(usersTable.queryByText('test-user-one')).not.toBeInTheDocument();
      expect(screen.getByText(/Showing 1 of 2 users/)).toBeInTheDocument();
    });

    it('paginates users in 50-row pages', () => {
      const paginatedRows = Array.from({ length: 51 }, (_, index) => (
        makeRow({
          day: '2026-03-01',
          user: `test-user-${index.toString().padStart(3, '0')}`,
          quantity: 1,
        })
      ));

      render(
        <BillingGroupDetailsView
          groupName="test-cost-center-one"
          groupLabel="cost center"
          groupsLabel="cost centers"
          detailIdPrefix="cost-center-daily-details"
          rows={paginatedRows}
          costLabels={getBillingCostLabels()}
          onBack={jest.fn()}
        />
      );

      const usersTable = within(screen.getByRole('table', { name: 'Users' }));
      expect(usersTable.getAllByRole('row')).toHaveLength(51);
      expect(usersTable.getByText('test-user-000')).toBeInTheDocument();
      expect(usersTable.queryByText('test-user-050')).not.toBeInTheDocument();
      expect(screen.getByText('1–50 of 51')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));

      expect(usersTable.getAllByRole('row')).toHaveLength(2);
      expect(usersTable.getByText('test-user-050')).toBeInTheDocument();
      expect(screen.getByText('51–51 of 51')).toBeInTheDocument();

      fireEvent.change(screen.getByRole('textbox', { name: 'Search users' }), {
        target: { value: 'test-user-001' },
      });

      expect(usersTable.getAllByRole('row')).toHaveLength(2);
      expect(usersTable.getByText('test-user-001')).toBeInTheDocument();
      expect(usersTable.queryByText('test-user-050')).not.toBeInTheDocument();
    });

    it('shows an empty state when no user matches the search query', () => {
      renderWithUsers();

      fireEvent.change(screen.getByRole('textbox', { name: 'Search users' }), {
        target: { value: 'no-such-user' },
      });

      expect(screen.queryByRole('table', { name: 'Users' })).not.toBeInTheDocument();
      expect(screen.getByText('No users match "no-such-user"')).toBeInTheDocument();
    });
  });
});
