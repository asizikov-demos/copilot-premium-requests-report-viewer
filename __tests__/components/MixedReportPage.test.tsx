import { fireEvent, render, screen } from '@testing-library/react';

import Home from '@/app/page';
import { PrimerProviders } from '@/app/providers';
import { preloadReportCode } from '@/components/analysis/reportViews';
import type { IngestionResult } from '@/utils/ingestion';

import { ingestRows } from '../helpers/aggregateRows';

jest.mock('@/components/CSVUploader', () => ({
  CSVUploader: ({
    onDataLoad,
    onError,
    error,
  }: {
    onDataLoad: (result: IngestionResult, filename: string) => void;
    onError: (message: string) => void;
    error?: string;
  }) => (
    <div>
      <button onClick={() => onDataLoad({
        outputs: ingestRows([]).outputs,
        rowsProcessed: 2,
        durationMs: 0,
        warnings: [],
      }, 'test-mixed-report.csv')}>
        Load mixed report
      </button>
      <button onClick={() => onError('Invalid CSV')}>Load invalid report</button>
      <button onClick={() => onDataLoad(ingestRows([]), 'test-crash.csv')}>Load crashing report</button>
      <button onClick={() => {
        const result = ingestRows([]);
        result.outputs.usage = null;
        onDataLoad(result, 'test-incomplete.csv');
      }}>Load incomplete report</button>
      {error && <p role="alert">{error}</p>}
    </div>
  ),
}));

jest.mock('@/components/DataAnalysis', () => ({
  DataAnalysis: (props: { ingestionResult: IngestionResult; filename: string; onReset: () => void }) => {
    if (props.filename === 'test-crash.csv') throw new Error('Private report details');
    if (props.filename === 'test-incomplete.csv') {
      const { DataAnalysis } = jest.requireActual<typeof import('@/components/DataAnalysis')>('@/components/DataAnalysis');
      return <DataAnalysis {...props} />;
    }
    return <div>AI-credit analysis</div>;
  },
}));

// The dashboard and its sections are downloaded on demand; load them up front so they render synchronously.
beforeAll(() => preloadReportCode());

describe('mixed billing export', () => {
  it('passes processing errors into the upload screen', () => {
    render(<PrimerProviders><Home /></PrimerProviders>);

    fireEvent.click(screen.getByRole('button', { name: 'Load invalid report' }));
    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('Invalid CSV');
  });

  it('shows the AI-credit analysis without a skipped-requests notice', () => {
    render(<PrimerProviders><Home /></PrimerProviders>);

    fireEvent.click(screen.getByRole('button', { name: 'Load mixed report' }));
    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'New Report' }));
    expect(screen.getByRole('button', { name: 'Load mixed report' })).toBeInTheDocument();
  });

  it.each(['Load incomplete report', 'Load crashing report'])(
    'recovers to the uploader when a report cannot render: %s',
    (loadButton) => {
      render(<PrimerProviders><Home /></PrimerProviders>, { onCaughtError: () => {} });

      fireEvent.click(screen.getByRole('button', { name: loadButton }));
      expect(screen.getByRole('region', { name: 'Could not display this report' })).toHaveFocus();
      expect(screen.queryByText('Private report details')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'New Report' })).toBeEnabled();
      const toggle = screen.getByRole('button', { name: 'Light / GitHub Dimmed theme' });
      const originalTheme = toggle.getAttribute('aria-pressed');
      fireEvent.click(toggle);
      expect(toggle.getAttribute('aria-pressed')).not.toBe(originalTheme);
      fireEvent.click(toggle);

      fireEvent.click(screen.getByRole('button', { name: 'Back to uploader' }));
      fireEvent.click(screen.getByRole('button', { name: 'Load mixed report' }));
      expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Could not display this report' })).not.toBeInTheDocument();
    },
  );

  it('keeps the theme toggle and loaded report state when switching themes or resetting', () => {
    localStorage.clear();
    render(<PrimerProviders><Home /></PrimerProviders>);
    const toggle = screen.getByRole('button', { name: 'Light / GitHub Dimmed theme' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent('Dimmed');
    expect(document.documentElement).toHaveAttribute('data-color-mode', 'dark');

    fireEvent.click(screen.getByRole('button', { name: 'Load mixed report' }));
    fireEvent.click(toggle);
    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'New Report' }));
    expect(screen.getByRole('button', { name: 'Load mixed report' })).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('copilot-billing-theme')).toBe('dimmed');
    localStorage.clear();
  });
});
