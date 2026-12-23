import { render, screen, within } from '@testing-library/react';

import { UsersAicDistributionChart } from '@/components/charts/UsersAicDistributionChart';

it('shows usage-band labels and their user and gross cost shares', () => {
  render(<UsersAicDistributionChart users={[
    { user: 'test-user-one', quantity: 0, aicQuantity: 0 },
    { user: 'test-user-two', quantity: 1, aicQuantity: 1 },
    { user: 'test-user-three', quantity: 2, aicQuantity: 2 },
    { user: 'test-user-four', quantity: 4, aicQuantity: 4 },
    { user: 'test-user-five', quantity: 8, aicQuantity: 8 },
    { user: 'test-user-six', quantity: 16, aicQuantity: 16 },
  ]} />);

  const heatmap = within(screen.getByRole('table', { name: 'AI Credits user group heatmap' }));
  expect(heatmap.getByRole('columnheader', { name: 'User share' })).toBeInTheDocument();
  expect(heatmap.getByRole('columnheader', { name: 'Gross share' })).toBeInTheDocument();
  const power = within(heatmap.getByRole('row', { name: /^Power/ }));
  expect(power.getByRole('rowheader', { name: /Highest active usage band/ })).toBeInTheDocument();
  expect(power.getByRole('cell', { name: '16.7%' })).toBeInTheDocument();
  expect(power.getByRole('cell', { name: '51.6%' })).toBeInTheDocument();
  expect(heatmap.getByRole('rowheader', { name: /Near-zero/ })).toBeInTheDocument();
});
