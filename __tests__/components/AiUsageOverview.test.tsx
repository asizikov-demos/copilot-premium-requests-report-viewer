import { fireEvent, render, screen, within } from '@testing-library/react';

import { AiUsageOverview } from '@/components/AiUsageOverview';
import { ReportHistoryProvider } from '@/navigation/ReportNavigation';
import { createMemoryHost, ReportHistory } from '@/navigation/reportHistory';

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
  const history = new ReportHistory(createMemoryHost());
  history.start();
  history.openReport(1);
  history.navigate({ view: 'aiUsage', detail: null });
  render(
    <ReportHistoryProvider value={history}>
      <AiUsageOverview />
    </ReportHistoryProvider>
  );

  const table = within(screen.getByRole('table', { name: 'Top AI Credit Consumers' }));
  const topUser = table.getByRole('rowheader', { name: /test-user-one.*ID: test-id-two/ });
  expect(table.getAllByRole('rowheader')).toEqual([
    topUser,
    table.getByRole('rowheader', { name: /test-user-one.*ID: test-id-one/ }),
  ]);

  fireEvent.click(within(topUser).getByRole('button', { name: 'test-user-one' }));
  const { entry, route } = history.getSnapshot();
  expect(route.view).toBe('users');
  expect(history.resolveDetail('user', route.detail)).toBe('user_id:test-id-two');
  expect(history.parentView(entry)).toBe('aiUsage');
  history.closeDetail();
  expect(history.getSnapshot().route).toEqual({ view: 'aiUsage', detail: null });
});

it('formats AI Credit quantities in both tables with two decimal places', () => {
  render(<AiUsageOverview />);

  const concentration = within(screen.getByRole('table', { name: 'AI Credits Concentration' }));
  const topFive = concentration.getByRole('row', { name: /Top 5 users/ });
  expect(within(topFive).getByRole('cell', { name: '1,236.62' })).toBeInTheDocument();

  const consumers = within(screen.getByRole('table', { name: 'Top AI Credit Consumers' }));
  expect(consumers.getByRole('cell', { name: '1,234.50' })).toBeInTheDocument();
  expect(consumers.getByRole('cell', { name: '2.12' })).toBeInTheDocument();
});
