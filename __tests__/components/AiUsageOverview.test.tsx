import { render, screen, within } from '@testing-library/react';

import { AiUsageOverview } from '@/components/AiUsageOverview';

jest.mock('@/context/AnalysisContext', () => ({
  useAnalysisContext: () => ({
    billingArtifacts: {
      hasAnyAicData: true,
      users: [
        { user: 'test-user-one', userKey: 'user_id:test-id-one', userId: 'test-id-one', quantity: 2.123, aicQuantity: 2.123 },
        { user: 'test-user-one', userKey: 'user_id:test-id-two', userId: 'test-id-two', quantity: 1234.5, aicQuantity: 1234.5 },
      ],
    },
  }),
}));

it('distinguishes accounts sharing a username in the ranked consumers table', () => {
  render(<AiUsageOverview />);

  const table = within(screen.getByRole('table', { name: 'Users ranked by AI Credits consumption' }));
  const rows = table.getAllByRole('row');
  expect(rows).toHaveLength(3);
  expect(rows[1]).toHaveTextContent('test-user-one');
  expect(within(rows[1]).getByText('ID: test-id-two')).toBeInTheDocument();
  expect(rows[2]).toHaveTextContent('test-user-one');
  expect(within(rows[2]).getByText('ID: test-id-one')).toBeInTheDocument();
});

it('formats AI Credit quantities in both tables with two decimal places', () => {
  render(<AiUsageOverview />);

  const concentration = within(screen.getByRole('table', { name: 'AI Credits concentration by top user groups' }));
  const topFive = concentration.getByRole('row', { name: /Top 5 users/ });
  expect(within(topFive).getByText('1,236.62')).toBeInTheDocument();

  const consumers = within(screen.getByRole('table', { name: 'Users ranked by AI Credits consumption' }));
  expect(consumers.getByText('1,234.50')).toBeInTheDocument();
  expect(consumers.getByText('2.12')).toBeInTheDocument();
});
