'use client';

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';

import { describeFocus } from './focus';
import { ReportHistory, createMemoryHost, type DetailKind, type NavigationSnapshot, type ReportEntryViewState } from './reportHistory';
import type { ReportRoute, ViewKey } from './routes';

const ReportHistoryContext = createContext<ReportHistory | null>(null);

export const ReportHistoryProvider = ReportHistoryContext.Provider;

/** The browser's history in the page, or an in-memory one during prerendering. */
export function useBrowserReportHistory(): ReportHistory {
  const [history] = useState(() => new ReportHistory(typeof window === 'undefined' ? createMemoryHost() : window));
  useEffect(() => history.start(), [history]);
  return history;
}

/** The surrounding history, or an in-memory one showing a report (components rendered on their own). */
export function useReportHistory(): ReportHistory {
  const outer = useContext(ReportHistoryContext);
  const [standalone] = useState(() => {
    if (outer) return null;
    const history = new ReportHistory(createMemoryHost());
    history.start();
    history.openReport(1, { replace: true });
    return history;
  });
  return outer ?? standalone!;
}

export function useNavigationSnapshot(history: ReportHistory): NavigationSnapshot {
  return useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
}

export function useReportRoute(): { route: ReportRoute; history: ReportHistory } {
  const history = useReportHistory();
  return { route: useNavigationSnapshot(history).route, history };
}

/** Keep a list's presentation state in memory when its user detail page unmounts it. */
export function useReportEntryViewState<K extends keyof ReportEntryViewState>(key: K, initial: ReportEntryViewState[K]) {
  const history = useReportHistory();
  const { entry } = useNavigationSnapshot(history);
  const read = () => history.getEntryViewState(entry, key) ?? initial;
  const value = useSyncExternalStore(history.subscribe, read, read);
  const setValue = (next: ReportEntryViewState[K]) => history.setEntryViewState(entry, key, next);
  return [value, setValue] as const;
}

interface DetailSelection {
  /** Name of the open user, organization or cost center; null on the list. */
  selected: string | null;
  parentView?: ViewKey;
  open: (key: string) => void;
  close: () => void;
}

function useOpenReportDetail(history: ReportHistory, view: ViewKey, kind: DetailKind): (key: string) => void {
  return useCallback((key: string) => {
    history.navigate({ view, detail: history.detailToken(kind, key) }, { parent: true, opener: describeFocus() });
  }, [history, kind, view]);
}

export function useOpenUserDetail(): (key: string) => void {
  const history = useReportHistory();
  return useOpenReportDetail(history, 'users', 'user');
}

/** A list page whose rows open detail pages, each with its own history entry. */
export function useDetailSelection(view: ViewKey, kind: DetailKind): DetailSelection {
  const history = useReportHistory();
  const { route, entry } = useNavigationSnapshot(history);
  const detail = route.view === view ? route.detail : null;
  const selected = history.resolveDetail(kind, detail);
  const isUnknown = detail !== null && selected === null;

  useEffect(() => {
    if (isUnknown) history.navigate({ view, detail: null }, { replace: true });
  }, [history, isUnknown, view]);

  const open = useOpenReportDetail(history, view, kind);
  const close = useCallback(() => history.closeDetail(), [history]);

  return { selected, parentView: selected === null ? undefined : history.parentView(entry), open, close };
}
