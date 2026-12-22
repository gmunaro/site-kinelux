import type { ReplayEvent } from '../../lib/replay';

/** What the visitor's screen looked like at one moment. */
export interface ReplayMoment {
  width: number;
  height: number;
  path: string;
  scroll: number;
  /** Page coordinates. Null while there is no mouse, as on a touch screen */
  pointer: { x: number; y: number } | null;
  clicks: Array<{ x: number; y: number; at: number; touch: boolean }>;
  film: { title: string; status: 'playing' | 'paused' } | null;
  briefing: boolean;
  hidden: boolean;
}

/** How long a click stays on screen, in milliseconds of the visit */
const CLICK_MS = 700;
/** Longer than this without any event counts as idle */
const IDLE_MS = 2500;

export function replayMomentAt(events: readonly ReplayEvent[], time: number): ReplayMoment {
  const moment: ReplayMoment = {
    width: 1440,
    height: 900,
    path: '/',
    scroll: 0,
    pointer: null,
    clicks: [],
    film: null,
    briefing: false,
    hidden: false,
  };
  for (const event of events) {
    if (event[0] > time) break;
    switch (event[1]) {
      case 'v':
        moment.width = event[2];
        moment.height = event[3];
        break;
      case 'r':
        // A route is only recorded on a visible page, and a reload closes whatever was open
        Object.assign(moment, {
          path: event[2],
          scroll: 0,
          film: null,
          briefing: false,
          hidden: false,
        });
        break;
      case 's':
        moment.scroll = event[2];
        break;
      case 'm':
        moment.pointer = { x: event[2], y: event[3] };
        break;
      case 'c':
        if (time - event[0] < CLICK_MS) {
          moment.clicks.push({ x: event[2], y: event[3], at: event[0], touch: event[4] === 1 });
        }
        break;
      case 'f':
        if (event[2] === 'open') moment.film = { title: event[3], status: 'playing' };
        else if (event[2] === 'close') moment.film = null;
        else if (moment.film) {
          moment.film = {
            title: moment.film.title,
            status: event[2] === 'play' ? 'playing' : 'paused',
          };
        }
        break;
      case 'b':
        if (event[2] === 'open') moment.briefing = true;
        if (event[2] === 'close') moment.briefing = false;
        break;
      case 'h':
        moment.hidden = event[2] === 1;
        break;
    }
  }
  return moment;
}

/** Where to jump when nothing happens for a while after `time`; otherwise `time` itself. */
export function skipIdle(events: readonly ReplayEvent[], time: number): number {
  let previous = 0;
  for (const [at] of events) {
    if (at > time) {
      const idle = at - previous > IDLE_MS && time - previous > CLICK_MS;
      return idle ? Math.max(time, at - 300) : time;
    }
    previous = at;
  }
  return time;
}

export interface ReplayMark {
  at: number;
  label: string;
  /** Clicks only appear on the bar; the rest is also listed below the player */
  minor: boolean;
}

const BRIEFING_LABELS = {
  open: 'Abriu o pedido de orçamento',
  close: 'Fechou o pedido de orçamento',
  send: 'Enviou o pedido de orçamento',
  copy: 'Copiou o pedido de orçamento',
} as const;

export function replayMarks(events: readonly ReplayEvent[]): ReplayMark[] {
  return events.flatMap((event, index): ReplayMark[] => {
    const at = event[0];
    switch (event[1]) {
      case 'r':
        return [{ at, label: `Abriu ${event[2]}`, minor: false }];
      case 'c':
        return [{ at, label: event[4] ? 'Tocou na tela' : 'Clicou', minor: true }];
      case 'f':
        if (event[2] === 'open') return [{ at, label: `Filme: ${event[3]}`, minor: false }];
        if (event[2] === 'end') return [{ at, label: 'Viu o filme até o fim', minor: false }];
        if (event[2] === 'close') return [{ at, label: 'Fechou o filme', minor: false }];
        return [];
      case 'b':
        return [{ at, label: BRIEFING_LABELS[event[2]], minor: false }];
      case 'h':
        // Leaving one page of the site for another also hides it for an instant
        return event[2] && events[index + 1]?.[1] !== 'v'
          ? [
              {
                at,
                label: index === events.length - 1 ? 'Saiu do site' : 'Foi para outra aba',
                minor: false,
              },
            ]
          : [];
      default:
        return [];
    }
  });
}

export function replayClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
