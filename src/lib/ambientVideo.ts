import { useEffect, useState, type RefObject } from 'react';

/**
 * Keeps a muted decorative video playing until the returned cleanup runs, which pauses it.
 * It starts again when the browser stops it on its own (screen lock, tab switch, end of a loop
 * in WebKit) and, when the browser refuses to start (iPhone in Low Power Mode), on the visitor's
 * next touch or key.
 */
export function playMuted(video: HTMLVideoElement): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  let timer = 0;
  const play = () => {
    if (video.paused && !document.hidden) video.play().catch(() => {});
  };
  video.muted = true;
  for (const type of ['pointerup', 'keydown', 'visibilitychange']) {
    document.addEventListener(type, play, { signal });
  }
  video.addEventListener(
    'pause',
    () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(play, 100);
    },
    { signal },
  );
  play();
  return () => {
    listeners.abort();
    window.clearTimeout(timer);
    video.pause();
  };
}

/** Shape of the footage, which fills its frame by cropping. */
const FOOTAGE_RATIO = 16 / 9;
/** Physical width up to which the regular 1280 px loop still looks sharp. */
const REGULAR_UP_TO_PX = 1400;

/** Every loop ships in 1280 px and, as `-hd`, in 1920 px. */
export function largeLoopPath(path: string): string {
  return path.replace(/\.mp4$/, '-hd.mp4');
}

/** Whether a loop that covers this box needs its 1920 px version to look sharp on this screen. */
export function needsLargeLoop(box: Element | null): boolean {
  if (!box) return false;
  const width = Math.max(box.clientWidth, box.clientHeight * FOOTAGE_RATIO);
  return width * window.devicePixelRatio > REGULAR_UP_TO_PX;
}

/** True while the element is inside the viewport, grown or shrunk by `rootMargin`. */
export function useInView(ref: RefObject<Element | null>, rootMargin = '0px'): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

/** Live media query. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
