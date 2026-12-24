'use client';

import { use, type ComponentType } from 'react';

/** A part of the app could not be downloaded, e.g. after a deployment replaced its files. */
export class ModuleDownloadError extends Error {
  constructor(cause: unknown, private readonly onRelease: () => void) {
    super('Could not download part of the app', { cause });
    this.name = 'ModuleDownloadError';
  }

  /**
   * Lets the next render download again. Call it once the error is on screen: React renders
   * again right after an error, and retrying then would start a new download each time.
   */
  release(): void {
    this.onRelease();
  }
}

type Settled<T> = { status?: 'fulfilled'; value?: T } | { status: 'rejected'; reason: unknown };
type TrackedPromise<T> = Promise<T> & Settled<T>;

export interface LazyComponent<P> {
  (props: P): React.ReactNode;
  /** Starts the download; resolves when it finishes, even if it fails. */
  preload: () => Promise<void>;
}

/**
 * Like `React.lazy`, but a failed download is retried the next time the component renders
 * (`React.lazy` and `next/dynamic` keep the failure). Render it inside `<Suspense>` and an
 * error boundary that resets on `ModuleDownloadError`. Once preloaded it renders without
 * suspending.
 */
export function lazyComponent<P extends object>(load: () => Promise<ComponentType<P>>): LazyComponent<P> {
  let pending: TrackedPromise<ComponentType<P>> | null = null;

  const get = (): TrackedPromise<ComponentType<P>> => {
    if (!pending) {
      // React's `use` reads a settled promise synchronously from these fields.
      const promise: TrackedPromise<ComponentType<P>> = load().then(
        component => Object.assign(promise, { status: 'fulfilled', value: component }).value as ComponentType<P>,
        error => {
          const reason = new ModuleDownloadError(error, () => forget(promise));
          Object.assign(promise, { status: 'rejected', reason });
          throw reason;
        },
      );
      pending = promise;
    }
    return pending;
  };

  const forget = (promise: TrackedPromise<ComponentType<P>>) => {
    if (pending === promise) pending = null;
  };

  function Lazy(props: P) {
    const promise = get();
    if (promise.status === 'rejected') throw promise.reason;
    const Component = use(promise as Promise<ComponentType<P>>);
    return <Component {...props} />;
  }
  // A failed background download has no error on screen, so the next render tries again.
  Lazy.preload = () => {
    const promise = get();
    return promise.then(() => undefined, () => forget(promise));
  };
  return Lazy;
}

/** Runs `task` when the browser is idle (or soon, where idle callbacks are unsupported). */
export function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 5000 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(task, 200);
  return () => window.clearTimeout(handle);
}
