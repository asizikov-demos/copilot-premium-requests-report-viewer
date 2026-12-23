'use client';

import { useLayoutEffect, useRef } from 'react';
import { Banner } from '@primer/react';

import { SKIPPED_ROW_LABELS, UNREADABLE_TEXT_WARNING } from '@/utils/ingestion/diagnostics';
import type { IngestionResult, SkippedRowReason } from '@/utils/ingestion/types';

const HEIGHT_VARIABLE = '--report-warning-banner-height';

interface ReportWarningsBannerProps {
  warnings: readonly string[];
  skippedRows: IngestionResult['skippedRows'];
  hasUnreadableText?: boolean;
  onDismiss: () => void;
}

export function ReportWarningsBanner({ warnings, skippedRows, hasUnreadableText, onDismiss }: ReportWarningsBannerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  let skippedCount = 0;
  const reasons = (Object.keys(SKIPPED_ROW_LABELS) as SkippedRowReason[]).flatMap(reason => {
    const count = skippedRows?.[reason] ?? 0;
    skippedCount += count;
    return count > 0 ? `${SKIPPED_ROW_LABELS[reason]}: ${count.toLocaleString()}` : [];
  });
  const otherWarningCount = hasUnreadableText
    ? warnings.filter(warning => warning !== UNREADABLE_TEXT_WARNING).length
    : warnings.length;
  const hasDataWarnings = skippedCount > 0 || otherWarningCount > 0;
  const hasWarnings = hasDataWarnings || hasUnreadableText;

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

  const summary = skippedCount
    ? `Skipped ${skippedCount.toLocaleString()} ${skippedCount === 1 ? 'row' : 'rows'} (${reasons.join('; ')}).`
    : 'Some report values could not be used.';
  const detail = skippedRows?.invalidQuantity
    ? '; use decimals without thousands separators'
    : skippedCount && otherWarningCount > reasons.length
      ? '; other data issues were also found'
      : '';

  return (
    <div ref={containerRef} role="alert" className="sticky top-16 z-46 bg-(--bgColor-default) print:static">
      <Banner
        variant="warning"
        layout="compact"
        flush
        title="Some report data could not be read"
        hideTitle
        description={[
          hasDataWarnings && `${summary} Totals may be incomplete${detail}.`,
          hasUnreadableText && UNREADABLE_TEXT_WARNING,
        ].filter(Boolean).join(' ')}
        onDismiss={onDismiss}
      />
    </div>
  );
}
