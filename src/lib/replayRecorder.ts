import {
  isReplayFrame,
  isReplayPath,
  REPLAY_MAX_CHUNK_BYTES,
  REPLAY_MAX_MS,
  REPLAY_MAX_VISIT_BYTES,
  type ReplayBriefingAction,
  type ReplayEvent,
} from './replay';
import { detectLocaleFromPath, stripBasePath } from './router';

const STATE_KEY = 'kinelux_replay_v1';
const SAMPLE_MS = 100;
const FLUSH_MS = 10_000;
/** Sends early so a chunk stays well under the limit */
const EARLY_FLUSH_BYTES = REPLAY_MAX_CHUNK_BYTES / 2;

export interface ReplayRecorderOptions {
  endpoint: string;
  sessionId: string;
  visitorId: string;
  /** Checked before every send, so turning metrics off in another tab also stops this one */
  isAllowed: () => boolean;
}

interface VisitState {
  sessionId: string;
  startedAt: number;
  seq: number;
  bytes: number;
}

interface Recorder {
  sessionId: string;
  note: (event: 'film' | ReplayBriefingAction, title: string) => void;
  stop: () => void;
}

let recorder: Recorder | null = null;

/** Kept in sessionStorage so a reload continues the same visit instead of starting over. */
function loadState(sessionId: string): VisitState {
  try {
    const raw = window.sessionStorage.getItem(STATE_KEY);
    const saved = raw ? (JSON.parse(raw) as VisitState) : null;
    if (saved?.sessionId === sessionId && Number.isFinite(saved.startedAt)) return saved;
  } catch {
    // start a new one
  }
  return { sessionId, startedAt: Date.now(), seq: 0, bytes: 0 };
}

/** The film player. Silent loops, in the page or in the packshot dialog, are aria-hidden decoration. */
const FILM_VIDEO = '[role="dialog"] video:not([aria-hidden])';

/** Forms are left out entirely: even the pointer trail would tell which option was picked. */
function isPrivateTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('form, input, textarea, select, [contenteditable]')) return true;
  return Boolean(target.closest('[role="dialog"]')?.querySelector('form'));
}

/** Starts recording this visit. Calling it again during the same visit does nothing. */
export function startReplay(options: ReplayRecorderOptions): void {
  if (typeof window === 'undefined' || isReplayFrame()) return;
  if (recorder?.sessionId === options.sessionId) return;
  stopReplay();

  const state = loadState(options.sessionId);
  let buffer: ReplayEvent[] = [];
  let bufferBytes = 0;
  let timer = 0;
  let lastFlush = Date.now();
  let route = '';
  let lastScroll = -1;
  let pointer: { x: number; y: number } | null = null;
  let lastPointer = '';
  let touch = false;
  let viewport = '';
  // The site only reports that these opened. They count as closed once they leave the page
  const dialogs = {
    film: { selector: `${FILM_VIDEO}, [role="dialog"] iframe`, open: false, seen: false },
    briefing: { selector: '[role="dialog"] form', open: false, seen: false },
  };
  let finished = false;
  const listeners = new AbortController();

  const elapsed = () => Date.now() - state.startedAt;
  const pageX = (clientX: number) => Math.max(0, Math.round(clientX));
  const pageY = (clientY: number) => Math.max(0, Math.round(clientY + window.scrollY));

  const push = (event: ReplayEvent) => {
    if (finished) return;
    buffer.push(event);
    bufferBytes += JSON.stringify(event).length + 1;
  };

  const stop = () => {
    finished = true;
    buffer = [];
    window.clearInterval(timer);
    listeners.abort();
  };

  const flush = () => {
    lastFlush = Date.now();
    if (!options.isAllowed()) {
      stop();
      return;
    }
    if (buffer.length === 0) return;
    const body = JSON.stringify({
      sessionId: options.sessionId,
      visitorId: options.visitorId,
      seq: state.seq,
      events: buffer,
    });
    const size = new TextEncoder().encode(body).byteLength;
    if (size > REPLAY_MAX_CHUNK_BYTES || state.bytes + size > REPLAY_MAX_VISIT_BYTES) {
      stop();
      return;
    }
    const sent = navigator.sendBeacon(
      options.endpoint,
      new Blob([body], { type: 'text/plain;charset=UTF-8' }),
    );
    // The browser refuses when too much is in flight: keep the events for the next try
    if (!sent) return;
    state.seq += 1;
    state.bytes += size;
    buffer = [];
    bufferBytes = 0;
    try {
      window.sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      stop();
    }
  };

  /** Records whatever changed since the last sample. Returns false where nothing may be recorded. */
  const sample = (): boolean => {
    if (finished) return false;
    const now = elapsed();
    if (now > REPLAY_MAX_MS) {
      flush();
      stop();
      return false;
    }
    const path = stripBasePath(window.location.pathname);
    if (!isReplayPath(path)) {
      pointer = null;
      route = '';
      return false;
    }
    const lang = detectLocaleFromPath(path, '') ?? 'pt';
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width > 0 && height > 0 && `${width}x${height}${lang}` !== viewport) {
      viewport = `${width}x${height}${lang}`;
      push([now, 'v', width, height, lang]);
    }
    if (path !== route) {
      route = path;
      lastScroll = -1;
      push([now, 'r', path]);
    }
    const scroll = Math.max(0, Math.round(window.scrollY));
    if (scroll !== lastScroll) {
      lastScroll = scroll;
      push([now, 's', scroll]);
    }
    if (pointer) {
      const x = pageX(pointer.x);
      const y = pageY(pointer.y);
      if (`${x},${y}` !== lastPointer) {
        lastPointer = `${x},${y}`;
        push([now, 'm', x, y]);
      }
    }
    for (const name of ['film', 'briefing'] as const) {
      const dialog = dialogs[name];
      if (!dialog.open) continue;
      if (document.querySelector(dialog.selector)) {
        dialog.seen = true;
      } else if (dialog.seen) {
        dialog.open = false;
        push(name === 'film' ? [now, 'f', 'close', ''] : [now, 'b', 'close']);
      }
    }
    return true;
  };

  const tick = () => {
    sample();
    if (Date.now() - lastFlush >= FLUSH_MS || bufferBytes >= EARLY_FLUSH_BYTES) flush();
  };
  const run = () => {
    window.clearInterval(timer);
    if (!finished) timer = window.setInterval(tick, SAMPLE_MS);
  };

  const onPointer = (event: PointerEvent) => {
    touch = event.pointerType === 'touch';
    pointer =
      touch || isPrivateTarget(event.target) ? null : { x: event.clientX, y: event.clientY };
  };
  const onClick = (event: MouseEvent) => {
    // detail 0 is a click made with the keyboard: it has no position
    if (event.detail === 0 || isPrivateTarget(event.target) || !sample()) return;
    push([elapsed(), 'c', pageX(event.clientX), pageY(event.clientY), touch ? 1 : 0]);
  };
  const onMedia = (event: Event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || !video.matches(FILM_VIDEO)) return;
    if (!sample()) return;
    const action = event.type === 'play' ? 'play' : event.type === 'pause' ? 'pause' : 'end';
    push([elapsed(), 'f', action, '']);
  };
  const onVisibility = () => {
    if (document.hidden) {
      window.clearInterval(timer);
      if (sample()) push([elapsed(), 'h', 1]);
      flush();
    } else {
      if (sample()) push([elapsed(), 'h', 0]);
      run();
    }
  };
  const onPageHide = () => {
    if (!document.hidden) sample();
    flush();
  };

  recorder = {
    sessionId: options.sessionId,
    note: (event, title) => {
      // Sampled first, so the page and the screen are always known before the action
      if (!sample()) return;
      if (event === 'film') {
        Object.assign(dialogs.film, { open: true, seen: false });
        push([elapsed(), 'f', 'open', title.slice(0, 120)]);
        return;
      }
      if (event === 'open') Object.assign(dialogs.briefing, { open: true, seen: false });
      push([elapsed(), 'b', event]);
    },
    stop,
  };

  try {
    window.sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Without sessionStorage every page load would look like a new visit
    stop();
    return;
  }

  const passive = { passive: true, capture: true, signal: listeners.signal } as const;
  document.addEventListener('pointermove', onPointer, passive);
  document.addEventListener('pointerdown', onPointer, passive);
  document.addEventListener('click', onClick, passive);
  for (const type of ['play', 'pause', 'ended']) document.addEventListener(type, onMedia, passive);
  document.addEventListener('visibilitychange', onVisibility, { signal: listeners.signal });
  window.addEventListener('pagehide', onPageHide, { signal: listeners.signal });
  if (!document.hidden) {
    sample();
    run();
  }
}

/** Marks a film or quote form action in the running recording, if there is one. */
export function noteReplay(event: 'film' | ReplayBriefingAction, title = ''): void {
  recorder?.note(event, title);
}

/** Stops recording and throws away whatever was not sent yet. */
export function stopReplay(): void {
  recorder?.stop();
}

/** Stops and forgets the visit: used when the visitor turns metrics off. */
export function forgetReplay(): void {
  stopReplay();
  recorder = null;
  try {
    window.sessionStorage.removeItem(STATE_KEY);
  } catch {
    // ignore
  }
}
