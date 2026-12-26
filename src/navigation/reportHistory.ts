import { OVERVIEW_ROUTE, formatRouteHash, parseRouteHash, sameRoute, type ReportRoute } from './routes';

/**
 * Browser history for the in-memory report. Each entry's address is a hash route such as
 * `#/users/3`, and `history.state` holds only numbers: the report the entry belongs to,
 * an entry number and whether the previous entry is its parent page. Names from the report
 * never reach the URL or `history.state`; detail pages use opaque per-report tokens that
 * map to names in memory.
 */

const STATE_KEY = 'reportViewer';

interface EntryState {
  report: number | null;
  entry: number;
  /** The previous history entry is this entry's parent page, so in-app Back can use `history.back()`. */
  parent: boolean;
}

export type NavigationCause = 'start' | 'push' | 'replace' | 'traverse';

export interface NavigationSnapshot {
  /** Report shown by the current entry; null shows the uploader. */
  report: number | null;
  route: ReportRoute;
  entry: number;
  cause: NavigationCause;
}

/** What the app remembers about an entry while it is not the current one. */
export interface EntryMemory {
  scrollY?: number;
  opener?: unknown;
  parentView?: ReportRoute['view'];
}

interface UserListState {
  query: string;
  page: number;
}

export interface ReportEntryViewState {
  categoryUsers: UserListState;
  billingGroupUsers: UserListState;
  agentShowChart: boolean;
  agentUsersPage: number;
  codeReviewUsersPage: number;
}

export type DetailKind = 'user' | 'organization' | 'costCenter';

interface HistoryLike {
  readonly state: unknown;
  scrollRestoration?: ScrollRestoration;
  pushState(data: unknown, unused: string, url?: string): void;
  replaceState(data: unknown, unused: string, url?: string): void;
  back(): void;
}

/** The parts of `window` the store uses, so tests can supply an in-memory history. */
export interface HistoryHost {
  readonly history: HistoryLike;
  readonly location: { readonly pathname: string; readonly search: string; readonly hash: string };
  readonly scrollY: number;
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

export interface NavigateOptions {
  replace?: boolean;
  /** The current page is the new page's parent, e.g. a list opening one of its rows. */
  parent?: boolean;
  /** Remembered for the current entry, e.g. the control that opened the new page. */
  opener?: unknown;
}

function readEntry(state: unknown): EntryState | null {
  if (typeof state !== 'object' || state === null) return null;
  const value = (state as Record<string, unknown>)[STATE_KEY];
  if (typeof value !== 'object' || value === null) return null;
  const { report, entry, parent } = value as Record<string, unknown>;
  if ((report !== null && typeof report !== 'number') || typeof entry !== 'number') return null;
  return { report, entry, parent: parent === true };
}

/** Random so entries left by an earlier page load never match a report loaded after a reload. */
export function createReportId(): number {
  return Math.floor(Math.random() * 2 ** 31) + 1;
}

export class ReportHistory {
  private snapshot: NavigationSnapshot = { report: null, route: OVERVIEW_ROUTE, entry: 0, cause: 'start' };
  private activeReport: number | null = null;
  private nextEntry = 1;
  private readonly listeners = new Set<() => void>();
  private readonly memory = new Map<number, EntryMemory>();
  private readonly entryViewStates = new Map<number, Partial<ReportEntryViewState>>();
  private readonly detailTokens = new Map<string, string>();
  private readonly detailKeys = new Map<string, { kind: DetailKind; key: string }>();
  /** Next.js keeps its router state in `history.state`; entries must keep it or Back reloads the page. */
  private nextState: Record<string, unknown> = {};

  constructor(private readonly host: HistoryHost) {}

  /** Corrects the current address to the uploader (reports live only in memory) and listens for Back and Forward. */
  start(): () => void {
    this.captureNextState();
    if (this.host.history.scrollRestoration !== undefined) this.host.history.scrollRestoration = 'manual';
    if (this.activeReport === null) this.write('replace', null, OVERVIEW_ROUTE, false, 'start');
    this.host.addEventListener('popstate', this.handlePopState);
    return () => this.host.removeEventListener('popstate', this.handlePopState);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): NavigationSnapshot => this.snapshot;

  /** Shows a newly loaded report. Its tokens replace the previous report's. */
  openReport(report: number, { replace = false }: { replace?: boolean } = {}): void {
    this.activeReport = report;
    this.detailTokens.clear();
    this.detailKeys.clear();
    this.entryViewStates.clear();
    this.write(replace ? 'replace' : 'push', report, OVERVIEW_ROUTE, false);
  }

  /** Adds an uploader entry; the report stays in memory so Back returns to it. */
  showUploader(): void {
    if (this.snapshot.report === null) return;
    this.write('push', null, OVERVIEW_ROUTE, false);
  }

  navigate(route: ReportRoute, { replace = false, parent = false, opener }: NavigateOptions = {}): void {
    const { report } = this.snapshot;
    if (report === null || sameRoute(route, this.snapshot.route)) return;
    if (opener !== undefined && !replace) this.remember(this.snapshot.entry).opener = opener;
    if (parent && !replace && route.view !== this.snapshot.route.view) {
      this.remember(this.nextEntry).parentView = this.snapshot.route.view;
    }
    this.write(replace ? 'replace' : 'push', report, route, parent && !replace);
  }

  parentView(entry: number): ReportRoute['view'] | undefined {
    return this.memory.get(entry)?.parentView;
  }

  getEntryViewState<K extends keyof ReportEntryViewState>(entry: number, key: K): ReportEntryViewState[K] | undefined {
    return this.entryViewStates.get(entry)?.[key];
  }

  setEntryViewState<K extends keyof ReportEntryViewState>(entry: number, key: K, value: ReportEntryViewState[K]): void {
    const state = this.entryViewStates.get(entry) ?? {};
    if (Object.is(state[key], value)) return;
    state[key] = value;
    this.entryViewStates.set(entry, state);
    this.listeners.forEach(listener => listener());
  }

  /** In-app Back from a detail page: returns to the parent's existing entry instead of adding one. */
  closeDetail(): void {
    const { report, route } = this.snapshot;
    if (report === null || route.detail === null) return;
    if (readEntry(this.host.history.state)?.parent) {
      this.host.history.back();
    } else {
      this.write('replace', report, { view: route.view, detail: null }, false);
    }
  }

  /** Opaque URL segment for a name in the current report. */
  detailToken(kind: DetailKind, key: string): string {
    const id = `${kind}\u0000${key}`;
    let token = this.detailTokens.get(id);
    if (token === undefined) {
      token = String(this.detailTokens.size + 1);
      this.detailTokens.set(id, token);
      this.detailKeys.set(token, { kind, key });
    }
    return token;
  }

  resolveDetail(kind: DetailKind, token: string | null): string | null {
    if (token === null) return null;
    const detail = this.detailKeys.get(token);
    return detail?.kind === kind ? detail.key : null;
  }

  remember(entry: number): EntryMemory {
    let memory = this.memory.get(entry);
    if (!memory) {
      memory = {};
      this.memory.set(entry, memory);
    }
    return memory;
  }

  private readonly handlePopState = (): void => {
    this.saveScroll();
    this.captureNextState();
    const state = readEntry(this.host.history.state);
    const route = parseRouteHash(this.host.location.hash);

    if (state) {
      if (state.report === null || state.report !== this.activeReport) {
        // The uploader, or a page of a report that is no longer in memory.
        if (state.report === null && route === null) this.set(null, OVERVIEW_ROUTE, state.entry, 'traverse');
        else this.write('replace', null, OVERVIEW_ROUTE, false, 'traverse');
        return;
      }
      if (route === null) this.write('replace', state.report, OVERVIEW_ROUTE, state.parent, 'traverse');
      else this.set(state.report, route, state.entry, 'traverse');
      return;
    }

    // An address typed or edited by hand.
    if (this.activeReport !== null && route !== null) this.write('replace', this.activeReport, route, false, 'traverse');
    else this.write('replace', null, OVERVIEW_ROUTE, false, 'traverse');
  };

  private write(mode: 'push' | 'replace', report: number | null, route: ReportRoute, parent: boolean, cause: NavigationCause = mode): void {
    if (mode === 'push') this.saveScroll();
    const entry = this.nextEntry++;
    const { pathname, search } = this.host.location;
    const url = report === null ? `${pathname}${search}` : `${pathname}${search}${formatRouteHash(route)}`;
    const data = { ...this.nextState, [STATE_KEY]: { report, entry, parent } satisfies EntryState };
    if (mode === 'push') this.host.history.pushState(data, '', url);
    else this.host.history.replaceState(data, '', url);
    this.set(report, route, entry, cause);
  }

  private set(report: number | null, route: ReportRoute, entry: number, cause: NavigationCause): void {
    this.snapshot = { report, route, entry, cause };
    this.listeners.forEach(listener => listener());
  }

  private saveScroll(): void {
    this.remember(this.snapshot.entry).scrollY = this.host.scrollY;
  }

  private captureNextState(): void {
    const state = this.host.history.state;
    if (typeof state !== 'object' || state === null) return;
    const next = Object.fromEntries(Object.entries(state).filter(([key]) => key.startsWith('__')));
    if (Object.keys(next).length > 0) this.nextState = next;
  }
}

/** An in-memory history for rendering a report without the browser's (tests, embedded use). */
export function createMemoryHost(): HistoryHost {
  const entries: Array<{ state: unknown; hash: string }> = [{ state: null, hash: '' }];
  let index = 0;
  const listeners = new Set<() => void>();
  const hashOf = (url?: string) => (url?.includes('#') ? url.slice(url.indexOf('#')) : '');
  return {
    history: {
      get state() { return entries[index].state; },
      pushState(state, _unused, url) {
        entries.splice(index + 1, entries.length, { state, hash: hashOf(url) });
        index = entries.length - 1;
      },
      replaceState(state, _unused, url) {
        entries[index] = { state, hash: hashOf(url) };
      },
      back() {
        if (index === 0) return;
        index--;
        listeners.forEach(listener => listener());
      },
    },
    location: {
      pathname: '/',
      search: '',
      get hash() { return entries[index].hash; },
    },
    scrollY: 0,
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  };
}
