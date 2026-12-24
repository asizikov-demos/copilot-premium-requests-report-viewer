/**
 * Remembers the control that opened a page so focus can return to it on Back, even though
 * the list re-renders and the original element no longer exists. Descriptions stay in memory.
 */

const CONTENT_SELECTOR = '[data-report-content]';

interface FocusDescription {
  tag: string;
  text: string;
  index: number;
}

function matches(root: Element, tag: string, text: string): Element[] {
  return Array.from(root.querySelectorAll(tag)).filter(element => element.textContent?.trim() === text);
}

export function describeFocus(): FocusDescription | undefined {
  if (typeof document === 'undefined') return undefined;
  const active = document.activeElement;
  const root = active?.closest(CONTENT_SELECTOR);
  if (!active || !root) return undefined;
  const tag = active.tagName.toLowerCase();
  const text = active.textContent?.trim() ?? '';
  return { tag, text, index: matches(root, tag, text).indexOf(active) };
}

export function restoreFocus(root: HTMLElement, description: unknown): boolean {
  if (typeof description !== 'object' || description === null) return false;
  const { tag, text, index } = description as FocusDescription;
  const target = matches(root, tag, text)[index];
  if (!(target instanceof HTMLElement)) return false;
  target.focus({ preventScroll: true });
  return document.activeElement === target;
}

/** True when nothing useful has focus, e.g. the control that was clicked has been removed. */
export function isFocusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}
