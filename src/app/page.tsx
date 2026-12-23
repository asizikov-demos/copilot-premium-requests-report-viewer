'use client';

import { useState } from 'react';
import { MarkGithubIcon, MoonIcon, SunIcon } from '@primer/octicons-react';
import { Button, Link } from '@primer/react';

import { CSVUploader } from '@/components/CSVUploader';
import { DataAnalysis } from '@/components/DataAnalysis';
import { ReportWarningsBanner } from '@/components/ReportWarningsBanner';
import { IngestionResult } from '@/utils/ingestion';

import { useAppTheme } from './providers';
import { ReportErrorBoundary } from './ReportErrorBoundary';
import styles from './page.module.css';

export default function Home() {
  const { theme, setTheme } = useAppTheme();
  const [ingestionResult, setIngestionResult] = useState<IngestionResult | null>(null);
  const [filename, setFilename] = useState<string>('');
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [error, setError] = useState<string>('');
  const [isWarningDismissed, setIsWarningDismissed] = useState(false);

  const handleDataLoad = (result: IngestionResult, filename: string) => {
    setIngestionResult(result);
    setFilename(filename);
    setIsDataLoaded(true);
    setError('');
    setIsWarningDismissed(false);
  };

  const handleError = (errorMessage: string) => {
    setError(errorMessage);
    setIsDataLoaded(false);
  };

  const handleReset = () => {
    setIngestionResult(null);
    setFilename('');
    setIsDataLoaded(false);
    setError('');
  };

  return (
    <main className="min-h-screen flex flex-col">
      {/* Header */}
      <header className={`${styles.header} sticky top-0 z-50`}>
        <div className="px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 h-16">
            <div className="flex min-w-0 items-center gap-3">
              <MarkGithubIcon size={24} className="shrink-0 fill-(--header-fgColor-logo)" />
              <h1 className="truncate text-lg font-semibold tracking-tight text-(--header-fgColor-logo)">
                AI Usage Report Viewer
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-2 print:hidden">
              <Button
                leadingVisual={theme === 'dimmed' ? MoonIcon : SunIcon}
                aria-label="Light / GitHub Dimmed theme"
                aria-pressed={theme === 'dimmed'}
                onClick={() => setTheme(theme === 'dimmed' ? 'light' : 'dimmed')}
              >
                {theme === 'dimmed' ? 'Dimmed' : 'Light'}
              </Button>
              {isDataLoaded && (
                <Button onClick={handleReset}>New Report</Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {isDataLoaded && ingestionResult && !isWarningDismissed && (
        <ReportWarningsBanner
          warnings={ingestionResult.warnings}
          skippedRows={ingestionResult.skippedRows}
          hasUnreadableText={ingestionResult.hasUnreadableText}
          onDismiss={() => setIsWarningDismissed(true)}
        />
      )}

      {/* Content */}
      <div className={isDataLoaded ? 'flex-1 px-6 py-8 pb-12' : 'flex-1 px-4 sm:px-6'}>
        {!isDataLoaded ? (
          <CSVUploader onDataLoad={handleDataLoad} onError={handleError} error={error} />
        ) : ingestionResult ? (
          <ReportErrorBoundary onReset={handleReset}>
            <DataAnalysis ingestionResult={ingestionResult} filename={filename} onReset={handleReset} />
          </ReportErrorBoundary>
        ) : null}
      </div>

      <footer className="space-y-3 pb-8 text-center">
        {!isDataLoaded && (
          <p className="text-xs text-(--fgColor-muted)">
            This app processes your CSV locally in your browser and doesn&apos;t upload it. Questions?{' '}
            <Link
              href="https://github.com/asizikov-demos/copilot-premium-requests-report-viewer/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              Create an issue
            </Link>
          </p>
        )}
        <p className="text-xs text-(--fgColor-muted)">
          &copy;{' '}
          <Link
            href="https://github.com/asizikov"
            target="_blank"
            rel="noopener noreferrer"
          >
            Anton Sizikov
          </Link>
          {' '}&mdash; Solutions Engineer @ GitHub
        </p>
      </footer>
    </main>
  );
}
