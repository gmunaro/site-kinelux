import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AccessTab } from '../components/admin/AccessTab';
import { LabVotesTab } from '../components/admin/LabVotesTab';
import { LeadsTab } from '../components/admin/LeadsTab';
import { OverviewTab } from '../components/admin/OverviewTab';
import { Empty, SessionExpiredContext } from '../components/admin/ui';
import { VisitorDetail } from '../components/admin/VisitorDetail';
import { DEFAULT_VISITOR_FILTERS, VisitorsTab } from '../components/admin/VisitorsTab';
import {
  fetchSessionUser,
  getOAuthLoginUrl,
  isLiveBackendConfigured,
  logoutSession,
  type AdminUser,
} from '../lib/adminApi';
import { clearLocalEvents } from '../lib/analytics';

interface AdminConsolePageProps {
  onExit: () => void;
}

const TABS = [
  ['visao-geral', 'Visão geral'],
  ['visitantes', 'Visitantes'],
  ['leads', 'Leads'],
  ['votos', 'Votos'],
  ['acessos', 'Acessos'],
] as const;

const AUTH_ERRORS: Record<string, string> = {
  not_whitelisted: 'Esta conta Google não está na whitelist do painel.',
  revoked: 'O acesso desta conta foi revogado.',
  unverified_email: 'O email desta conta Google precisa estar verificado.',
  oauth_not_configured:
    'Falta gravar GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no Cloudflare Worker.',
  oauth_cancelled: 'O login foi cancelado.',
};

function readAuthError(): string | null {
  const code = new URLSearchParams(window.location.search).get('auth_error');
  if (!code) return null;
  return AUTH_ERRORS[code] ?? `O login falhou (${code}).`;
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The open tab and visitor live in the address (#visitantes/<id>), so Back and reload work. */
function useConsoleRoute() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  const [name, visitorId = ''] = hash.slice(1).split('/');
  const tab = TABS.find(([id]) => id === name)?.[0] ?? 'visao-geral';
  return { tab, visitorId: /^[\w-]+$/.test(visitorId) ? visitorId : null };
}

export default function AdminConsolePage({ onExit }: AdminConsolePageProps) {
  const liveBackend = isLiveBackendConfigured();
  const [checkingAuth, setCheckingAuth] = useState(liveBackend);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authError, setAuthError] = useState(readAuthError);

  useEffect(() => {
    if (!liveBackend) return;
    let active = true;
    fetchSessionUser()
      .then((found) => active && setUser(found))
      .catch(() => active && setAuthError('Não foi possível falar com o servidor do painel.'))
      .finally(() => active && setCheckingAuth(false));
    return () => {
      active = false;
    };
  }, [liveBackend]);

  const handleExpired = useCallback(() => {
    setUser(null);
    setAuthError('Sua sessão expirou. Entre de novo.');
  }, []);

  const handleEnter = () => {
    if (liveBackend) {
      window.location.href = getOAuthLoginUrl(window.location.origin + window.location.pathname);
      return;
    }
    setUser({
      email: 'owner@example.com',
      name: 'Prévia local',
      role: 'owner',
      mode: 'local-preview',
    });
  };

  const handleLogout = async () => {
    try {
      await logoutSession();
      setAuthError(null);
      setUser(null);
    } catch {
      window.alert('Não foi possível sair. Verifique a conexão e tente de novo.');
    }
  };

  if (checkingAuth) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center">
        <p role="status" className="text-muted">
          Verificando seu acesso...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="shell flex min-h-[100svh] flex-col justify-center py-12">
        <div className="max-w-md">
          <h1 className="display display-lg">Painel da Kinelux</h1>
          <p className="lead mt-4">
            {liveBackend
              ? 'Entre com uma conta Google autorizada na whitelist.'
              : 'Este build não está ligado ao servidor (VITE_ANALYTICS_API_URL). A prévia mostra só os eventos deste navegador.'}
          </p>
          {authError && (
            <p role="alert" className="mt-5 text-[#F87171]">
              {authError}
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={handleEnter} className="btn btn-primary">
              {liveBackend ? 'Entrar com Google' : 'Abrir prévia local'}
            </button>
            <button type="button" onClick={onExit} className="text-link">
              Voltar ao site
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <SessionExpiredContext value={handleExpired}>
      <Console user={user} onExit={onExit} onLogout={() => void handleLogout()} />
    </SessionExpiredContext>
  );
}

interface ConsoleProps {
  user: AdminUser;
  onExit: () => void;
  onLogout: () => void;
}

function Console({ user, onExit, onLogout }: ConsoleProps) {
  const { tab, visitorId } = useConsoleRoute();
  const [refreshKey, setRefreshKey] = useState(0);
  const [visitorFilters, setVisitorFilters] = useState(DEFAULT_VISITOR_FILTERS);
  const preview = user.mode === 'local-preview';

  return (
    <div className="min-h-[100svh] pb-20">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas pt-[env(safe-area-inset-top,0px)]">
        <div className="shell flex items-center justify-between gap-4 pt-1">
          <p className="min-w-0 truncate text-sm text-muted">
            {user.email}, {preview ? 'prévia local' : user.role}
          </p>
          <div className="flex shrink-0 gap-x-4 text-[0.9375rem]">
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="min-h-11 cursor-pointer text-body hover:text-ink"
            >
              Atualizar
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-11 cursor-pointer text-body hover:text-ink"
            >
              Ver site
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-11 cursor-pointer text-body hover:text-ink"
            >
              Sair
            </button>
          </div>
        </div>
        <nav aria-label="Seções do painel" className="shell no-scrollbar overflow-x-auto">
          <ul className="flex gap-x-3 text-[0.9375rem] sm:gap-x-8 sm:text-base">
            {TABS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={tab === id ? 'page' : undefined}
                  className={`-outline-offset-2 flex min-h-11 items-center whitespace-nowrap border-b-2 ${
                    tab === id
                      ? 'border-accent font-semibold text-ink'
                      : 'border-transparent text-body hover:text-ink'
                  }`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="shell pt-8 sm:pt-12">
        {preview && (
          <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line pb-5 text-body">
            <p>Prévia local: só os eventos registrados neste navegador.</p>
            <button
              type="button"
              onClick={() => {
                clearLocalEvents();
                setRefreshKey((key) => key + 1);
              }}
              className="btn btn-quiet btn-sm"
            >
              Limpar eventos locais
            </button>
          </div>
        )}
        {tab === 'visao-geral' && <OverviewTab refreshKey={refreshKey} />}
        {tab === 'visitantes' &&
          (preview ? (
            <>
              <h1 className="display display-lg">Visitantes</h1>
              <Empty>O histórico de visitantes só existe com o servidor ligado.</Empty>
            </>
          ) : visitorId ? (
            <VisitorDetail key={visitorId} id={visitorId} refreshKey={refreshKey} />
          ) : (
            <VisitorsTab
              refreshKey={refreshKey}
              filters={visitorFilters}
              onFilters={setVisitorFilters}
            />
          ))}
        {tab === 'leads' && <LeadsTab refreshKey={refreshKey} />}
        {tab === 'votos' && <LabVotesTab refreshKey={refreshKey} />}
        {tab === 'acessos' && <AccessTab user={user} refreshKey={refreshKey} />}
      </main>
    </div>
  );
}
