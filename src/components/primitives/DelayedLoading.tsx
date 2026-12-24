'use client';

import { useEffect, useState } from 'react';
import { Spinner } from '@primer/react';

const SHOW_AFTER_MS = 400;

/**
 * Suspense fallback. Stays blank for fast downloads so nothing flashes, then shows and
 * announces a spinner with text.
 */
export function DelayedLoading({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div role="status" className="flex min-h-48 items-center justify-center gap-3 text-sm text-(--fgColor-muted)">
      {visible && (
        <>
          <Spinner size="medium" srText={null} className="text-(--fgColor-accent)" />
          <span>Loading {label}&hellip;</span>
        </>
      )}
    </div>
  );
}
