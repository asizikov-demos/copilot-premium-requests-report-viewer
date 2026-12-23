import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';

import { ModelCreditsTreemap } from '@/components/charts/ModelCreditsTreemap';

let mockChartSize = { width: 1200, height: 320 };

jest.mock('recharts', () => {
  const actual = jest.requireActual<typeof import('recharts')>('recharts');
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) =>
      cloneElement(children, mockChartSize),
  };
});

// jsdom cannot measure SVG layout; use each rendered tile's own geometry.
function tileArea(tile: HTMLElement): number {
  const shape = tile.querySelector('[width][height]');
  return Number(shape?.getAttribute('width')) * Number(shape?.getAttribute('height'));
}

describe('ModelCreditsTreemap', () => {
  beforeEach(() => {
    mockChartSize = { width: 1200, height: 320 };
  });

  it('shows only positive usage, with tile areas proportional to credits', () => {
    render(
      <ModelCreditsTreemap data={[
        { fullModel: 'GPT-5', credits: 25 },
        { fullModel: 'Claude Sonnet 4.5', credits: 75 },
        { fullModel: 'test-model-zero', credits: 0 },
      ]} />
    );

    const tiles = screen.getAllByRole('img');
    expect(tiles).toHaveLength(2);
    expect(tiles[0]).toHaveAccessibleName('Claude Sonnet 4.5: 75.00 AI Credits (75%)');
    expect(tiles[1]).toHaveAccessibleName('GPT-5: 25.00 AI Credits (25%)');
    const areas = tiles.map(tileArea);
    expect(areas[0] / areas[1]).toBeCloseTo(3);
    expect(areas[0] + areas[1]).toBeCloseTo(1200 * 320);
    expect(within(tiles[0]).getByText('Claude Sonnet 4.5')).toBeVisible();
    expect(within(tiles[1]).getByText('GPT-5')).toBeVisible();
  });

  it('keeps tiny fractional usage visible and exposes full details on hover and keyboard focus', async () => {
    render(
      <ModelCreditsTreemap data={[
        { fullModel: 'test-model-large', credits: 1 },
        { fullModel: 'test-model-small-with-a-long-name', credits: 0.004 },
      ]} />
    );
    const smallTile = screen.getByRole('img', { name: /test-model-small-with-a-long-name:/ });
    expect(tileArea(smallTile)).toBeGreaterThan(0);
    expect(within(smallTile).queryByText('test-model-small-with-a-long-name')).not.toBeInTheDocument();

    fireEvent.focus(smallTile);
    expect(screen.getByRole('tooltip')).toHaveTextContent('test-model-small-with-a-long-name: 0.00 AI Credits');
    expect(smallTile).toHaveAccessibleDescription(/test-model-small-with-a-long-name/);
    fireEvent.blur(smallTile);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(smallTile);
    await waitFor(() => {
      const details = screen.getByRole('status');
      expect(details).toBeVisible();
      expect(details).toHaveTextContent('test-model-small-with-a-long-name');
      expect(details).toHaveTextContent('0.00 AI Credits (0.4%)');
    });
  });

  it('shows an empty state when there is no positive credit usage', () => {
    const { rerender } = render(<ModelCreditsTreemap data={[]} />);
    expect(screen.getByText('No AI Credits usage for the selected filters.')).toBeInTheDocument();
    rerender(<ModelCreditsTreemap data={[{ fullModel: 'test-model-zero', credits: 0 }]} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('No AI Credits usage for the selected filters.')).toBeInTheDocument();
  });

  it('fills the entire rectangle for a single model and updates when filtered data changes', () => {
    const { rerender } = render(
      <ModelCreditsTreemap data={[{ fullModel: 'test-model-one', credits: 12.5 }]} />
    );
    const tile = screen.getByRole('img', { name: 'test-model-one: 12.50 AI Credits (100%)' });
    expect(tileArea(tile)).toBe(1200 * 320);
    rerender(<ModelCreditsTreemap data={[{ fullModel: 'test-model-two', credits: 5 }]} />);
    expect(screen.getByRole('img', { name: 'test-model-two: 5.00 AI Credits (100%)' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /test-model-one:/ })).not.toBeInTheDocument();
  });

  it('rounds large credit labels to two decimal places without rounding tile values', () => {
    render(<ModelCreditsTreemap data={[{ fullModel: 'test-model-one', credits: 32487904.53922278 }]} />);
    expect(screen.getByText('32,487,904.54 AI Credits')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName('test-model-one: 32,487,904.54 AI Credits (100%)');
  });

  it('shows a model label and exposes its usage details at a narrow chart width', () => {
    mockChartSize = { width: 436, height: 288 };
    render(<ModelCreditsTreemap data={[
      { fullModel: 'Claude Sonnet 4.5', credits: 38 },
      { fullModel: 'Claude Sonnet 4', credits: 17 },
      { fullModel: 'Coding Agent model', credits: 15 },
      { fullModel: 'Claude Opus 4.5', credits: 10 },
      { fullModel: 'Code Review model', credits: 10 },
      { fullModel: 'Claude Opus 4.1', credits: 8 },
      { fullModel: 'test-model-small', credits: 2 },
    ]} />);

    const tile = screen.getByRole('img', { name: /^Claude Sonnet 4.5:/ });
    expect(within(tile).getByText('Claude Sonnet 4.5')).toBeVisible();
    fireEvent.focus(tile);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Claude Sonnet 4.5: 38.00 AI Credits');
  });

  it('keeps the name visible when the tile has no room for a credits label', () => {
    mockChartSize = { width: 436, height: 48 };
    render(<ModelCreditsTreemap data={[{ fullModel: 'test-model-with-a-long-name', credits: 1 }]} />);
    const tile = within(screen.getByRole('img', { name: /^test-model-with-a-long-name:/ }));
    expect(tile.getByText('test-model-with-a-long-name')).toBeVisible();
    expect(tile.queryByText('1.00 AI Credits')).not.toBeInTheDocument();
  });
});
