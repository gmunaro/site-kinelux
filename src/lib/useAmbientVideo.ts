import { useEffect, useState, type RefObject } from 'react';
import { useReducedMotion } from 'motion/react';

/** Whether muted decorative video may play on its own (no reduced motion, no data saver). */
export function useAmbientVideo(): boolean {
  const reducedMotion = useReducedMotion();
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !reducedMotion && !connection?.saveData;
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
