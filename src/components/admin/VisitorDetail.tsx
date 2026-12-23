import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchVisitor,
  type VisitorDetail as Detail,
  type VisitorEvent,
  type VisitorSession,
} from '../../lib/adminApi';
import {
  clockTime,
  dateTime,
  deviceLabel,
  duration,
  eventLabel,
  placeLabel,
  plural,
  sourceLabel,
  systemLabel,
} from './format';
import { ReplayPlayer } from './ReplayPlayer';
import { AsyncView, ContactMark, Empty, Section, useAsync } from './ui';

export function VisitorDetail({ id, refreshKey }: { id: string; refreshKey: number }) {
  const load = useCallback(() => fetchVisitor(id), [id]);
  const state = useAsync(load, refreshKey);
  return (
    <>
      <a href="#visitantes" className="text-link">
        Todos os visitantes
      </a>
      <AsyncView state={state}>{(data) => <Profile data={data} />}</AsyncView>
    </>
  );
}

function Profile({ data }: { data: Detail }) {
  const { visitor } = data;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [replaying, setReplaying] = useState<string | null>(null);

  // Screen readers land on the visitor, not on the link that was just removed
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);

  const facts: Array<[string, string]> = [
    ['Primeira visita', dateTime(visitor.firstSeen)],
    ['Última visita', dateTime(visitor.lastSeen)],
    ['Visitas', visitor.visits.toLocaleString('pt-BR')],
    ['Páginas vistas', visitor.pages.toLocaleString('pt-BR')],
    ['Filmes vistos', visitor.films.toLocaleString('pt-BR')],
    ['Último IP', visitor.ip ?? 'Não registrado'],
    ['Provedor', visitor.provider ?? 'Não registrado'],
    ['Aparelho', `${deviceLabel(visitor.device)}, ${systemLabel(visitor)}`],
    ['Endereço aproximado', visitor.address ?? 'Só a cidade'],
    ['Fuso', visitor.timezone ?? 'Não registrado'],
    [
      'Primeira origem',
      [sourceLabel(visitor.source), visitor.medium, visitor.campaign].filter(Boolean).join(', '),
    ],
  ];

  return (
    <div className="space-y-12">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="display display-lg mt-2 !outline-none">
          {placeLabel(visitor)}
        </h1>
        <p className="mt-2 break-all text-muted">{visitor.id}</p>
        {(visitor.isLead || visitor.copiedEmail) && (
          <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
            {visitor.isLead && <ContactMark>Pediu orçamento</ContactMark>}
            {visitor.copiedEmail && <ContactMark>Copiou o email</ContactMark>}
          </p>
        )}
        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3 xl:grid-cols-5">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="break-words text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Section title="IPs e lugares">
        <ul className="mt-3 divide-y divide-line">
          {data.places.map((place, index) => (
            <li
              key={index}
              className="grid gap-x-6 gap-y-0.5 py-3 text-body md:grid-cols-[1fr_1.3fr_1.2fr_1.4fr]"
            >
              <span className="break-all tabular-nums text-ink">
                {place.ip ?? 'IP não registrado'}
              </span>
              <span>{[place.address, placeLabel(place)].filter(Boolean).join(', ')}</span>
              <span className="break-words">{place.provider ?? 'Provedor não registrado'}</span>
              <span className="text-sm text-muted md:text-base">
                {plural(place.visits, 'visita', 'visitas')}, de {dateTime(place.firstSeen)} a{' '}
                {dateTime(place.lastSeen)}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Visitas">
        {data.eventsTruncated && (
          <Empty>Este visitante tem muitos eventos. Só os 600 mais recentes aparecem abaixo.</Empty>
        )}
        <ul className="mt-3 divide-y divide-line">
          {data.sessions.map((session, index) => (
            <li key={session.id}>
              <SessionEntry
                session={session}
                events={data.events.filter((event) => event.sessionId === session.id).reverse()}
                startOpen={index < 2}
                replaying={replaying === session.id}
                onReplay={(on) => setReplaying(on ? session.id : null)}
              />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

interface SessionEntryProps {
  session: VisitorSession;
  events: VisitorEvent[];
  startOpen: boolean;
  replaying: boolean;
  onReplay: (on: boolean) => void;
}

function SessionEntry({ session, events, startOpen, replaying, onReplay }: SessionEntryProps) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer py-4 text-body marker:text-muted">
        <strong className="text-lg font-semibold text-ink">{dateTime(session.startedAt)}</strong>
        <span className="mt-0.5 block">
          {duration(session.startedAt, session.endedAt)},{' '}
          {plural(session.pages, 'página', 'páginas')}, {plural(session.films, 'filme', 'filmes')}
        </span>
        <span className="block break-words text-sm text-muted">
          {[
            session.ip,
            session.address,
            placeLabel(session),
            `${deviceLabel(session.device)} ${session.viewport}`,
            systemLabel(session),
            sourceLabel(session.source),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </summary>
      <div className="pb-6">
        {session.hasReplay && (
          <button
            type="button"
            aria-expanded={replaying}
            onClick={() => onReplay(!replaying)}
            className="btn btn-quiet btn-sm mb-4"
          >
            {replaying ? 'Fechar replay' : 'Rever esta visita'}
          </button>
        )}
        {replaying && <ReplayPlayer sessionId={session.id} />}
        {events.length === 0 ? (
          <Empty>Os eventos desta visita são antigos demais para esta lista.</Empty>
        ) : (
          <ol>
            {events.map((event) => (
              <li key={event.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)] py-1.5">
                <time dateTime={event.timestamp} className="tabular-nums text-muted">
                  {clockTime(event.timestamp)}
                </time>
                <span className="break-words text-body">
                  {eventLabel(event.event, event.path, event.meta)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </details>
  );
}
