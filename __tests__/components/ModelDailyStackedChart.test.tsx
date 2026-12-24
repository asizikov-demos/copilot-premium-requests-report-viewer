import { render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

import { ModelDailyStackedChart } from '@/components/charts/ModelDailyStackedChart';

jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) =>
      cloneElement(children, { width: 800, height: 400 }),
  };
});

describe('ModelDailyStackedChart', () => {
  it('draws a negative correction below zero instead of over the positive bar', async () => {
    const { container } = render(
      <ModelDailyStackedChart
        data={[{ date: '2026-12-10', totalCredits: 3, Copilot: 5, 'Image Generation': -2 }]}
        models={['Copilot', 'Image Generation']}
        modelColors={{}}
      />
    );

    await waitFor(() => {
      const [usage, correction] = [...container.querySelectorAll('.recharts-bar .recharts-rectangle')].map(bar => {
        const y = Number(bar.getAttribute('y'));
        const height = Number(bar.getAttribute('height'));
        return { top: Math.min(y, y + height), bottom: Math.max(y, y + height) };
      });
      expect(usage.bottom).toBeGreaterThan(usage.top);
      expect(correction.bottom).toBeGreaterThan(correction.top);
      expect(correction.top).toBeCloseTo(usage.bottom);
    });
  });
});
