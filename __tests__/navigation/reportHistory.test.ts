import { ReportHistory, createMemoryHost, type HistoryHost } from '@/navigation/reportHistory';
import { formatRouteHash, parseRouteHash } from '@/navigation/routes';

const NEXT_STATE = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: { tree: ['test'] } };

function traverse(go: () => void): Promise<void> {
  return new Promise(resolve => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    go();
  });
}

function entryState() {
  return (window.history.state as { reportViewer: { report: number | null; entry: number; parent: boolean } }).reportViewer;
}

describe('report routes', () => {
  it('round-trips view and detail addresses', () => {
    expect(formatRouteHash({ view: 'costCenters', detail: '3' })).toBe('#/cost-centers/3');
    expect(parseRouteHash('#/cost-centers/3')).toEqual({ view: 'costCenters', detail: '3' });
    expect(parseRouteHash('#/agent-adoption')).toEqual({ view: 'codingAgent', detail: null });
    expect(parseRouteHash('#/insights/power-users/')).toEqual({ view: 'insights', detail: 'power-users' });
  });

  it('rejects unknown sections and anything that is not an opaque segment', () => {
    expect(parseRouteHash('')).toBeNull();
    expect(parseRouteHash('#/settings')).toBeNull();
    expect(parseRouteHash('#/users/test-user-one%20x')).toBeNull();
    expect(parseRouteHash('#/users/Test-User')).toBeNull();
    expect(parseRouteHash('#/users/1/2')).toBeNull();
  });
});

describe('ReportHistory with the browser history', () => {
  let history: ReportHistory;
  let stop: () => void;

  beforeEach(() => {
    window.history.replaceState(NEXT_STATE, '', '/#/users/4');
    history = new ReportHistory(window);
    stop = history.start();
  });

  afterEach(() => stop());

  it('corrects an address opened without a report to the uploader and keeps the Next.js state', () => {
    expect(window.location.hash).toBe('');
    expect(window.history.state).toMatchObject(NEXT_STATE);
    expect(history.getSnapshot()).toMatchObject({ report: null, cause: 'start' });
  });

  it('keeps names from the report out of the address and history state', () => {
    history.openReport(7);
    const token = history.detailToken('user', 'test-user-one');
    history.navigate({ view: 'users', detail: token }, { parent: true });

    expect(window.location.hash).toBe(`#/users/${token}`);
    expect(JSON.stringify(window.history.state)).not.toContain('test-user-one');
    expect(window.location.href).not.toContain('test-user-one');
    expect(history.resolveDetail('user', token)).toBe('test-user-one');
    expect(history.resolveDetail('organization', token)).toBeNull();
    expect(history.detailToken('user', 'test-user-one')).toBe(token);
  });

  it('moves Back and Forward between the uploader, sections and details', async () => {
    history.openReport(7);
    history.navigate({ view: 'users', detail: null });
    history.navigate({ view: 'users', detail: history.detailToken('user', 'test-user-one') }, { parent: true });

    await traverse(() => window.history.back());
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: 'users', detail: null }, cause: 'traverse' });
    await traverse(() => window.history.back());
    expect(window.location.hash).toBe('#/overview');
    await traverse(() => window.history.back());
    expect(history.getSnapshot()).toMatchObject({ report: null });
    expect(window.location.hash).toBe('');

    await traverse(() => window.history.forward());
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: 'overview', detail: null } });
    expect(window.history.state).toMatchObject(NEXT_STATE);
  });

  it('does not add an entry for the page already shown', () => {
    history.openReport(7);
    const { entry } = history.getSnapshot();
    history.navigate({ view: 'overview', detail: null });
    expect(history.getSnapshot().entry).toBe(entry);
  });

  it('returns from a detail page to the existing list entry', async () => {
    history.openReport(7);
    history.navigate({ view: 'organizations', detail: null });
    const list = history.getSnapshot().entry;
    history.navigate({ view: 'organizations', detail: history.detailToken('organization', 'test-org-one') }, { parent: true });

    await traverse(() => history.closeDetail());
    expect(history.getSnapshot()).toMatchObject({ entry: list, route: { view: 'organizations', detail: null } });

    // Forward reopens the detail; without a parent entry, Back replaces the page instead.
    await traverse(() => window.history.forward());
    history.navigate({ view: 'organizations', detail: '2' }, { replace: true });
    const before = window.history.length;
    history.closeDetail();
    expect(window.history.length).toBe(before);
    expect(window.location.hash).toBe('#/organizations');
  });

  it('never reopens a replaced report from its old entries', async () => {
    history.openReport(7);
    history.navigate({ view: 'insights', detail: null });
    history.showUploader();
    history.openReport(8);

    await traverse(() => window.history.back());
    expect(history.getSnapshot().report).toBeNull();
    await traverse(() => window.history.back());
    expect(history.getSnapshot().report).toBeNull();
    expect(window.location.hash).toBe('');
    expect(entryState().report).toBeNull();
  });

  it('follows an address edited by hand while a report is open', async () => {
    history.openReport(7);
    await traverse(() => { window.location.hash = '#/models'; });
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: 'modelTrends', detail: null } });
    expect(entryState().report).toBe(7);

    await traverse(() => { window.location.hash = '#/unknown'; });
    expect(history.getSnapshot().report).toBeNull();
    expect(window.location.hash).toBe('');
  });
});

describe('ReportHistory memory', () => {
  it('remembers the scroll position and opener of the entry being left', () => {
    const host = createMemoryHost();
    let scrollY = 0;
    const scrolledHost: HistoryHost = { ...host, history: host.history, location: host.location, get scrollY() { return scrollY; } };
    const history = new ReportHistory(scrolledHost);
    history.start();
    history.openReport(1);
    const list = history.getSnapshot().entry;
    scrollY = 640;
    history.navigate({ view: 'users', detail: '1' }, { parent: true, opener: 'opener' });

    expect(history.remember(list)).toEqual({ scrollY: 640, opener: 'opener' });
    history.closeDetail();
    expect(history.getSnapshot()).toMatchObject({ entry: list, cause: 'traverse' });
  });
});
