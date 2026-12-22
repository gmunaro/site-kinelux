import { flushSync } from 'react-dom';

const FRAME_NAME = 'film-frame';

function visibleFrame(slug: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-film-frame="${slug}"]`)) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) return el;
  }
  return null;
}

/**
 * Runs a state change as a page transition. `settle` runs once the new page is in the DOM, before
 * it is painted (scroll position, focus). With a `slug`, the on-screen frame of that film
 * (`data-film-frame`) morphs into its frame on the next page. Browsers without View Transitions
 * and visitors with reduced motion get the plain change.
 */
export function runTransition(commit: () => void, settle?: () => void, slug?: string): void {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    flushSync(commit);
    settle?.();
    return;
  }

  const from = slug ? visibleFrame(slug) : null;
  let to: HTMLElement | null = null;
  if (from) from.style.viewTransitionName = FRAME_NAME;

  const transition = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = '';
    flushSync(commit);
    settle?.();
    to = slug ? visibleFrame(slug) : null;
    if (to) to.style.viewTransitionName = FRAME_NAME;
  });

  // The browser hands clicks made during the animation to the root element: cut to the end and
  // pass the click on, so a quick second click is never lost. The second half of a double click
  // is not a new choice: it would press whatever took the place of the card
  const passClick = (event: MouseEvent) => {
    if (event.target !== document.documentElement || event.detail > 1) return;
    transition.skipTransition();
    void transition.finished.then(() => {
      document
        .elementFromPoint(event.clientX, event.clientY)
        ?.dispatchEvent(new MouseEvent('click', event));
    });
  };
  document.addEventListener('click', passClick);

  // `ready` rejects when the browser skips the animation (hidden tab, a newer transition)
  transition.ready.catch(() => {});
  void transition.finished.finally(() => {
    document.removeEventListener('click', passClick);
    if (to) to.style.viewTransitionName = '';
  });
}
