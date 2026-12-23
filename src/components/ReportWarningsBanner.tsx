'use client';

import { useLayoutEffect, useRef } from 'react';
import { Banner } from '@primer/react';

const HEIGHT_VARIABLE = '--report-warning-banner-height';

interface ReportWarningsBannerProps {
  warnings: readonly string[];
  onDismiss: () => void;
}

// Warnings cover skipped rows, kept rows with bad token counts and aggregator errors,
// so their count is not a skipped-row count and is deliberately not shown.
export function ReportWarningsBanner({ warnings, onDismiss }: ReportWarningsBannerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasWarnings = warnings.length > 0;

  // The banner sticks under the header, so the report's sticky info bar and fixed
  // sidebar offset themselves by its height.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const root = document.documentElement;
    const update = () => root.style.setProperty(HEIGHT_VARIABLE, `${container.offsetHeight}px`);
    update();

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(container);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(HEIGHT_VARIABLE);
    };
  }, [hasWarnings]);

  if (!hasWarnings) {
    return null;
  }

  return (
    <div ref={containerRef} role="alert" className="sticky top-16 z-46 bg-(--bgColor-default) print:static">
      <Banner
        variant="warning"
        layout="compact"
        flush
        title="Some report data could not be read"
        hideTitle
        description="There were problems reading some of the data in this report. Totals may be incomplete."
        onDismiss={onDismiss}
      />
    </div>
  );
}
