import { useCallback, useEffect, useState } from 'react';
import {
  fetchVisitors,
  VISITORS_PER_PAGE,
  type Visitor,
  type VisitorFilters,
  type VisitorKind,
} from '../../lib/adminApi';
import { dateTime, deviceLabel, placeLabel, plural, sourceLabel, systemLabel } from './format';
import { AsyncView, Choices, ContactMark, Empty, INPUT_CLASS, Pager, useAsync } from './ui';

const KINDS: ReadonlyArray<readonly [VisitorKind, string]> = [
  ['all', 'Todos'],
  ['new', 'Novos'],
  ['returning', 'Recorrentes'],
];
const PERIODS = [
  [7, '7 dias'],
  [30, '30 dias'],
  [90, '90 dias'],
  [365, '12 meses'],
] as const;

export const DEFAULT_VISITOR_FILTERS: VisitorFilters = {
  days: 30,
  kind: 'all',
  search: '',
  page: 1,
};

interface VisitorsTabProps {
  refreshKey: number;
  /** Kept by the console, so coming back from a visitor finds the list as it was */
  filters: VisitorFilters;
  onFilters: (filters: VisitorFilters) => void;
}

export function VisitorsTab({ refreshKey, filters, onFilters }: VisitorsTabProps) {
  const [search, setSearch] = useState(filters.search);
  const load = useCallback(() => fetchVisitors(filters), [filters]);
  const state = useAsync(load, refreshKey);

  useEffect(() => {
    if (search.trim() === filters.search) return;
    const timer = window.setTimeout(
      () => onFilters({ ...filters, search: search.trim(), page: 1 }),
      350,
    );
    return () => window.clearTimeout(timer);
  }, [search, filters, onFilters]);

  return (
    <>
      <h1 className="display display-lg">Visitantes</h1>
      <div className="mt-6 grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
        <label className="block text-body">
          Buscar por IP, cidade ou código
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoComplete="off"
            className={`${INPUT_CLASS} mt-1.5`}
          />
        </label>
        <Choices
          label="Tipo de visitante"
          value={filters.kind}
          options={KINDS}
          onChange={(kind) => onFilters({ ...filters, kind, page: 1 })}
        />
        <Choices
          label="Período"
          value={filters.days}
          options={PERIODS}
          onChange={(days) => onFilters({ ...filters, days, page: 1 })}
        />
      </div>
      <AsyncView state={state}>
        {(data) => (
          <div className="mt-6">
            <p role="status" className="text-body">
              {plural(data.total, 'visitante', 'visitantes')}
              {data.total > 1 && ', do último acesso para o mais antigo'}
              {data.ipMasked && '. Seu perfil vê o IP parcial e não busca por IP.'}
            </p>
            {data.visitors.length === 0 ? (
              <Empty>
                {filters.search || filters.kind !== 'all'
                  ? 'Ninguém corresponde a esta busca. Mude o período ou os filtros.'
                  : 'Ninguém visitou o site neste período.'}
              </Empty>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {data.visitors.map((visitor) => (
                  <VisitorRow key={visitor.id} visitor={visitor} />
                ))}
              </ul>
            )}
            <Pager
              page={filters.page}
              pages={Math.ceil(data.total / VISITORS_PER_PAGE)}
              disabled={state.loading}
              onChange={(page) => onFilters({ ...filters, page })}
            />
          </div>
        )}
      </AsyncView>
    </>
  );
}

function VisitorRow({ visitor }: { visitor: Visitor }) {
  return (
    <li>
      <a
        href={`#visitantes/${visitor.id}`}
        className="grid gap-x-6 gap-y-1 py-4 text-body hover:bg-surface sm:grid-cols-2 xl:grid-cols-[1.4fr_1.2fr_1.2fr_1.1fr_1fr]"
      >
        <span className="min-w-0">
          <strong className="block break-words text-lg font-semibold leading-snug text-ink">
            {placeLabel(visitor)}
          </strong>
          {visitor.address && (
            <span className="block break-words">Perto de {visitor.address}</span>
          )}
          <span className="block text-ink">Último acesso: {dateTime(visitor.lastSeen)}</span>
          <span className="block break-all text-sm text-muted">{visitor.id}</span>
        </span>
        <span className="min-w-0">
          <span className="block break-all tabular-nums text-ink">
            {visitor.ip ?? 'IP não registrado'}
          </span>
          <span className="block break-words text-sm">
            {[
              visitor.provider,
              visitor.ipCount > 1 ? plural(visitor.ipCount, 'IP usado', 'IPs usados') : null,
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
        </span>
        <span>
          <span className="block text-ink">
            {plural(visitor.visits, 'visita', 'visitas')}
            {visitor.visits > 1 && ', recorrente'}
          </span>
          <span className="block text-sm">
            {plural(visitor.pages, 'página', 'páginas')}, {plural(visitor.films, 'filme', 'filmes')}
          </span>
        </span>
        <span className="min-w-0 text-sm">
          <span className="block">
            {deviceLabel(visitor.device)}, {systemLabel(visitor)}
          </span>
          <span className="block break-words">Veio de: {sourceLabel(visitor.source)}</span>
        </span>
        <span className="text-sm">
          <span className="block">Primeiro acesso: {dateTime(visitor.firstSeen)}</span>
          {visitor.isLead && (
            <span className="block">
              <ContactMark>Pediu orçamento</ContactMark>
            </span>
          )}
          {visitor.copiedEmail && (
            <span className="block">
              <ContactMark>Copiou o email</ContactMark>
            </span>
          )}
        </span>
      </a>
    </li>
  );
}
