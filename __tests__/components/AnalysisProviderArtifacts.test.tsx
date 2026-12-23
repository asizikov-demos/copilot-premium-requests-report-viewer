import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { DataAnalysis } from '@/components/DataAnalysis';
import { REPORT_AGGREGATOR_IDS } from '@/utils/ingestion/streamFile';

import { ingestRows } from '../helpers/aggregateRows';

// Ensure ResponsiveContainer does not throw in test environment
beforeAll(() => {
  // Typed minimal ResizeObserver stub for JSDOM test environment (no layout measurements required).
  class ResizeObserver {
    observe(_target: Element, _options?: unknown): void {}
    unobserve(_target: Element): void {}
    disconnect(): void {}
  }
  // Assign to globalThis with a lightweight structural type to avoid 'any' and suppressions.
  (globalThis as Record<string, unknown>).ResizeObserver = ResizeObserver;
});

describe('AnalysisProvider artifacts', () => {
  it('renders an empty report from registered aggregate outputs alone', () => {
    const ingestionResult = ingestRows([]);
    expect(Object.keys(ingestionResult.outputs).sort()).toEqual([...REPORT_AGGREGATOR_IDS].sort());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="test-empty.csv" onReset={() => {}} />);
    expect(screen.getByText('test-empty.csv')).toBeInTheDocument();
  });

  it.each(['featureUsage', 'billingPages', 'modelDaily', 'detailPages', 'quota', 'usage', 'dailyBuckets'] as const)(
    'rejects incomplete reports when %s could not be finalized',
    (id) => {
      const ingestionResult = ingestRows([]);
      ingestionResult.outputs[id] = null;

      expect(() => render(<DataAnalysis ingestionResult={ingestionResult} filename="test-incomplete.csv" onReset={() => {}} />))
        .toThrow(`Missing or invalid ${id} output in ingestion result`);
    },
  );

  it('renders with unavailable billing and token artifacts', () => {
    const ingestionResult = ingestRows([]);
    ingestionResult.outputs.billing = null;
    ingestionResult.outputs.tokens = null;

    render(<DataAnalysis ingestionResult={ingestionResult} filename="test-incomplete.csv" onReset={() => {}} />);
    expect(screen.getByText('test-incomplete.csv')).toBeInTheDocument();
  });
});
