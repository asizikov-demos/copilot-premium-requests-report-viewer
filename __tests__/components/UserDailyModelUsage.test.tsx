import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

import { UserDailyModelUsage } from '@/components/users/UserDailyModelUsage';

jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) =>
      cloneElement(children, { width: 800, height: 400 }),
  };
});

describe('UserDailyModelUsage', () => {
  it('counts and draws a negative image correction beside positive usage', async () => {
    const image = 'GPT Image 2.5 Flare';
    const { container } = render(
      <UserDailyModelUsage
        userDailyData={[{ date: '2026-12-10', totalCumulative: 3, 'test-model-one': 5, [image]: -2 }]}
        userModels={['test-model-one', image]}
      />
    );

    fireEvent.focus(screen.getByRole('application'));
    expect(await screen.findByText(`${image}: -2.0 AI Credits`)).toBeInTheDocument();
    expect(screen.getByText('Total: 3.0 AI Credits')).toBeInTheDocument();

    await waitFor(() => {
      const [usage, correction] = [...container.querySelectorAll('.recharts-bar .recharts-rectangle')].map(bar => {
        const y = Number(bar.getAttribute('y'));
        const height = Number(bar.getAttribute('height'));
        return { top: Math.min(y, y + height), bottom: Math.max(y, y + height) };
      });
      expect(correction.top).toBeCloseTo(usage.bottom);
      expect((correction.bottom - correction.top) / (usage.bottom - usage.top)).toBeCloseTo(2 / 5);
    });
  });
});
