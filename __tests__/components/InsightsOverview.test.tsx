import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { InsightsOverview } from '@/components/InsightsOverview';
import { PRICING } from '@/constants/pricing';
import {
  FeatureUsageAggregator, QuotaAggregator, UsageAggregator, type NormalizedRow,
} from '@/utils/ingestion';

import { aggregateRows } from '../helpers/aggregateRows';
import { makeNormalizedRow } from '../helpers/makeNormalizedRow';

function propsFor(rows: NormalizedRow[]) {
  const usageArtifacts = aggregateRows(new UsageAggregator(), rows);
  return {
    usageArtifacts,
    quotaArtifacts: aggregateRows(new QuotaAggregator(), rows),
    featureUsageArtifacts: aggregateRows(new FeatureUsageAggregator(), rows),
  };
}

const makeQuotaRow = (partial: Partial<NormalizedRow>) => makeNormalizedRow({ unitType: 'ai-credits', quotaValue: PRICING.BUSINESS_AI_CREDIT_QUOTA, ...partial });

const rows = [
  makeQuotaRow({ user: 'test-user-power', quantity: PRICING.BUSINESS_AI_CREDIT_QUOTA, model: 'Code Review' }),
  makeQuotaRow({ user: 'test-user-average', quantity: PRICING.BUSINESS_AI_CREDIT_QUOTA * 0.6 }),
  makeQuotaRow({ user: 'test-user-low', quantity: PRICING.BUSINESS_AI_CREDIT_QUOTA * 0.1 }),
  makeQuotaRow({ user: 'test-user-unknown', quantity: 10, quotaValue: 'unknown' }),
];

describe('InsightsOverview', () => {
  it('shows compact groups and feature reach without an initial user table', () => {
    render(<InsightsOverview {...propsFor(rows)} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Worth a closer look' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Feature reach' })).toBeInTheDocument();
    for (const name of ['Power users', 'Average users', 'Low adoption']) {
      expect(screen.getByRole('button', { name: new RegExp(`${name}.*1\\s*/ 4 users`) })).toBeInTheDocument();
    }
    expect(screen.getByText(/1 user has an unknown quota/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Code Review: 1 of 4 users' })).toBeInTheDocument();
  });

  it('explores each cohort and restores keyboard focus on return', async () => {
    const user = userEvent.setup();
    render(<InsightsOverview {...propsFor(rows)} />);
    for (const [group, username] of [['Power users', 'test-user-power'], ['Average users', 'test-user-average'], ['Low adoption', 'test-user-low']]) {
      await user.click(screen.getByRole('button', { name: new RegExp(`${group}.*Explore`) }));
      expect(screen.getByRole('heading', { name: group })).toHaveFocus();
      expect(within(screen.getByRole('table')).getByText(username)).toBeInTheDocument();
      expect(screen.queryByText('test-user-unknown')).not.toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Back to overview/ }));
      expect(screen.getByRole('button', { name: new RegExp(`${group}.*Explore`) })).toHaveFocus();
    }
  });

  it('searches the full group, paginates results, and handles no matches', async () => {
    const user = userEvent.setup();
    const manyRows = Array.from({ length: 55 }, (_, index) => makeQuotaRow({ user: `test-user-${index}`, quantity: index }));
    render(<InsightsOverview {...propsFor(manyRows)} />);
    await user.click(screen.getByRole('button', { name: /Low adoption.*Explore/ }));
    const usersTable = within(screen.getByRole('table'));
    expect(usersTable.getAllByRole('row')).toHaveLength(51);
    expect(screen.getByText('1–50 of 55')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(usersTable.getAllByRole('row')).toHaveLength(6);
    expect(usersTable.getByText('test-user-0')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'TEST-USER-24');
    expect(screen.getByRole('status')).toHaveTextContent('1 matching user');
    expect(screen.getByText('test-user-24')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), '-missing');
    expect(screen.getByText('No users match your search.')).toBeInTheDocument();
  });

  it('distinguishes accounts sharing a username in a consumption group', async () => {
    const user = userEvent.setup();
    render(<InsightsOverview {...propsFor([
      makeQuotaRow({ user: 'test-user-one', userKey: 'user_id:test-id-one', userId: 'test-id-one', quantity: 10 }),
      makeQuotaRow({ user: 'test-user-one', userKey: 'user_id:test-id-two', userId: 'test-id-two', quantity: 20 }),
    ])} />);
    await user.click(screen.getByRole('button', { name: /Low adoption.*Explore/ }));
    expect(screen.getByText('ID: test-id-one')).toBeInTheDocument();
    expect(screen.getByText('ID: test-id-two')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'test-id-two');
    expect(screen.queryByText('ID: test-id-one')).not.toBeInTheDocument();
    expect(screen.getByText('ID: test-id-two')).toBeInTheDocument();
  });

  it('opens adoption recommendations and drills into the affected group', async () => {
    const user = userEvent.setup();
    render(<InsightsOverview {...propsFor([rows[2]])} />);
    await user.click(screen.getByText('Training Opportunity for Low-Adoption Users'));
    expect(screen.getByText(/less than 45% of their included AI Credits/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Explore low-adoption users/ }));
    expect(screen.getByText('test-user-low')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to overview/ }));
    expect(screen.getByRole('button', { name: /Low adoption.*Explore/ })).toHaveFocus();
  });

  it('retains unattributed feature credits without counting them as users', () => {
    const props = propsFor([
      makeQuotaRow({ user: 'test-user-one', model: 'Code Review', quantity: 20 }),
      makeQuotaRow({ user: '', model: 'Code Review', quantity: 30, isUnattributedUsage: true, usageBucket: 'unattributed_ai_credit' }),
    ]);
    render(<InsightsOverview {...props} />);
    expect(screen.getByRole('img', { name: 'Code Review: 1 of 1 users' })).toBeInTheDocument();
    expect(screen.getByText('50.00 AI Credits')).toBeInTheDocument();
    expect(screen.getByText('20.0 credits / active user')).toBeInTheDocument();
  });

  it('shows empty states without invalid ratios or misleading health claims', async () => {
    const user = userEvent.setup();
    const { container } = render(<InsightsOverview {...propsFor([])} />);
    expect(screen.getByText('No named-user consumption is available for this period.')).toBeInTheDocument();
    expect(screen.getByText(/No adoption recommendations for this period/)).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    await user.click(screen.getByRole('button', { name: /Power users.*Explore/ }));
    expect(screen.getByText('No users in this consumption group.')).toBeInTheDocument();
  });

  it('updates the selected group when a different report is loaded', async () => {
    const user = userEvent.setup();
    const laterRow = makeQuotaRow({ user: 'test-user-later', quantity: 10, day: '2025-07-01' });
    const { rerender } = render(<InsightsOverview {...propsFor(rows)} />);
    await user.click(screen.getByRole('button', { name: /Low adoption.*Explore/ }));
    expect(screen.getByText('test-user-low')).toBeInTheDocument();
    rerender(<InsightsOverview {...propsFor([laterRow])} />);
    expect(screen.queryByText('test-user-low')).not.toBeInTheDocument();
    expect(screen.getByText('test-user-later')).toBeInTheDocument();
  });

});
