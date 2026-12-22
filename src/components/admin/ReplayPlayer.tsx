import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MousePointer2, Pause, Play } from 'lucide-react';
import { fetchReplay } from '../../lib/adminApi';
import { REPLAY_FRAME_NAME, type ReplayEvent } from '../../lib/replay';
import { buildHref } from '../../lib/router';
import { replayClock, replayMarks, replayMomentAt, skipIdle } from './replayTimeline';
import { AsyncView, Choices, useAsync, useWidth } from './ui';

const SPEEDS = [
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
] as const;

/** Plays back one recorded visit over the current version of the site. */
export function ReplayPlayer({ sessionId }: { sessionId: string }) {
  const load = useCallback(() => fetchReplay(sessionId), [sessionId]);
  const state = useAsync(load);
  return <AsyncView state={state}>{(events) => <Playback events={events} />}</AsyncView>;
}

function Playback({ events }: { events: ReplayEvent[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxWidth = useWidth(boxRef);
  const start = events[0]?.[0] ?? 0;
  const end = events[events.length - 1]?.[0] ?? 0;
  const [time, setTime] = useState(start);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [skipping, setSkipping] = useState(true);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);

  const moment = useMemo(() => replayMomentAt(events, time), [events, time]);
  const marks = useMemo(() => replayMarks(events), [events]);
  const ready = loadedPath === moment.path;

  // The clock waits for the page inside the frame to load
  useEffect(() => {
    if (!playing || !ready) return;
    let frame = 0;
    let previous = performance.now();
    const step = (now: number) => {
      const advance = (now - previous) * speed;
      previous = now;
      setTime((current) => {
        const next = Math.min(end, current + advance);
        return skipping ? Math.min(end, skipIdle(events, next)) : next;
      });
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, ready, speed, skipping, events, end]);

  useEffect(() => {
    if (time >= end) setPlaying(false);
  }, [time, end]);

  // Runs on every tick on purpose: the page inside may still be growing under the same scroll value
  useEffect(() => {
    if (ready) {
      frameRef.current?.contentWindow?.scrollTo({ top: moment.scroll, behavior: 'instant' });
    }
  }, [ready, moment.scroll, time]);

  const scale = Math.min(
    1,
    boxWidth / moment.width || 0,
    (window.innerHeight * 0.7) / moment.height,
  );
  const place = (point: { x: number; y: number }) => ({
    left: point.x * scale,
    top: (point.y - moment.scroll) * scale,
  });
  const overlay = !ready
    ? 'Carregando a página...'
    : moment.hidden
      ? time >= end
        ? 'Fim da visita'
        : 'O visitante estava em outra aba'
      : moment.briefing
        ? 'Pedido de orçamento aberto. O que foi digitado não é gravado.'
        : moment.film
          ? `${moment.film.status === 'playing' ? 'Assistindo' : 'Filme pausado'}: ${moment.film.title}`
          : null;
  const span = Math.max(1, end - start);

  const toggle = () => {
    if (time >= end) setTime(start);
    setPlaying(!playing);
  };

  return (
    <div className="mb-6 border-y border-line py-4">
      <p className="mb-3 text-sm text-body">
        Reconstituição sobre a versão atual do site, não um vídeo da tela.
      </p>
      <div ref={boxRef} className="w-full">
        <div
          inert
          data-testid="replay-stage"
          className="relative mx-auto overflow-hidden bg-surface outline outline-1 outline-line"
          style={{ width: moment.width * scale, height: moment.height * scale }}
        >
          {/* A new key remounts the frame: changing src would add entries to the browser history */}
          <iframe
            key={moment.path}
            ref={frameRef}
            name={REPLAY_FRAME_NAME}
            src={buildHref(moment.path)}
            title="Página vista pelo visitante"
            sandbox="allow-scripts allow-same-origin"
            tabIndex={-1}
            onLoad={() => setLoadedPath(moment.path)}
            className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
            style={{
              width: moment.width,
              height: moment.height,
              transform: `scale(${scale})`,
            }}
          />
          {overlay && (
            <div className="absolute inset-0 flex items-center justify-center bg-canvas/80 p-4 text-center text-ink">
              {overlay}
            </div>
          )}
          {ready &&
            moment.clicks.map((click) => (
              <span
                key={click.at}
                data-testid="replay-click"
                className="absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-accent/25"
                style={place(click)}
              />
            ))}
          {ready && moment.pointer && !moment.hidden && !moment.briefing && (
            <MousePointer2
              data-testid="replay-cursor"
              className="absolute h-6 w-6 -translate-x-[3px] -translate-y-[3px] fill-ink stroke-canvas"
              style={place(moment.pointer)}
            />
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pausar replay' : 'Tocar replay'}
          className="btn btn-quiet btn-sm w-11 shrink-0 !px-0"
        >
          {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-0 h-2.5">
            {marks.map((mark, index) => (
              <span
                key={index}
                className={`absolute bottom-0 w-0.5 ${mark.minor ? 'h-1.5 bg-muted' : 'h-2.5 bg-ink'}`}
                style={{ left: `${((mark.at - start) / span) * 100}%` }}
              />
            ))}
          </div>
          <input
            type="range"
            min={start}
            max={end}
            step={100}
            value={Math.round(time)}
            onChange={(event) => setTime(Number(event.target.value))}
            aria-label="Linha do tempo do replay"
            aria-valuetext={`${replayClock(time - start)} de ${replayClock(end - start)}`}
            className="block h-11 w-full cursor-pointer accent-accent"
          />
        </div>
        <span className="timecode shrink-0 text-body">
          {replayClock(time - start)} / {replayClock(end - start)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Choices label="Velocidade" value={speed} options={SPEEDS} onChange={setSpeed} />
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body">
          <input
            type="checkbox"
            checked={skipping}
            onChange={(event) => setSkipping(event.target.checked)}
            className="h-5 w-5 accent-accent"
          />
          Pular trechos parados
        </label>
        <span className="text-sm text-muted">
          Tela de {moment.width} x {moment.height}, {moment.path}
        </span>
      </div>

      <ol className="mt-3">
        {marks
          .filter((mark) => !mark.minor)
          .map((mark, index) => (
            <li key={index}>
              <button
                type="button"
                onClick={() => setTime(mark.at)}
                className="grid min-h-11 w-full cursor-pointer grid-cols-[4rem_minmax(0,1fr)] items-center text-left text-body hover:text-ink"
              >
                <span className="timecode text-muted">{replayClock(mark.at - start)}</span>
                <span className="break-words">{mark.label}</span>
              </button>
            </li>
          ))}
      </ol>
    </div>
  );
}
