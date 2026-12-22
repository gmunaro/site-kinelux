import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { DailyPoint } from '../../lib/adminApi';
import { dayLabel, plural } from './format';
import { useWidth } from './ui';

const HEIGHT = 240;
const MARGIN = { top: 16, right: 12, bottom: 28, left: 36 };
const TIP_WIDTH = 176;

/** Smallest round number at or above `value`, so the axis reads 0, 5, 10 and not 0, 4.5, 9. */
function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 6, 8, 10].find((candidate) => candidate * power >= value) ?? 10;
  return step * power;
}

/** Visits per day, with a mark on the days somebody got in touch. */
export function VisitsChart({ points }: { points: DailyPoint[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef);
  const [active, setActive] = useState<number | null>(null);

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const max = niceMax(Math.max(0, ...points.map((point) => point.visits)));
  const last = Math.max(1, points.length - 1);
  const x = (index: number) => MARGIN.left + (index / last) * plotWidth;
  const y = (value: number) => MARGIN.top + plotHeight * (1 - value / max);

  const line = points
    .map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(point.visits).toFixed(1)}`)
    .join('');
  const labelCount = Math.min(points.length, Math.max(2, Math.floor(plotWidth / 110)));
  const labels = Array.from({ length: labelCount }, (_, i) =>
    Math.round((i * (points.length - 1)) / Math.max(1, labelCount - 1)),
  );

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const left = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const index = Math.round(((left - MARGIN.left) / Math.max(1, plotWidth)) * last);
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setActive((prev) => Math.min(points.length - 1, Math.max(0, (prev ?? points.length) + step)));
  };

  const current = active === null ? undefined : points[active];
  const describe = (point: DailyPoint) =>
    `${dayLabel(point.date)}: ${plural(point.visits, 'visita', 'visitas')}, ${plural(point.visitors, 'visitante', 'visitantes')}, ${plural(point.views, 'página', 'páginas')}, ${plural(point.leads, 'contato', 'contatos')}`;

  return (
    <div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-body">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-5 bg-ink" />
          Visitas por dia
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#4ADE80]" />
          Dia com contato
        </li>
      </ul>
      <div
        ref={boxRef}
        role="slider"
        tabIndex={0}
        aria-label="Visitas por dia. Use as setas para ler cada dia."
        aria-valuemin={0}
        aria-valuemax={points.length - 1}
        aria-valuenow={active ?? points.length - 1}
        aria-valuetext={current ? describe(current) : 'Nenhum dia escolhido'}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
        className="relative mt-3 touch-pan-y"
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true" className="block">
            {[0, max / 2, max].map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={y(tick)}
                  y2={y(tick)}
                  className="stroke-line"
                />
                <text
                  x={MARGIN.left - 8}
                  y={y(tick) + 4}
                  textAnchor="end"
                  className="fill-muted text-xs tabular-nums"
                >
                  {tick.toLocaleString('pt-BR')}
                </text>
              </g>
            ))}
            {[...new Set(labels)].map((index) => (
              <text
                key={index}
                x={x(index)}
                y={HEIGHT - 6}
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                className="fill-muted text-xs"
              >
                {dayLabel(points[index]?.date ?? '')}
              </text>
            ))}
            <path
              d={`${line}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`}
              className="fill-ink/10"
            />
            <path
              d={line}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-ink"
            />
            {current && active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1={MARGIN.top}
                y2={y(0)}
                className="stroke-muted"
              />
            )}
            {points.map((point, i) =>
              point.leads > 0 || i === active ? (
                <circle
                  key={point.date}
                  cx={x(i)}
                  cy={y(point.visits)}
                  r={4}
                  strokeWidth={2}
                  className={`stroke-canvas ${point.leads > 0 ? 'fill-[#4ADE80]' : 'fill-ink'}`}
                />
              ) : null,
            )}
          </svg>
        )}
        {current && active !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 border border-line bg-surface-raised px-3 py-2 text-sm text-body"
            style={{
              width: TIP_WIDTH,
              left: Math.min(
                Math.max(0, width - TIP_WIDTH),
                x(active) > width / 2 ? x(active) - TIP_WIDTH - 12 : x(active) + 12,
              ),
            }}
          >
            <p className="text-muted">{dayLabel(current.date)}</p>
            <p>
              <strong className="text-ink">{current.visits}</strong>{' '}
              {current.visits === 1 ? 'visita' : 'visitas'}
            </p>
            <p>
              <strong className="text-ink">{current.visitors}</strong>{' '}
              {current.visitors === 1 ? 'visitante' : 'visitantes'}
            </p>
            <p>
              <strong className="text-ink">{current.views}</strong>{' '}
              {current.views === 1 ? 'página' : 'páginas'}
            </p>
            <p>
              <strong className="text-ink">{current.leads}</strong>{' '}
              {current.leads === 1 ? 'contato' : 'contatos'}
            </p>
          </div>
        )}
      </div>
      <details className="mt-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-body underline underline-offset-4">
          Ver em tabela
        </summary>
        <table className="w-full max-w-2xl text-left tabular-nums">
          <thead className="text-sm text-muted">
            <tr>
              {['Dia', 'Visitas', 'Visitantes', 'Páginas', 'Contatos'].map((name) => (
                <th key={name} scope="col" className="py-2 pr-3 font-normal">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-body">
            {points
              .filter((point) => point.visits > 0)
              .reverse()
              .map((point) => (
                <tr key={point.date} className="border-t border-line">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {dayLabel(point.date)}
                  </th>
                  <td className="py-2 pr-3">{point.visits}</td>
                  <td className="py-2 pr-3">{point.visitors}</td>
                  <td className="py-2 pr-3">{point.views}</td>
                  <td className="py-2 pr-3">{point.leads}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
