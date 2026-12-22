import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replayMarks, replayMomentAt, skipIdle } from '../../components/admin/replayTimeline';
import { parseReplayEvents, REPLAY_FRAME_NAME, type ReplayEvent } from '../replay';
import { forgetReplay, noteReplay, startReplay } from '../replayRecorder';

interface Beacon {
  url: string;
  body: string;
}

let beacons: Beacon[] = [];
const OriginalBlob = globalThis.Blob;

beforeEach(() => {
  beacons = [];
  vi.useFakeTimers();
  // jsdom has no sendBeacon, and its Blob cannot be read back synchronously
  vi.stubGlobal(
    'Blob',
    class extends OriginalBlob {
      readonly source: string;
      constructor(parts: string[], options?: BlobPropertyBag) {
        super(parts, options);
        this.source = parts.join('');
      }
    },
  );
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (url: string, blob: Blob & { source: string }) => {
      beacons.push({ url, body: blob.source });
      return true;
    },
  });
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  forgetReplay();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
  document.body.innerHTML = '';
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.name = '';
});

const record = (isAllowed = () => true) =>
  startReplay({
    endpoint: 'https://api.example/api/replay',
    sessionId: 'ses_test',
    visitorId: 'vis_test',
    isAllowed,
  });

const sentEvents = () =>
  beacons
    .filter((beacon) => beacon.url.endsWith('/api/replay'))
    .flatMap((beacon) => (JSON.parse(beacon.body) as { events: ReplayEvent[] }).events);

const mouse = (type: string, target: Element, clientX: number, clientY: number) =>
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, clientX, clientY, detail: type === 'click' ? 1 : 0 }),
  );

describe('visit recorder', () => {
  it('records screen, route, pointer and clicks, and sends blocks the Worker accepts', () => {
    document.body.innerHTML = '<main><button>Ver</button></main>';
    const button = document.querySelector('button')!;
    record();
    mouse('pointermove', button, 40, 50);
    vi.advanceTimersByTime(200);
    mouse('click', button, 41, 52);
    window.history.pushState({}, '', '/projetos/');
    vi.advanceTimersByTime(10_000);

    const events = sentEvents();
    expect(parseReplayEvents(events)).not.toBeNull();
    expect(events.map((event) => event.slice(1))).toEqual(
      expect.arrayContaining([
        ['v', window.innerWidth, window.innerHeight, 'pt'],
        ['r', '/'],
        ['m', 40, 50],
        ['c', 41, 52, 0],
        ['r', '/projetos'],
      ]),
    );
  });

  it('never sends typed text, field names or the pointer inside a form', () => {
    document.body.innerHTML = `
      <div role="dialog"><p>Fora do form</p>
        <form><input name="campo-contato" value="maria@segredo.com"><textarea>roteiro secreto</textarea>
        <button type="button">Tipo sigiloso</button></form></div>`;
    record();
    noteReplay('open');
    const input = document.querySelector('input')!;
    input.value = 'maria@segredo.com';
    for (const target of document.querySelectorAll('input, textarea, button, p')) {
      mouse('pointermove', target, 300, 310);
      vi.advanceTimersByTime(150);
      mouse('click', target, 300, 310);
      target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'q' }));
      target.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'q' }));
    }
    noteReplay('send');
    vi.advanceTimersByTime(200);
    document.body.innerHTML = '';
    vi.advanceTimersByTime(10_000);

    const events = sentEvents();
    expect(events.filter((event) => event[1] === 'b').map((event) => event[2])).toEqual([
      'open',
      'send',
      'close',
    ]);
    expect(events.some((event) => event[1] === 'm' || event[1] === 'c')).toBe(false);
    const raw = beacons.map((beacon) => beacon.body).join();
    expect(raw).not.toMatch(/segredo|secreto|campo-contato|sigiloso|Fora/);
  });

  it('follows the film player and ignores the loops that play on their own', () => {
    const loop = '<video aria-hidden="true" muted loop></video>';
    document.body.innerHTML = `<main>${loop}<video muted></video></main>
      <div role="dialog" id="packshot">${loop}</div>`;
    record();
    const fire = (type: string) => {
      for (const video of document.querySelectorAll('video')) video.dispatchEvent(new Event(type));
      vi.advanceTimersByTime(200);
    };
    fire('play');
    fire('pause');
    noteReplay('film', 'Shell');
    document.querySelector('#packshot')!.innerHTML = `${loop}<video></video>`;
    fire('play');
    document.querySelector('#packshot')!.innerHTML = loop;
    vi.advanceTimersByTime(10_000);

    const films = sentEvents().filter((event) => event[1] === 'f');
    expect(films.map((event) => [event[2], event[3]])).toEqual([
      ['open', 'Shell'],
      ['play', ''],
      ['close', ''],
    ]);
  });

  it('stops for good when metrics are turned off, dropping what was not sent', () => {
    let allowed = true;
    record(() => allowed);
    vi.advanceTimersByTime(500);
    allowed = false;
    vi.advanceTimersByTime(30_000);
    expect(beacons).toEqual([]);
  });

  it('records nothing in the console', () => {
    window.history.replaceState({}, '', '/ops-console/');
    record();
    mouse('pointermove', document.body, 5, 5);
    vi.advanceTimersByTime(20_000);
    expect(beacons).toEqual([]);
  });

  it('stops at 15 minutes and stays under 200 kB', () => {
    record();
    for (let i = 0; i < 9600; i++) {
      mouse('pointermove', document.body, i % 900, (i * 7) % 700);
      vi.advanceTimersByTime(100);
    }
    const total = beacons.reduce((sum, beacon) => sum + beacon.body.length, 0);
    expect(total).toBeGreaterThan(100_000);
    expect(total).toBeLessThanOrEqual(200_000);
    expect(Math.max(...sentEvents().map((event) => event[0]))).toBeLessThanOrEqual(15 * 60_000);
  });

  it('pauses while the tab is hidden', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    record();
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    const before = beacons.length;
    mouse('pointermove', document.body, 9, 9);
    vi.advanceTimersByTime(60_000);
    expect(before).toBe(1);
    expect(beacons).toHaveLength(before);
    expect(sentEvents().at(-1)?.slice(1)).toEqual(['h', 1]);
  });
});

// Each test loads the module again, which can be slow on a busy machine
describe('metrics switch and replay mode', { timeout: 30_000 }, () => {
  const loadAnalytics = async () => {
    vi.resetModules();
    vi.stubEnv('VITE_ANALYTICS_API_URL', 'https://api.example');
    return import('../analytics');
  };

  it('sends events and the recording by default, and nothing once metrics are off', async () => {
    const analytics = await loadAnalytics();
    analytics.trackEvent('page_view', { path: '/', locale: 'pt' });
    vi.advanceTimersByTime(10_500);
    expect(new Set(beacons.map((beacon) => beacon.url))).toEqual(
      new Set(['https://api.example/api/collect', 'https://api.example/api/replay']),
    );

    beacons = [];
    analytics.setAnalyticsOptOut(true);
    analytics.trackEvent('page_view', { path: '/projetos', locale: 'pt' });
    mouse('click', document.body, 10, 10);
    vi.advanceTimersByTime(30_000);
    window.dispatchEvent(new Event('pagehide'));
    expect(beacons).toEqual([]);
    expect(window.localStorage.getItem('kinelux_vid_v1')).toBeNull();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('sends and stores nothing inside the replay iframe', async () => {
    window.name = REPLAY_FRAME_NAME;
    vi.spyOn(window, 'parent', 'get').mockReturnValue({} as Window & typeof globalThis);
    const analytics = await loadAnalytics();
    analytics.trackEvent('page_view', { path: '/', locale: 'pt' });
    vi.advanceTimersByTime(30_000);
    expect(beacons).toEqual([]);
    expect(analytics.readLocalEvents()).toEqual([]);
    expect(window.localStorage.length).toBe(0);
  });
});

describe('replay timeline', () => {
  const events: ReplayEvent[] = [
    [0, 'v', 390, 844, 'pt'],
    [0, 'r', '/'],
    [1000, 's', 500],
    [1200, 'c', 100, 700, 1],
    [9000, 'r', '/projetos'],
    [9500, 'f', 'open', 'Shell'],
    [12_000, 'f', 'close', ''],
  ];

  it('rebuilds the screen at any moment', () => {
    expect(replayMomentAt(events, 1300)).toMatchObject({
      width: 390,
      path: '/',
      scroll: 500,
      clicks: [{ x: 100, y: 700, touch: true }],
    });
    expect(replayMomentAt(events, 10_000)).toMatchObject({
      path: '/projetos',
      scroll: 0,
      clicks: [],
      film: { title: 'Shell' },
    });
    expect(replayMomentAt(events, 12_000).film).toBeNull();
  });

  it('shows the page again after a reload, and names only real exits', () => {
    const reload: ReplayEvent[] = [
      [0, 'v', 390, 844, 'pt'],
      [0, 'r', '/'],
      [500, 'b', 'open'],
      [1000, 'h', 1],
      [1200, 'v', 390, 844, 'pt'],
      [1200, 'r', '/projetos'],
      [3000, 'h', 1],
    ];
    expect(replayMomentAt(reload, 1100).hidden).toBe(true);
    expect(replayMomentAt(reload, 1300)).toMatchObject({ hidden: false, briefing: false });
    expect(replayMarks(reload).map((mark) => mark.label)).toEqual([
      'Abriu /',
      'Abriu o pedido de orçamento',
      'Abriu /projetos',
      'Saiu do site',
    ]);
  });

  it('jumps over idle stretches only', () => {
    expect(skipIdle(events, 500)).toBe(500);
    expect(skipIdle(events, 3000)).toBe(8700);
    expect(skipIdle(events, 9200)).toBe(9200);
  });
});
