'use client';

import { useEffect, useId, useRef } from 'react';
import { Banner, Button } from '@primer/react';
import { catchError } from 'next/error';

function ReportErrorFallback({ onReset }: { onReset: () => void }) {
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

export const ReportErrorBoundary = catchError(ReportErrorFallback);
