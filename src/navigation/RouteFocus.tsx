'use client';

import { useEffect, type RefObject } from 'react';

import { isFocusLost, restoreFocus } from './focus';
import type { NavigationSnapshot, ReportHistory } from './reportHistory';

interface RouteFocusProps {
  contentRef: RefObject<HTMLElement | null>;
  snapshot: NavigationSnapshot;
  history: ReportHistory;
}

/**
 * Moves focus and scroll after a page change. Render it after the page content so it runs
 * once that content has committed and after any focus the page manages itself.
 *
 * - New page: scroll to the top. If the clicked control disappeared, focus the content region;
 *   focus stays on the sidebar after choosing a section there.
 * - Back or Forward: restore the entry's scroll position and return focus to the control that
 *   opened the next page, or to the content region.
 */
export function RouteFocus({ contentRef, snapshot, history }: RouteFocusProps) {
  const { entry, cause } = snapshot;

  useEffect(() => {
    const content = contentRef.current;
    if (cause === 'start' || !content) return;
    const memory = history.remember(entry);
    const focusInContent = content.contains(document.activeElement) && document.activeElement !== content;

    if (cause === 'traverse') {
      if (!focusInContent && !restoreFocus(content, memory.opener) && isFocusLost()) {
        content.focus({ preventScroll: true });
      }
      window.scrollTo(0, memory.scrollY ?? 0);
      return;
    }

    if (isFocusLost()) content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [cause, contentRef, entry, history]);

  return null;
}
