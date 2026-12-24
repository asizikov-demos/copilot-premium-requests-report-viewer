'use client';

import { useEffect, useId, useRef } from 'react';
import { Banner, Button } from '@primer/react';
import { catchError, type ErrorInfo } from 'next/error';

import { DownloadErrorBanner } from '@/components/analysis/ViewBoundary';
import { ModuleDownloadError } from '@/navigation/lazyComponent';

function RenderErrorBanner({ onReset }: { onReset: () => void }) {
  const bannerRef = useRef<HTMLElement>(null);
  const descriptionId = useId();

  useEffect(() => {
    bannerRef.current?.focus();
  }, []);

  return (
    <Banner
      className="mx-auto max-w-2xl"
      variant="critical"
      title="Could not display this report"
      aria-describedby={descriptionId}
      ref={bannerRef}
      tabIndex={-1}
    >
      <Banner.Description id={descriptionId}>Try uploading the report again or choose another CSV file.</Banner.Description>
      <div className="mt-3">
        <Button onClick={onReset}>Back to uploader</Button>
      </div>
    </Banner>
  );
}

function ReportErrorFallback({ onReset }: { onReset: () => void }, { error, reset }: ErrorInfo) {
  if (error instanceof ModuleDownloadError) {
    return (
      <DownloadErrorBanner error={error} title="Could not load the report viewer" onRetry={reset}>
        <Button onClick={onReset}>Back to uploader</Button>
      </DownloadErrorBanner>
    );
  }
  return <RenderErrorBanner onReset={onReset} />;
}

export const ReportErrorBoundary = catchError(ReportErrorFallback);
