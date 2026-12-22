import { useCallback, useState } from 'react';
import { fetchAnalyticsSummary, type AnalyticsSummary } from '../../lib/adminApi';
import { clockTime, deviceLabel, eventLabel, percent, placeLabel, sourceLabel } from './format';
import { AsyncView, Choices, Empty, RankList, Section, useAsync } from './ui';
import { VisitsChart } from './VisitsChart';

const RANGES = [
  [7, '7 dias'],
  [30, '30 dias'],
  [90, '90 dias'],
] as const;

function exportJson(summary: AnalyticsSummary) {
  const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kinelux-analytics-${summary.rangeDays}d.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export function OverviewTab({ refreshKey }: { refreshKey: number }) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const load = useCallback(() => fetchAnalyticsSummary(days), [days]);
  const state = useAsync(load, refreshKey);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h1 className="display display-lg">Visão geral</h1>
        <div className="flex flex-wrap items-center gap-4">
          <Choices label="Período" value={days} options={RANGES} onChange={setDays} />
          <button
            type="button"
            disabled={!state.data}
            onClick={() => state.data && exportJson(state.data)}
            className="btn btn-quiet btn-sm disabled:opacity-40"
          >
            Exportar JSON
          </button>
        </div>
      </div>
      <AsyncView state={state}>{(summary) => <Overview summary={summary} />}</AsyncView>
    </>
  );
}

const FEW_EVENTS = 10;

function Overview({ summary }: { summary: AnalyticsSummary }) {
  const [allEvents, setAllEvents] = useState(false);
  const { totals, devices, locales } = summary;
  const newVisitors = Math.max(0, totals.uniqueVisitors - totals.returningVisitors);
  const plays = totals.showreelPlays + totals.videoPlays;
  const contacts = totals.briefingSubmits + totals.emailCopies;
  const deviceTotal = devices.mobile + devices.tablet + devices.desktop;
  const localeTotal = locales.pt + locales.en;
  const recentEvents = summary.recentEvents.slice(0, allEvents ? undefined : FEW_EVENTS);

  return (
    <div className="mt-8 space-y-12">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            [totals.uniqueVisitors.toLocaleString('pt-BR'), 'Visitantes'],
            [totals.sessions.toLocaleString('pt-BR'), 'Visitas'],
            [totals.pageViews.toLocaleString('pt-BR'), 'Páginas vistas'],
            [plays.toLocaleString('pt-BR'), 'Filmes assistidos'],
            [contacts.toLocaleString('pt-BR'), 'Contatos'],
            [`${totals.conversionRate.toLocaleString('pt-BR')}%`, 'Contatos por visita'],
          ] as const
        ).map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-body">{label}</dt>
            <dd className="text-4xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <Section title="Visitas no período">
        <VisitsChart points={summary.dailySeries} />
      </Section>

      <Section title="Novos e recorrentes">
        <NewAndReturning fresh={newVisitors} returning={totals.returningVisitors} />
      </Section>

      <div className="grid gap-x-10 gap-y-12 md:grid-cols-2 xl:grid-cols-3">
        <Section title="Filmes mais vistos">
          <RankList items={summary.topFilms} empty="Nenhum filme assistido no período." />
        </Section>
        <Section title="Origens">
          <RankList
            items={summary.referrers
              .filter((item) => item.source !== 'internal')
              .map((item) => ({ label: sourceLabel(item.source), count: item.count }))}
            empty="Nenhuma origem registrada no período."
          />
        </Section>
        <Section title="Lugares">
          <RankList
            items={summary.places.map((place) => ({
              label: placeLabel(place),
              count: place.visitors,
            }))}
            empty="Nenhum lugar registrado no período."
          />
        </Section>
        <Section title="Páginas mais vistas">
          <RankList
            items={summary.topPages.map((item) => ({ label: item.path, count: item.views }))}
            empty="Nenhuma página vista no período."
          />
        </Section>
        <Section title="Cases mais abertos">
          <RankList items={summary.topCases} empty="Nenhum case aberto no período." />
        </Section>
        <Section title="Da visita ao contato">
          <RankList
            items={[
              { label: 'Visitas', count: totals.sessions },
              { label: 'Filmes assistidos', count: plays },
              { label: 'Breakdowns vistos', count: totals.breakdownInteractions },
              { label: 'Pedidos de orçamento abertos', count: totals.briefingOpens },
              { label: 'Orçamento enviado ou email copiado', count: contacts },
            ]}
            empty=""
          />
        </Section>
        <Section title="Aparelhos">
          <RankList
            items={(['mobile', 'tablet', 'desktop'] as const).map((key) => ({
              label: deviceLabel(key),
              count: devices[key],
              note: `${percent(devices[key], deviceTotal)}%`,
            }))}
            empty=""
          />
        </Section>
        <Section title="Idioma">
          <RankList
            items={[
              {
                label: 'Português',
                count: locales.pt,
                note: `${percent(locales.pt, localeTotal)}%`,
              },
              { label: 'Inglês', count: locales.en, note: `${percent(locales.en, localeTotal)}%` },
            ]}
            empty=""
          />
        </Section>
      </div>

      <Section title="Últimos eventos">
        {summary.recentEvents.length === 0 ? (
          <Empty>Nada aconteceu no site neste período.</Empty>
        ) : (
          <ol className="mt-3 divide-y divide-line">
            {recentEvents.map((event) => (
              <li
                key={event.id}
                className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-center"
              >
                <time dateTime={event.timestamp} className="tabular-nums text-muted">
                  {clockTime(event.timestamp)}
                </time>
                <span className="min-w-0 break-words text-ink">
                  {eventLabel(event.event, event.path, event.meta)}
                </span>
                <span className="flex flex-wrap items-center gap-x-4 text-muted">
                  {deviceLabel(event.device)} {event.viewport}, {event.locale.toUpperCase()}
                  <a href={`#visitantes/${event.visitorId}`} className="text-link">
                    Ver visitante
                  </a>
                </span>
              </li>
            ))}
          </ol>
        )}
        {recentEvents.length < summary.recentEvents.length && (
          <button
            type="button"
            onClick={() => setAllEvents(true)}
            className="btn btn-quiet btn-sm mt-4"
          >
            Mostrar os {summary.recentEvents.length} últimos
          </button>
        )}
      </Section>
    </div>
  );
}

function NewAndReturning({ fresh, returning }: { fresh: number; returning: number }) {
  const total = fresh + returning;
  if (total === 0) return <Empty>Nenhum visitante no período.</Empty>;
  const parts = [
    { label: 'Novos', hint: 'só uma visita', count: fresh, color: 'bg-[#6F6C66]' },
    { label: 'Recorrentes', hint: 'mais de uma visita', count: returning, color: 'bg-ink' },
  ];
  return (
    <>
      <div aria-hidden="true" className="mt-4 flex h-2 gap-0.5">
        {parts.map(
          (part) =>
            part.count > 0 && (
              <div
                key={part.label}
                className={`rounded-full ${part.color}`}
                style={{ flexGrow: part.count }}
              />
            ),
        )}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {parts.map((part) => (
          <li key={part.label} className="flex items-baseline gap-2.5 text-body">
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${part.color}`} />
            <span>
              <strong className="text-ink">{part.count.toLocaleString('pt-BR')}</strong>{' '}
              {part.label.toLowerCase()} ({percent(part.count, total)}%), {part.hint}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
