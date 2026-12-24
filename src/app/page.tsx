'use client';

import { Suspense, useEffect, useState } from 'react';
import { MarkGithubIcon, MoonIcon, SunIcon } from '@primer/octicons-react';
import { Button, Link } from '@primer/react';

import { CSVUploader } from '@/components/CSVUploader';
import { ReportDashboard, ReportViews } from '@/components/analysis/reportViews';
import { DelayedLoading } from '@/components/primitives/DelayedLoading';
import { ReportWarningsBanner } from '@/components/ReportWarningsBanner';
import { createReportId } from '@/navigation/reportHistory';
import { ReportHistoryProvider, useBrowserReportHistory, useNavigationSnapshot } from '@/navigation/ReportNavigation';
import { IngestionResult } from '@/utils/ingestion';

import { useAppTheme } from './providers';
import { ReportErrorBoundary } from './ReportErrorBoundary';
import styles from './page.module.css';

interface LoadedReport {
  id: number;
  ingestionResult: IngestionResult;
  filename: string;
}

export default function Home() {
  const { theme, setTheme } = useAppTheme();
  const history = useBrowserReportHistory();
  const snapshot = useNavigationSnapshot(history);
  // The report stays in memory while the uploader shows, so Forward can return to it.
  const [report, setReport] = useState<LoadedReport | null>(null);
  const [error, setError] = useState<string>('');
  const [isWarningDismissed, setIsWarningDismissed] = useState(false);
  const isDataLoaded = report !== null && snapshot.report === report.id;

  useEffect(() => {
    if (snapshot.report === null && snapshot.cause !== 'start') window.scrollTo(0, 0);
  }, [snapshot]);

  // Download the dashboard while the file is being processed.
  const handleProcessingStart = () => {
    void ReportDashboard.preload();
    void ReportViews.overview.preload();
  };

  const handleDataLoad = (ingestionResult: IngestionResult, filename: string) => {
    const id = createReportId();
    setReport({ id, ingestionResult, filename });
    setError('');
    setIsWarningDismissed(false);
    history.openReport(id);
  };

  const handleError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const handleReset = () => {
    setError('');
    history.showUploader();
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

      {isDataLoaded && !isWarningDismissed && (
        <ReportWarningsBanner
          warnings={report.ingestionResult.warnings}
          skippedRows={report.ingestionResult.skippedRows}
          hasUnreadableText={report.ingestionResult.hasUnreadableText}
          onDismiss={() => setIsWarningDismissed(true)}
        />
      )}

      {/* Content */}
      <div className={isDataLoaded ? 'flex-1 px-6 py-8 pb-12' : 'flex-1 px-4 sm:px-6'}>
        {!isDataLoaded ? (
          <CSVUploader onProcessingStart={handleProcessingStart} onDataLoad={handleDataLoad} onError={handleError} error={error} />
        ) : (
          <ReportHistoryProvider value={history}>
            <ReportErrorBoundary key={report.id} onReset={handleReset}>
              <Suspense fallback={<DelayedLoading label="report" />}>
                <ReportDashboard ingestionResult={report.ingestionResult} filename={report.filename} onReset={handleReset} />
              </Suspense>
            </ReportErrorBoundary>
          </ReportHistoryProvider>
        )}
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
