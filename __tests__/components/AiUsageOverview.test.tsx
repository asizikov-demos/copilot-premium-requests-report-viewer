import { render, screen, within } from '@testing-library/react';

import { AiUsageOverview } from '@/components/AiUsageOverview';

jest.mock('@/context/AnalysisContext', () => ({
  useAnalysisContext: () => ({
    billingArtifacts: {
      hasAnyAicData: true,
      users: [
        { user: 'test-user-one', userKey: 'user_id:test-id-one', userId: 'test-id-one', quantity: 2, aicQuantity: 2 },
        { user: 'test-user-one', userKey: 'user_id:test-id-two', userId: 'test-id-two', quantity: 3, aicQuantity: 3 },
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
