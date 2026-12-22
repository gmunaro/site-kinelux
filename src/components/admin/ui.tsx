import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { ApiError } from '../../lib/adminApi';

/** Called when the server says the login is no longer valid. */
export const SessionExpiredContext = createContext<() => void>(() => {});

export interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Seu perfil não tem acesso a estes dados.';
    if (error.status === 404) return 'Registro não encontrado.';
    return `O servidor respondeu com erro ${error.status}.`;
  }
  return 'Não foi possível falar com o servidor.';
}

/** Loads on mount and whenever `load` or `refreshKey` changes. Keeps the previous data meanwhile. */
export function useAsync<T>(load: () => Promise<T>, refreshKey = 0): AsyncState<T> {
  const onExpired = useContext(SessionExpiredContext);
  const [state, setState] = useState<Omit<AsyncState<T>, 'reload'>>({
    data: null,
    error: null,
    loading: true,
  });
  const latest = useRef(0);

  const reload = useCallback(() => {
    const call = ++latest.current;
    setState((prev) => ({ ...prev, loading: true }));
    load().then(
      (data) => {
        if (call === latest.current) setState({ data, error: null, loading: false });
      },
      (error: unknown) => {
        if (call !== latest.current) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        setState((prev) => ({ ...prev, error: describeError(error), loading: false }));
      },
    );
  }, [load, onExpired]);

  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
  }, [reload, refreshKey]);

  return { ...state, reload };
}

/** Loading, error and refresh states around a block that needs data. */
export function AsyncView<T>({
  state,
  children,
}: {
  state: AsyncState<T>;
  children: (data: T) => ReactNode;
}) {
  const error = state.error && (
    <div role="alert" className="flex flex-wrap items-center gap-x-5 gap-y-2 py-6 text-body">
      <p>{state.error}</p>
      <button type="button" onClick={state.reload} className="btn btn-quiet btn-sm">
        Tentar de novo
      </button>
    </div>
  );
  if (!state.data) {
    return (
      error || (
        <p role="status" className="py-16 text-muted">
          Carregando...
        </p>
      )
    );
  }
  return (
    <>
      {error}
      <div
        aria-busy={state.loading}
        className={state.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}
      >
        {children(state.data)}
      </div>
    </>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="max-w-[60ch] py-6 text-muted">{children}</p>;
}

export function Section({
  title,
  children,
  className = '',
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-t border-line pt-5 ${className}`}>
      <h2 className="display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

/** One choice out of a few, as plain buttons on a shared baseline. */
export function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`min-h-11 cursor-pointer border-b px-3 text-[0.9375rem] ${
            option === value
              ? 'border-accent font-semibold text-ink'
              : 'border-line text-body hover:text-ink'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Ranked list: name, count and a thin bar relative to the first item. */
export function RankList({
  items,
  empty,
}: {
  items: ReadonlyArray<{ label: string; count: number; note?: string }>;
  empty: string;
}) {
  if (items.length === 0) return <Empty>{empty}</Empty>;
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <ol className="mt-3">
      {items.map((item, index) => (
        <li key={`${index}-${item.label}`} className="py-2">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 break-words text-body">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">
              {item.count.toLocaleString('pt-BR')}
              {item.note && <span className="ml-2 font-normal text-muted">{item.note}</span>}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="mt-1.5 h-1 rounded-r-full bg-body/60"
            style={{ width: `${(item.count / max) * 100}%` }}
          />
        </li>
      ))}
    </ol>
  );
}

export function Pager({
  page,
  pages,
  disabled,
  onChange,
}: {
  page: number;
  pages: number;
  disabled: boolean;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Páginas da lista" className="flex items-center justify-between gap-4 pt-6">
      <button
        type="button"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
        className="btn btn-quiet btn-sm disabled:cursor-not-allowed disabled:opacity-40"
      >
        Anterior
      </button>
      <span className="tabular-nums text-muted">
        {page} de {pages}
      </span>
      <button
        type="button"
        disabled={disabled || page >= pages}
        onClick={() => onChange(page + 1)}
        className="btn btn-quiet btn-sm disabled:cursor-not-allowed disabled:opacity-40"
      >
        Próxima
      </button>
    </nav>
  );
}

/** Contact made by the visitor. Always the dot plus the words, never the color alone. */
export function ContactMark({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-ink">
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#4ADE80]" />
      {children}
    </span>
  );
}

/** Current width of an element, for drawings that have to fit it. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export const INPUT_CLASS =
  'min-h-11 w-full rounded-[2px] border border-[rgba(245,243,238,0.32)] bg-surface px-3 text-base text-ink placeholder:text-muted';
