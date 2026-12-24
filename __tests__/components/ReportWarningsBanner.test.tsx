import { fireEvent, render, screen } from '@testing-library/react';

import Home from '@/app/page';
import { PrimerProviders } from '@/app/providers';
import { preloadReportCode } from '@/components/analysis/reportViews';
import type { IngestionResult } from '@/utils/ingestion';
import { UNREADABLE_TEXT_WARNING } from '@/utils/ingestion/diagnostics';

import { ingestRows } from '../helpers/aggregateRows';

const mockResult = (warnings: string[], skippedRows?: IngestionResult['skippedRows']): IngestionResult => ({
  outputs: ingestRows([]).outputs,
  rowsProcessed: 2,
  durationMs: 0,
  warnings,
  skippedRows,
});

jest.mock('@/components/CSVUploader', () => ({
  CSVUploader: ({ onDataLoad }: { onDataLoad: (result: IngestionResult, filename: string) => void }) => (
    <div>
      <button onClick={() => onDataLoad(mockResult(
        ['invalid date: 1', 'invalid quantity: 2', 'Invalid token count in input (1)'],
        { invalidDate: 1, invalidQuantity: 2 },
      ), 'test-warnings.csv')}>
        Load report with warnings
      </button>
      <button onClick={() => onDataLoad(mockResult(['Invalid token count in input (1)'], {}), 'test-tokens.csv')}>
        Load report with token warnings
      </button>
      <button onClick={() => onDataLoad({
        ...mockResult([UNREADABLE_TEXT_WARNING], {}),
        hasUnreadableText: true,
      }, 'test-unreadable-text.csv')}>Load report with unreadable text</button>
      <button onClick={() => onDataLoad(mockResult([]), 'test-clean.csv')}>Load clean report</button>
    </div>
  ),
}));

jest.mock('@/components/DataAnalysis', () => ({
  DataAnalysis: () => <div>AI-credit analysis</div>,
}));

const WARNING_TEXT = 'Skipped 3 rows (invalid date: 1; invalid quantity: 2). Totals may be incomplete; use decimals without thousands separators.';

// The dashboard and its sections are downloaded on demand; load them up front so they render synchronously.
beforeAll(() => preloadReportCode());

describe('report warnings banner', () => {
  beforeEach(() => {
    render(<PrimerProviders><Home /></PrimerProviders>);
  });

  it('shows the banner alongside the report when ingestion produced warnings', () => {
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Load report with warnings' }));

    expect(screen.getByRole('region', { name: 'Some report data could not be read' })).toHaveTextContent(WARNING_TEXT);
    expect(screen.getByRole('alert')).toHaveTextContent(WARNING_TEXT);
    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
  });

  it('does not show the banner when ingestion produced no warnings', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load clean report' }));

    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not count kept rows with invalid values as skipped', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load report with token warnings' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Some report values could not be used. Totals may be incomplete.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Skipped');
  });

  it('warns that names may be wrong without suggesting missing totals for text-only issues', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Load report with unreadable text' }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Some text could not be read. Names may be incorrect.');
    expect(alert).not.toHaveTextContent(/Skipped|Totals may be incomplete/);
    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();
  });

  it('hides the banner on dismiss and shows it again for the next report with warnings', () => {
    const heightVariable = () => document.documentElement.style.getPropertyValue('--report-warning-banner-height');

    fireEvent.click(screen.getByRole('button', { name: 'Load report with warnings' }));
    expect(heightVariable()).not.toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss banner' }));

    expect(screen.queryByText(WARNING_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(heightVariable()).toBe('');
    expect(screen.getByText('AI-credit analysis')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'New Report' }));
    fireEvent.click(screen.getByRole('button', { name: 'Load report with warnings' }));

    expect(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(WARNING_TEXT);
  });
});
