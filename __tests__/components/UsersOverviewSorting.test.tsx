import '@testing-library/jest-dom';

import { fireEvent, render, screen, within } from '@testing-library/react';

import { UsersOverview } from '@/components/UsersOverview';
import { UserResults } from '@/components/users/UserResults';
import { AnalysisProvider } from '@/context/AnalysisContext';
import { PRICING } from '@/constants/pricing';
import { ReportHistoryProvider } from '@/navigation/ReportNavigation';
import { createMemoryHost, ReportHistory } from '@/navigation/reportHistory';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { BillingAggregator, type NormalizedRow } from '@/utils/ingestion';
import { aggregateRows, ingestRows } from '../helpers/aggregateRows';
import type { UserSummary } from '@/utils/analytics';
import type { QuotaArtifacts, UsageArtifacts } from '@/utils/ingestion';

import { makeNormalizedRow } from '../helpers/makeNormalizedRow';

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function makeQuota(entries: Array<{ user: string; quota: number | 'unknown' }>): QuotaArtifacts {
  const quotaByUser = new Map<string, number | 'unknown'>();
  for (const entry of entries) quotaByUser.set(entry.user, entry.quota);

  return {
    quotaByUser,
    conflicts: new Map(),
    distinctQuotas: new Set(),
    hasMixedQuotas: false,
    hasMixedLicenses: false
  } as QuotaArtifacts;
}

function makeUsage(users: UserSummary[]): UsageArtifacts {
  const modelTotals: Record<string, number> = {};
  const organizations = new Set<string>();
  const costCenters = new Set<string>();
  for (const u of users) {
    for (const [model, qty] of Object.entries(u.modelBreakdown)) {
      modelTotals[model] = (modelTotals[model] ?? 0) + qty;
    }
    if (u.organization) organizations.add(u.organization);
    if (u.costCenter) costCenters.add(u.costCenter);
    for (const costCenter of u.costCenters ?? []) costCenters.add(costCenter);
  }

  return {
    users: users.map(u => ({
      user: u.user,
      totalCredits: u.totalCredits,
      modelBreakdown: u.modelBreakdown,
      organization: u.organization,
      costCenter: u.costCenter,
      costCenters: u.costCenters,
    })),
    modelTotals,
    userCount: users.length,
    modelCount: Object.keys(modelTotals).length,
    organizations: Array.from(organizations).sort((a, b) => a.localeCompare(b)),
    costCenters: Array.from(costCenters).sort((a, b) => a.localeCompare(b)),
  };
}

describe('UsersOverview - sorting', () => {
  it.each([1234.5, 12345.6])('formats %s credits identically in mobile and desktop results', (credits) => {
    render(
      <UserResults
        paginatedUserData={[{ user: 'test-user-one', totalCredits: 1, modelBreakdown: {} }]}
        userCredits={new Map([['test-user-one', credits]])}
        costLabels={getBillingCostLabels()}
        hasCosts={false}
        hasApps={false}
        isMobile
        filteredCount={1}
        totalCount={1}
        sortedCount={1}
        activePage={1}
        onPageChange={jest.fn()}
        onSelectUser={jest.fn()}
        getColumnSort={() => ({ direction: null, onSort: jest.fn() })}
        getUserPlanDisplayName={() => 'Unknown'}
      />
    );

    const formatted = credits === 1234.5 ? '1,234.50' : '12,345.60';
    const card = screen.getByRole('button', { name: /test-user-one.*Unknown/ });
    const table = within(screen.getByRole('table', { name: 'Users' }));
    expect(within(card).getByText(formatted)).toBeInTheDocument();
    expect(table.getByRole('cell', { name: formatted })).toBeInTheDocument();
  });

  it('announces what each amount means on the mobile user card', () => {
    const user = 'test-user-one';
    const costLabels = getBillingCostLabels();
    render(
      <UserResults
        paginatedUserData={[{ user, totalCredits: 1, modelBreakdown: {} }]}
        userCredits={new Map()}
        userCosts={new Map([[user, { user, quantity: 1, gross: 3, discount: 2, net: 1 }]])}
        costLabels={costLabels}
        hasCosts
        hasApps={false}
        isMobile
        filteredCount={1}
        totalCount={1}
        sortedCount={1}
        activePage={1}
        onPageChange={jest.fn()}
        onSelectUser={jest.fn()}
        getColumnSort={() => ({ direction: null, onSort: jest.fn() })}
        getUserPlanDisplayName={() => 'Unknown'}
      />
    );

    const card = screen.getByRole('button', { name: /test-user-one.*Unknown/ });
    expect(card).toHaveAccessibleName(expect.stringContaining(`${costLabels.gross}: $3.00`));
    expect(card).toHaveAccessibleName(expect.stringContaining(`${costLabels.discount}: -$2.00`));
    expect(card).toHaveAccessibleName(expect.stringContaining(`${costLabels.net}: $1.00`));
  });

  it('shows matching users after filtering from a later page', () => {
    const userData: UserSummary[] = Array.from({ length: 51 }, (_, index) => ({
      user: `test-user-${String(index).padStart(3, '0')}`,
      totalCredits: index + 1,
      modelBreakdown: { 'test-model-one': index + 1 },
    }));

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), [])}
        dailyCumulativeData={[{ date: '2026-03-01T00:00:00Z' }]}
        quotaArtifacts={makeQuota([])}
        usageArtifacts={makeUsage(userData)}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Page 2' })[0]);
    const usersTable = within(screen.getByRole('table', { name: 'Users' }));
    expect(usersTable.getByRole('button', { name: 'test-user-000' })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search users' }), {
      target: { value: 'test-user-050' },
    });

    expect(usersTable.getByRole('button', { name: 'test-user-050' })).toBeInTheDocument();
    expect(usersTable.queryByRole('button', { name: 'test-user-000' })).not.toBeInTheDocument();
  });

  it('shows plan names and plain AI Credits totals without overage indicators', () => {
    const userData: UserSummary[] = [{
      user: 'test-user-one',
      totalCredits: 3000,
      modelBreakdown: { 'test-model-one': 3000 },
    }];
    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
    ]);
    const sourceRows = [
      makeNormalizedRow({ user: 'test-user-one', model: 'test-model-one',
        day: '2026-06-30T00:00:00Z', quantity: 1500 }),
      makeNormalizedRow({ user: 'test-user-one', model: 'test-model-one',
        day: '2026-07-01T00:00:00Z', quantity: 1500 }),
    ];
    const props = {
      userData,
      dailyCumulativeData: [
        { date: '2026-06-30', 'test-user-one': 1500 },
        { date: '2026-07-01', 'test-user-one': 1500 },
      ],
      quotaArtifacts,
      usageArtifacts: makeUsage(userData),
    };

    const { rerender } = render(<UsersOverview {...props} billingArtifacts={aggregateRows(new BillingAggregator(), sourceRows)} />);
    expect(screen.queryByText('1,900 quota')).not.toBeInTheDocument();
    const table = within(screen.getByRole('table', { name: 'Users' }));
    expect(table.getByRole('columnheader', { name: 'Plan' })).toBeInTheDocument();
    expect(table.getByText('Business')).toBeInTheDocument();
    expect(table.getByText('3,000.00')).toHaveClass('text-(--fgColor-default)');
    expect(table.queryByText('(+1100.0)')).not.toBeInTheDocument();

    rerender(<UsersOverview {...props} billingArtifacts={aggregateRows(new BillingAggregator(), [sourceRows[0]])} />);
    expect(screen.queryByText('1,900 quota')).not.toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Users' })).queryByText('(+1100.0)')).not.toBeInTheDocument();
  });

  it('shows a Copilot plan user summary above filters', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'gpt-4': 10 } },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'gpt-4': 20 } },
      { user: 'test-user-three', totalCredits: 30, modelBreakdown: { 'gpt-4': 30 } },
      { user: 'test-user-four', totalCredits: 5, modelBreakdown: { 'gpt-4': 5 } },
    ];

    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.ENTERPRISE_AI_CREDIT_QUOTA },
      { user: 'test-user-three', quota: 'unknown' },
    ]);

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), [])}
        dailyCumulativeData={[{ date: '2026-03-01T00:00:00Z', 'test-user-one': 10, 'test-user-two': 20, 'test-user-three': 30, 'test-user-four': 5 }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    const summaryTable = screen.getByRole('table', { name: 'Copilot plan summary' });
    const rows = within(summaryTable).getAllByRole('row').slice(1);

    expect(within(rows[0]).getByRole('rowheader', { name: 'Copilot Business' })).toBeInTheDocument();
    expect(within(rows[0]).getByRole('cell', { name: '1 user' })).toBeInTheDocument();
    expect(within(rows[1]).getByRole('rowheader', { name: 'Copilot Enterprise' })).toBeInTheDocument();
    expect(within(rows[1]).getByRole('cell', { name: '1 user' })).toBeInTheDocument();
    expect(within(rows[2]).getByRole('rowheader', { name: 'Others' })).toBeInTheDocument();
    expect(within(rows[2]).getByRole('cell', { name: '2 users' })).toBeInTheDocument();
    expect(within(rows[3]).getByRole('rowheader', { name: 'Total' })).toBeInTheDocument();
    expect(within(rows[3]).getByRole('cell', { name: '4 users' })).toBeInTheDocument();
  });

  it('shows and filters the access plan alongside existing plans', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'test-model-one': 10 } },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'test-model-one': 20 } },
    ];
    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.ACCESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
    ]);

    render(
      <UsersOverview
        userData={userData}
        dailyCumulativeData={[{ date: '2026-03-01', 'test-user-one': 10, 'test-user-two': 20 }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    const summary = within(screen.getByRole('table', { name: 'Copilot plan summary' }));
    const accessRow = summary.getByRole('row', { name: 'Copilot access 1 user' });
    expect(within(accessRow).getByRole('rowheader', { name: 'Copilot access' })).toBeInTheDocument();
    expect(within(accessRow).getByRole('cell', { name: '1 user' })).toBeInTheDocument();
    const table = within(screen.getByRole('table', { name: 'Users' }));
    expect(table.getByText('Access')).toBeInTheDocument();
    expect(table.getByText('Business')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Copilot Plan/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Copilot access' }));
    expect(table.getByRole('button', { name: 'test-user-one' })).toBeInTheDocument();
    expect(table.queryByRole('button', { name: 'test-user-two' })).not.toBeInTheDocument();
  });

  it('shows and sorts AI Credits Gross when AIC data is present', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'gpt-4': 10 } },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'gpt-4': 20 } },
      { user: 'test-user-three', totalCredits: 30, modelBreakdown: { 'gpt-4': 30 } },
    ];

    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-three', quota: PRICING.ENTERPRISE_AI_CREDIT_QUOTA },
    ]);

    const day = '2026-03-01T00:00:00Z';

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), [
          makeNormalizedRow({
            day,
            user: 'test-user-one',
            model: 'Coding Agent model',
            quantity: 10,
            quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
            grossAmount: 0.09,
          }),
          makeNormalizedRow({
            day,
            user: 'test-user-two',
            model: 'Coding Agent model',
            quantity: 20,
            quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
            grossAmount: 0.18,
          }),
          makeNormalizedRow({
            day,
            user: 'test-user-three',
            model: 'Coding Agent model',
            quantity: 30,
            quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
            grossAmount: 0.12,
          }),
        ])}
        dailyCumulativeData={[{
          date: '2026-03-01T00:00:00Z',
          'test-user-one': 10,
          'test-user-two': 20,
          'test-user-three': 30,
        }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    const table = screen.getByRole('table', { name: 'Users' });
    expect(within(table).getByRole('columnheader', { name: /Gross Amount/ })).toBeInTheDocument();
    expect(within(table).getByText('$0.18')).toBeInTheDocument();

    const getRowUserOrder = (): string[] => {
      const rows = within(table).getAllByRole('row').slice(1);
      return rows.map(row => within(row).getByRole('button').textContent ?? '');
    };

    const grossHeader = within(table).getByRole('columnheader', { name: /Gross Amount/ });
    fireEvent.click(within(grossHeader).getByRole('button'));
    expect(getRowUserOrder()).toEqual(['test-user-two', 'test-user-three', 'test-user-one']);
  });

  it('keeps AI-credit usage visible when monetary spend is zero', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'gpt-4': 10 } },
    ];
    const quotaArtifacts = makeQuota([{ user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA }]);
    const day = '2026-03-01T00:00:00Z';
    const sourceRows: NormalizedRow[] = [makeNormalizedRow({
      day,
      user: 'test-user-one',
      model: 'gpt-4',
      quantity: 10,
      quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA,
      grossAmount: 0,
    })];

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), sourceRows)}
        dailyCumulativeData={[{ date: '2026-03-01T00:00:00Z', 'test-user-one': 10 }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    const table = screen.getByRole('table', { name: 'Users' });
    expect(within(table).getByRole('columnheader', { name: /Total AI Credits/ })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: /Gross Amount/ })).not.toBeInTheDocument();
  });

  it('shows usage-based billing columns and hides request-only columns', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 0, modelBreakdown: {} },
      { user: 'test-user-two', totalCredits: 0, modelBreakdown: {} },
      { user: 'test-user-three', totalCredits: 0, modelBreakdown: {} },
    ];
    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.ENTERPRISE_AI_CREDIT_QUOTA },
      { user: 'test-user-three', quota: 'unknown' },
    ]);
    const day = '2026-06-01T00:00:00Z';

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), [
          makeNormalizedRow({
            day,
            user: 'test-user-one',
            model: 'Auto: Claude Haiku 4.5',
            quantity: 10,
            quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA,
            sku: 'copilot_ai_credit',
            unitType: 'ai-credits',
            usageUnit: 'ai_credit',
            billingQuantity: 0.1 / PRICING.AI_CREDIT_USD_VALUE,
            grossAmount: 0.1,
            discountAmount: 0.1,
            netAmount: 0,
          }),
          makeNormalizedRow({
            day,
            user: 'test-user-two',
            model: 'Auto: Claude Haiku 4.5',
            quantity: 20,
            quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
            sku: 'copilot_ai_credit',
            unitType: 'ai-credits',
            usageUnit: 'ai_credit',
            billingQuantity: 0.2 / PRICING.AI_CREDIT_USD_VALUE,
            grossAmount: 0.2,
            discountAmount: 0.2,
            netAmount: 0,
          }),
          makeNormalizedRow({
            day,
            user: 'test-user-three',
            model: 'Auto: Claude Haiku 4.5',
            quantity: 30,
            quotaValue: 'unknown',
            sku: 'copilot_ai_credit',
            unitType: 'ai-credits',
            usageUnit: 'ai_credit',
            billingQuantity: 0.3 / PRICING.AI_CREDIT_USD_VALUE,
            grossAmount: 0.3,
            discountAmount: 0.3,
            netAmount: 0,
          }),
        ])}
        dailyCumulativeData={[{
          date: '2026-06-01',
          'test-user-one': 10,
          'test-user-two': 20,
          'test-user-three': 30,
        }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    expect(screen.getByText('AI Credits Consumption')).toBeInTheDocument();
    expect(screen.getByText('Daily cumulative AI Credits usage')).toBeInTheDocument();
    expect(screen.getByText('AI Credits Used')).toBeInTheDocument();
    expect(screen.queryByText('1,900 Business')).not.toBeInTheDocument();
    expect(screen.queryByText('3,900 Enterprise')).not.toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Users' });
    expect(within(table).getByRole('columnheader', { name: 'Plan' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: /Gross Amount/ })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: /Total Requests/ })).not.toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: /Total AI Credits/ })).toBeInTheDocument();
  });

  it('sorts by plan tier (including Unknown) when clicking Plan header', () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'gpt-4': 10 } },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'gpt-4': 20 } },
      { user: 'test-user-three', totalCredits: 30, modelBreakdown: { 'gpt-4': 30 } },
    ];

    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: 'unknown' },
      { user: 'test-user-two', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-three', quota: PRICING.ENTERPRISE_AI_CREDIT_QUOTA },
    ]);

    const usageArtifacts = makeUsage(userData);

    const sourceRows: NormalizedRow[] = [];
    const dailyCumulativeData = [
      {
        date: '2025-01-01T00:00:00Z',
        'test-user-one': 1,
        'test-user-two': 1,
        'test-user-three': 1,
      }
    ];

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), sourceRows)}
        dailyCumulativeData={dailyCumulativeData}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={usageArtifacts}
      />
    );

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Users' });

    const getRowUserOrder = (): string[] => {
      const rows = within(table).getAllByRole('row').slice(1); // skip header
      return rows.map(row => {
        const userButton = within(row).getByRole('button');
        return userButton.textContent ?? '';
      });
    };

    // Default sort is totalCredits desc.
    expect(getRowUserOrder()).toEqual(['test-user-three', 'test-user-two', 'test-user-one']);

    const planHeader = within(table).getByRole('columnheader', { name: 'Plan' });
    const totalCreditsHeader = within(table).getByRole('columnheader', { name: 'Total AI Credits' });
    const planSortButton = within(planHeader).getByRole('button', { name: 'Plan' });
    expect(planHeader).toHaveAttribute('aria-sort', 'none');
    expect(totalCreditsHeader).toHaveAttribute('aria-sort', 'descending');

    // Higher plan tier sorts first, with Unknown last.
    fireEvent.click(planSortButton);
    expect(getRowUserOrder()).toEqual(['test-user-three', 'test-user-two', 'test-user-one']);
    expect(planHeader).toHaveAttribute('aria-sort', 'descending');
    expect(totalCreditsHeader).toHaveAttribute('aria-sort', 'none');

    // Ascending order puts Unknown first, followed by the lower plan tier.
    fireEvent.click(planSortButton);
    expect(getRowUserOrder()).toEqual(['test-user-one', 'test-user-two', 'test-user-three']);
    expect(planHeader).toHaveAttribute('aria-sort', 'ascending');
  });

  it('filters users by organization and cost center when metadata is available', () => {
    const userData: UserSummary[] = [
      {
        user: 'test-user-one',
        totalCredits: 10,
        modelBreakdown: { 'model-one': 10 },
        organization: 'test-org-one',
        costCenter: 'test-cost-center-one',
        costCenters: ['test-cost-center-one', 'test-cost-center-two'],
      },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'model-one': 20 }, organization: 'test-org-two', costCenter: 'test-cost-center-two' },
      { user: 'test-user-three', totalCredits: 15, modelBreakdown: { 'model-one': 15 }, organization: 'test-org-one', costCenter: 'test-cost-center-two' },
      { user: 'test-user-four', totalCredits: 5, modelBreakdown: { 'model-one': 5 } },
    ];

    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-three', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
    ]);

    render(
      <UsersOverview
        userData={userData}
        billingArtifacts={aggregateRows(new BillingAggregator(), [])}
        dailyCumulativeData={[{
          date: '2025-01-01T00:00:00Z',
          'test-user-one': 1,
          'test-user-two': 1,
          'test-user-three': 1,
          'test-user-four': 1,
        }]}
        quotaArtifacts={quotaArtifacts}
        usageArtifacts={makeUsage(userData)}
      />
    );

    const table = screen.getByRole('table', { name: 'Users' });
    const getRowUserOrder = (): string[] => {
      const rows = within(table).getAllByRole('row').slice(1);
      return rows.map(row => within(row).getByRole('button').textContent ?? '');
    };

    const organizationFilter = screen.getByRole('button', { name: /Organization/ });
    expect(organizationFilter.querySelector('svg')).toBeNull();
    fireEvent.click(organizationFilter);
    fireEvent.click(screen.getByRole('option', { name: 'test-org-one' }));
    expect(getRowUserOrder()).toEqual(['test-user-three', 'test-user-one']);

    fireEvent.click(screen.getByRole('button', { name: /Cost center/ }));
    fireEvent.click(screen.getByRole('option', { name: 'test-cost-center-one' }));
    expect(getRowUserOrder()).toEqual(['test-user-one']);

    fireEvent.click(screen.getByRole('button', { name: /Cost center/ }));
    fireEvent.click(screen.getByRole('option', { name: 'test-cost-center-two' }));
    expect(getRowUserOrder()).toEqual(['test-user-three', 'test-user-one']);

    fireEvent.click(screen.getByRole('button', { name: /Organization/ }));
    fireEvent.click(screen.getByRole('option', { name: 'All organizations' }));
    fireEvent.click(screen.getByRole('button', { name: /Cost center/ }));
    fireEvent.click(screen.getByRole('option', { name: 'No cost centers' }));
    expect(getRowUserOrder()).toEqual(['test-user-four']);
  });

  it('opens streamed user details and returns via breadcrumb', async () => {
    const userData: UserSummary[] = [
      { user: 'test-user-one', totalCredits: 10, modelBreakdown: { 'gpt-4': 10 }, organization: 'test-org-one', costCenter: 'test-cost-center-one' },
      { user: 'test-user-two', totalCredits: 20, modelBreakdown: { 'gpt-4': 20 }, organization: 'test-org-two', costCenter: 'test-cost-center-two' },
    ];

    const quotaArtifacts = makeQuota([
      { user: 'test-user-one', quota: PRICING.BUSINESS_AI_CREDIT_QUOTA },
      { user: 'test-user-two', quota: PRICING.ENTERPRISE_AI_CREDIT_QUOTA },
    ]);

    const day = '2025-01-01T00:00:00Z';
    const sourceRows: NormalizedRow[] = [
      makeNormalizedRow({
        day,
        user: 'test-user-one',
        model: 'gpt-4',
        quantity: 10,
        quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA,
        organization: 'test-org-one',
        costCenter: 'test-cost-center-one',
      }),
    ];
    const history = new ReportHistory(createMemoryHost());
    history.start();
    history.openReport(1);
    history.navigate({ view: 'users', detail: null });

    render(
      <ReportHistoryProvider value={history}>
        <AnalysisProvider ingestionResult={ingestRows(sourceRows)} filename="test-report.csv" onReset={jest.fn()}>
          <UsersOverview
            userData={userData}
            billingArtifacts={aggregateRows(new BillingAggregator(), sourceRows)}
            dailyCumulativeData={[{ date: '2025-01-01T00:00:00Z', 'test-user-one': 10, 'test-user-two': 20 }]}
            quotaArtifacts={quotaArtifacts}
            usageArtifacts={makeUsage(userData)}
          />
        </AnalysisProvider>
      </ReportHistoryProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'test-user-one' }));
    expect(await screen.findByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'users' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'users' }));
    expect(screen.getByRole('table', { name: 'Users' })).toBeInTheDocument();
  });
});
