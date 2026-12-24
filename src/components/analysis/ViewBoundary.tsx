'use client';

import { Suspense, useEffect, useId, useRef } from 'react';
import { Banner, Button } from '@primer/react';
import { catchError, type ErrorInfo } from 'next/error';

import { ModuleDownloadError } from '@/navigation/lazyComponent';

import { DelayedLoading } from '../primitives/DelayedLoading';

interface DownloadErrorProps {
  error: ModuleDownloadError;
  title: string;
  onRetry: () => void;
  children?: React.ReactNode;
}

/** Shown when part of the app could not be downloaded. The report stays in memory. */
export function DownloadErrorBanner({ error, title, onRetry, children }: DownloadErrorProps) {
  const bannerRef = useRef<HTMLElement>(null);
  const descriptionId = useId();

  useEffect(() => {
    error.release();
    bannerRef.current?.focus();
  }, [error]);

  return (
    <Banner
      ref={bannerRef}
      tabIndex={-1}
      variant="critical"
      title={title}
      aria-describedby={descriptionId}
      className="mx-auto max-w-2xl"
    >
      <Banner.Description id={descriptionId}>
        Check your connection and try again. If the app was just updated, this page needs a reload to
        get the new version; reloading closes the report, so upload it again afterwards.
      </Banner.Description>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onRetry}>Try again</Button>
        {children}
      </div>
    </Banner>
  );
}

function ViewErrorFallback({ label }: { label: string }, { error, reset }: ErrorInfo) {
  // Other errors belong to the report's error boundary.
  if (!(error instanceof ModuleDownloadError)) throw error;
  return <DownloadErrorBanner error={error} title={`Could not load ${label}`} onRetry={reset} />;
}

const ViewErrorBoundary = catchError(ViewErrorFallback);

/** Loading and download-failure states for one lazily loaded report section. */
export function ViewBoundary({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ViewErrorBoundary label={label}>
      <Suspense fallback={<DelayedLoading label={label} />}>{children}</Suspense>
    </ViewErrorBoundary>
  );
}
