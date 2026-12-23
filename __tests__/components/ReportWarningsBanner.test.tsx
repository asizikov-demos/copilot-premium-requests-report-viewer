import { fireEvent, render, screen } from '@testing-library/react';

import Home from '@/app/page';
import { PrimerProviders } from '@/app/providers';
import type { IngestionResult } from '@/utils/ingestion';

const mockResult = (warnings: string[]): IngestionResult => ({
  outputs: {},
  rowsProcessed: 2,
  durationMs: 0,
  warnings,
});

jest.mock('@/components/CSVUploader', () => ({
  CSVUploader: ({ onDataLoad }: { onDataLoad: (result: IngestionResult, filename: string) => void }) => (
    <div>
      <button onClick={() => onDataLoad(mockResult(['Unrecognized date format in CSV: 6/2/26']), 'test-warnings.csv')}>
        Load report with warnings
      </button>
      <button onClick={() => onDataLoad(mockResult([]), 'test-clean.csv')}>Load clean report</button>
    </div>
  ),
}));

jest.mock('@/components/DataAnalysis', () => ({
  DataAnalysis: () => <div>AI-credit analysis</div>,
}));

const WARNING_TEXT = 'There were problems reading some of the data in this report. Totals may be incomplete.';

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
