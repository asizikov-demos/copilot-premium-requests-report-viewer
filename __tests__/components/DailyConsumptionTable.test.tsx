import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DailyConsumptionTable } from '@/components/DailyConsumptionTable';
import { makeModelDailyArtifacts } from '../helpers/modelDailyArtifacts';

describe('DailyConsumptionTable', () => {
  it('opens a UTC day from a metric cell and closes it from the keyboard', async () => {
    const user = userEvent.setup();
    const sourceRows = [
      {
        model: 'test-model-one',
        quantity: 100,
        day: '2026-08-01',
        aicQuantity: 100,
        netAmount: 0,
      },
      {
        model: 'test-model-two',
        quantity: 50,
        day: '2026-08-01',
        aicQuantity: 50,
        netAmount: 0.2,
      },
    ];

    render(
      <DailyConsumptionTable
        data={[{
          date: '2026-08-01',
          totalCredits: 150,
          'test-model-one': 100,
          'test-model-two': 50,
        }]}
        models={['test-model-one', 'test-model-two']}
        commercialByDay={makeModelDailyArtifacts(sourceRows).commercialByDay}
      />
    );

    expect(screen.getByRole('heading', { name: 'Daily Consumption' })).toBeInTheDocument();
    const table = within(screen.getByRole('table', { name: 'Daily consumption' }));
    expect(table.getByRole('columnheader', { name: 'Included credits' })).toBeInTheDocument();
    const date = table.getByRole('rowheader', { name: 'Aug 1, 2026' });
    const toggle = within(date).getByRole('button', { name: 'Aug 1, 2026', expanded: false });

    const row = within(table.getByRole('row', { name: /^Aug 1, 2026/ }));
    fireEvent.click(row.getByRole('cell', { name: '$1.50' }));

    const details = screen.getByRole('table', { name: 'Aug 1, 2026 model consumption' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const controlledId = toggle.getAttribute('aria-controls');
    expect(controlledId).toBeTruthy();
    expect(document.getElementById(controlledId!)).toContainElement(details);
    expect(within(details).getByRole('rowheader', { name: 'test-model-one' })).toBeInTheDocument();
    expect(within(details).getByRole('rowheader', { name: 'test-model-two' })).toBeInTheDocument();
    expect(within(details).getByRole('cell', { name: '$0.20' })).toBeInTheDocument();
    expect(within(details).getByRole('cell', { name: '$0.50' })).toBeInTheDocument();

    toggle.focus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table', { name: 'Aug 1, 2026 model consumption' })).not.toBeInTheDocument();
  });

  it('renders AI-credit columns when older datasets omit billing fields', () => {
    render(
      <DailyConsumptionTable
        data={[{ date: '2026-08-01', totalCredits: 3, 'test-model-one': 3 }]}
        models={['test-model-one']}
        commercialByDay={makeModelDailyArtifacts().commercialByDay}
      />
    );

    expect(screen.getByRole('columnheader', { name: 'Included credits' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Requests' })).not.toBeInTheDocument();
    expect(screen.getByText('3.00')).toBeInTheDocument();
  });
});
