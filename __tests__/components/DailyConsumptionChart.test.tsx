import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';

import { DailyConsumptionChart } from '@/components/charts/DailyConsumptionChart';

jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) =>
      cloneElement(children, { width: 800, height: 400 }),
  };
});

describe('DailyConsumptionChart', () => {
  it('labels an unavailable cost without turning it into a reported zero', async () => {
    render(<DailyConsumptionChart data={[{ date: '2026-06-30', included: 0, additional: null }]} />);

    fireEvent.focus(screen.getByRole('application'));

    const tooltip = await screen.findByRole('status');
    expect(within(tooltip).getByText('Unavailable')).toBeVisible();
    expect(within(tooltip).getByText('$0.00')).toBeVisible();
  });

  it('renders green included usage below red additional usage with USD axes and a legend', async () => {
    const { container } = render(
      <DailyConsumptionChart data={[{ date: '2026-06-30', included: 2, additional: 1 }]} />
    );

    expect(screen.getByText('USD')).toBeInTheDocument();
    expect(screen.getByText('Included usage')).toBeInTheDocument();
    expect(screen.getByText('Additional usage')).toBeInTheDocument();
    expect(screen.getByText('6/30')).toBeInTheDocument();
    expect(screen.getByText('$0.00', { selector: 'tspan' })).toBeInTheDocument();
    expect([...container.querySelectorAll('.recharts-legend-item-text')].map((item) => item.textContent))
      .toEqual(['Included usage', 'Additional usage']);
    const legend = container.querySelector<HTMLElement>('.recharts-legend-wrapper');
    expect(legend?.style.fontSize).toBe('12px');
    expect(legend?.style.color).toBe('var(--fgColor-muted)');

    await waitFor(() => {
      const series = container.querySelectorAll('.recharts-bar');
      expect(series).toHaveLength(2);
      const included = series[0].querySelector('.recharts-rectangle');
      const additional = series[1].querySelector('.recharts-rectangle');
      expect(included).toHaveAttribute('fill', 'var(--bgColor-success-emphasis)');
      expect(additional).toHaveAttribute('fill', 'var(--bgColor-danger-emphasis)');
      expect(Number(additional?.getAttribute('y'))).toBeLessThan(Number(included?.getAttribute('y')));
      expect(Number(additional?.getAttribute('y')) + Number(additional?.getAttribute('height')))
        .toBeCloseTo(Number(included?.getAttribute('y')));
    });
  });
});
