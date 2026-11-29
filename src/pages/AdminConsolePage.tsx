import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Download,
  Inbox,
  Lock,
  LogOut,
  Monitor,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  AdminUser,
  AnalyticsSummary,
  AuthAuditEntry,
  WhitelistEntry,
  WhitelistRole,
} from '../lib/adminApi';
import {
  addWhitelistEntry,
  fetchAnalyticsSummary,
  fetchSessionUser,
  fetchWhitelistEntries,
  getOAuthLoginUrl,
  isLiveBackendConfigured,
  logoutSession,
  removeWhitelistEntry,
} from '../lib/adminApi';
import { clearLocalEvents } from '../lib/analytics';

interface AdminConsolePageProps {
  onExit: () => void;
}

export default function AdminConsolePage({ onExit }: AdminConsolePageProps) {
  const liveBackend = isLiveBackendConfigured();
  const [checkingAuth, setCheckingAuth] = useState(liveBackend);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<'analytics' | 'leads' | 'whitelist'>('analytics');
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [leadsPage, setLeadsPage] = useState(1);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [audit, setAudit] = useState<AuthAuditEntry[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<WhitelistRole>('admin');
  const [wlMessage, setWlMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get('auth_error');
    if (errParam === 'not_whitelisted') {
      setAuthError('Acesso negado: sua conta Google não está na whitelist autorizada.');
    } else if (errParam === 'revoked') {
      setAuthError('Acesso negado: sua conta foi revogada na whitelist.');
    } else if (errParam === 'unverified_email') {
      setAuthError('Acesso negado: o email da conta Google precisa estar verificado.');
    } else if (errParam === 'oauth_not_configured') {
      setAuthError(
        'Worker ativo, mas GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET ainda precisam ser gravados no Cloudflare Worker.',
      );
    } else if (errParam === 'oauth_cancelled') {
      setAuthError('Login Google cancelado.');
    } else if (errParam) {
      setAuthError(`Falha na autenticação OAuth (${errParam}).`);
    }
  }, []);

  useEffect(() => {
    if (!liveBackend) return;
    let active = true;
    fetchSessionUser()
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [liveBackend]);

  const refreshData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [s, wl] = await Promise.all([
        fetchAnalyticsSummary(rangeDays, leadsPage, 50),
        fetchWhitelistEntries(),
      ]);
      setSummary(s);
      setWhitelist(wl.entries);
      setAudit(wl.audit);
    } catch (err) {
      setWlMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar dados',
      });
    } finally {
      setLoadingData(false);
    }
  }, [rangeDays, leadsPage, user]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const handleOAuthLogin = () => {
    const returnTo = window.location.href.split('?')[0] ?? window.location.href;
    window.location.href = getOAuthLoginUrl(returnTo);
  };

  const handleOpenPreview = () => {
    if (liveBackend) return;
    setUser({
      email: 'owner@example.com',
      name: 'Preview Local (Sem Worker conectado)',
      role: 'owner',
      mode: 'local-preview',
    });
  };

  const handleLogout = async () => {
    if (liveBackend) {
      await logoutSession();
    }
    setUser(null);
    setSummary(null);
  };

  const handleAddWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    setWlMessage(null);
    try {
      const updated = await addWhitelistEntry(
        newEmail,
        newName,
        newRole,
        user?.email ?? 'owner@example.com',
      );
      setWhitelist(updated);
      setNewEmail('');
      setNewName('');
      setWlMessage({ kind: 'ok', text: 'Email adicionado à whitelist OAuth.' });
    } catch (err) {
      setWlMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao adicionar email',
      });
    }
  };

  const handleRemoveWhitelist = async (email: string) => {
    setWlMessage(null);
    try {
      const updated = await removeWhitelistEntry(email);
      setWhitelist(updated);
      setWlMessage({ kind: 'ok', text: `${email} removido da whitelist.` });
    } catch (err) {
      setWlMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover email',
      });
    }
  };

  const handleExportJson = () => {
    if (!summary) return;
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinelux-analytics-${rangeDays}d.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-[#070709] p-6">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#B8B5AD]">
          Verificando sessão OAuth...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-[#070709] px-4 py-12">
        <div className="w-full max-w-md rounded-[2px] border border-white/15 bg-[#0F1014] p-7 sm:p-9">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
              <Lock className="h-3.5 w-3.5" />
              <span>KINELUX OPS CONSOLE</span>
            </span>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#9B978F] hover:text-[#F5F3EE]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Site</span>
            </button>
          </div>

          <h1 className="mt-4 font-display text-4xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
            ACESSO RESTRITO
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#B8B5AD]">
            Painel privado de analytics, leads e gestão de whitelist OAuth. Apenas contas Google
            verificadas na whitelist do servidor podem autenticar.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-[2px] border border-red-500/40 bg-red-950/35 p-3.5 text-xs text-red-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{authError}</span>
            </div>
          )}

          <div className="mt-6 space-y-3">
            {liveBackend ? (
              <button
                type="button"
                onClick={handleOAuthLogin}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[2px] bg-[#F7A828] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Entrar com Google OAuth</span>
              </button>
            ) : (
              <>
                <div className="rounded-[2px] border border-[#F7A828]/30 bg-[#F7A828]/8 p-3.5 text-xs leading-relaxed text-[#E2DFD7]">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F7A828]">
                    MODO PREVIEW ESTÁTICO
                  </p>
                  <p className="mt-1.5 text-[#B8B5AD]">
                    A variável <code className="text-[#F5F3EE]">VITE_ANALYTICS_API_URL</code> não
                    está configurada neste build. Em produção com Worker ativo, o login Google
                    OAuth contra a whitelist é obrigatório.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenPreview}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
                >
                  <BarChart3 className="h-4 w-4" />
                  <span>Abrir Preview Local (Eventos desta sessão)</span>
                </button>
              </>
            )}
          </div>

          <p className="mt-6 border-t border-white/10 pt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[#9B978F]">
            ROTA OCULTA · NOINDEX · WHITELIST SERVER-SIDE
          </p>
        </div>
      </div>
    );
  }

  const maxDailyViews = Math.max(1, ...(summary?.dailySeries.map((d) => d.views) ?? [1]));
  const totalDevices = summary
    ? summary.devices.mobile + summary.devices.tablet + summary.devices.desktop
    : 0;
  const totalLocales = summary ? summary.locales.pt + summary.locales.en : 0;
  const leadsList = summary?.leads ?? [];

  return (
    <div className="min-h-[100svh] bg-[#070709] pb-16 text-[#F5F3EE]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070709]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0F1014] px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B5AD] hover:text-[#F5F3EE]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Site</span>
            </button>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#F7A828]">
                KINELUX OPS · {user.mode === 'oauth-live' ? 'OAUTH ATIVO' : 'PREVIEW LOCAL'} ·{' '}
                {user.role.toUpperCase()}
              </p>
              <p className="text-xs text-[#B8B5AD]">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Seções do console"
              className="flex rounded-[2px] border border-white/12 bg-[#0F1014] p-0.5 font-mono text-[11px]"
            >
              <button
                type="button"
                aria-pressed={tab === 'analytics'}
                onClick={() => setTab('analytics')}
                className={`min-h-[34px] cursor-pointer rounded-[2px] px-3 uppercase tracking-[0.1em] ${
                  tab === 'analytics'
                    ? 'bg-[#F7A828] font-semibold text-[#070709]'
                    : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                Analytics
              </button>
              <button
                type="button"
                aria-pressed={tab === 'leads'}
                onClick={() => setTab('leads')}
                className={`min-h-[34px] cursor-pointer rounded-[2px] px-3 uppercase tracking-[0.1em] ${
                  tab === 'leads'
                    ? 'bg-[#F7A828] font-semibold text-[#070709]'
                    : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                Leads ({summary?.leadsTotal ?? leadsList.length})
              </button>
              <button
                type="button"
                aria-pressed={tab === 'whitelist'}
                onClick={() => setTab('whitelist')}
                className={`min-h-[34px] cursor-pointer rounded-[2px] px-3 uppercase tracking-[0.1em] ${
                  tab === 'whitelist'
                    ? 'bg-[#F7A828] font-semibold text-[#070709]'
                    : 'text-[#B8B5AD] hover:text-[#F5F3EE]'
                }`}
              >
                Whitelist ({whitelist.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loadingData}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0F1014] px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-[#F5F3EE] hover:border-[#F7A828]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Atualizar</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0F1014] px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-[#B8B5AD] hover:border-red-400/50 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 pt-8 sm:px-6 lg:px-8">
        {user.mode === 'local-preview' && (
          <div className="mb-6 flex flex-col justify-between gap-3 rounded-[2px] border border-[#F7A828]/35 bg-[#F7A828]/8 p-4 text-xs sm:flex-row sm:items-center">
            <p className="text-[#E2DFD7]">
              <strong className="text-[#F7A828]">Preview local ativo:</strong> exibindo os eventos
              reais coletados neste navegador.
            </p>
            <button
              type="button"
              onClick={() => {
                clearLocalEvents();
                void refreshData();
              }}
              className="shrink-0 cursor-pointer rounded-[2px] border border-white/20 bg-[#0F1014] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#B8B5AD] hover:text-[#F5F3EE]"
            >
              Limpar buffer local
            </button>
          </div>
        )}

        {tab === 'analytics' && summary && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {([7, 30, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setRangeDays(days)}
                    className={`min-h-[36px] cursor-pointer rounded-[2px] border px-3 font-mono text-[11px] uppercase tracking-[0.12em] ${
                      rangeDays === days
                        ? 'border-[#F7A828] bg-[#F7A828] font-semibold text-[#070709]'
                        : 'border-white/15 bg-[#0F1014] text-[#B8B5AD]'
                    }`}
                  >
                    {days}D
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0F1014] px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B5AD] hover:border-[#F7A828] hover:text-[#F5F3EE]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar JSON</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Pageviews', value: summary.totals.pageViews },
                { label: 'Visitantes únicos', value: summary.totals.uniqueVisitors },
                { label: 'Sessões', value: summary.totals.sessions },
                {
                  label: 'Plays (Reel + Filmes)',
                  value: summary.totals.showreelPlays + summary.totals.videoPlays,
                },
                {
                  label: 'Leads (Brief + Email)',
                  value: summary.totals.briefingSubmits + summary.totals.emailCopies,
                },
                { label: 'Conversão', value: `${summary.totals.conversionRate}%`, accent: true },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-[2px] border border-white/10 bg-[#0F1014] p-4"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9B978F]">
                    {kpi.label}
                  </p>
                  <p
                    className={`mt-2 font-display text-4xl font-semibold ${
                      kpi.accent ? 'text-[#F7A828]' : 'text-[#F5F3EE]'
                    }`}
                  >
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5 lg:col-span-8">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                    TRÁFEGO & CONVERSÕES DIÁRIAS
                  </p>
                  <span className="font-mono text-[10px] text-[#9B978F]">
                    BARRAS: PAGEVIEWS · ÂMBAR: LEADS
                  </span>
                </div>

                <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-2">
                  {summary.dailySeries.map((day) => {
                    const heightPct = Math.max(4, Math.round((day.views / maxDailyViews) * 100));
                    return (
                      <div
                        key={day.date}
                        className="flex flex-1 flex-col items-center gap-1.5"
                        title={`${day.date}: ${day.views} views, ${day.leads} leads`}
                      >
                        <div className="flex h-36 w-full items-end justify-center gap-0.5">
                          <div
                            className="w-full max-w-[22px] rounded-t-[2px] bg-white/25 transition-all"
                            style={{ height: `${heightPct}%` }}
                          />
                          {day.leads > 0 && (
                            <div
                              className="w-2 rounded-t-[2px] bg-[#F7A828]"
                              style={{ height: `${Math.min(100, day.leads * 25)}%` }}
                            />
                          )}
                        </div>
                        <span className="font-mono text-[9px] text-[#9B978F]">
                          {day.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5 lg:col-span-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  FUNIL DE INTERESSE & LEAD
                </p>
                <div className="mt-5 space-y-4">
                  {[
                    { label: 'Sessões iniciadas', val: summary.totals.sessions },
                    {
                      label: 'Showreel / Vídeos assistidos',
                      val: summary.totals.showreelPlays + summary.totals.videoPlays,
                    },
                    { label: 'Breakdown VFX arrastado', val: summary.totals.breakdownInteractions },
                    { label: 'Mini-briefing aberto', val: summary.totals.briefingOpens },
                    {
                      label: 'Briefing enviado / Email copiado',
                      val: summary.totals.briefingSubmits + summary.totals.emailCopies,
                      highlight: true,
                    },
                  ].map((step) => {
                    const base = Math.max(1, summary.totals.sessions);
                    const pct = Math.min(100, Math.round((step.val / base) * 100));
                    return (
                      <div key={step.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#B8B5AD]">{step.label}</span>
                          <span className="font-mono text-[#F5F3EE]">{step.val}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                          <div
                            className={`h-full ${step.highlight ? 'bg-[#F7A828]' : 'bg-white/45'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9B978F]">
                  TELAS / DISPOSITIVOS
                </p>
                <div className="mt-4 space-y-3 text-sm">
                  {(
                    [
                      ['mobile', 'Smartphone', Smartphone],
                      ['tablet', 'Tablet / Dobrável', Tablet],
                      ['desktop', 'Desktop / 4K', Monitor],
                    ] as const
                  ).map(([key, label, Icon]) => {
                    const count = summary.devices[key];
                    const pct = totalDevices ? Math.round((count / totalDevices) * 100) : 0;
                    return (
                      <div key={key} className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-[#B8B5AD]">
                          <Icon className="h-4 w-4 text-[#F7A828]" />
                          {label}
                        </span>
                        <span className="font-mono text-xs text-[#F5F3EE]">
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 border-t border-white/10 pt-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9B978F]">
                    IDIOMA
                  </p>
                  <div className="mt-2 flex gap-3 font-mono text-xs">
                    <span>
                      PT: {summary.locales.pt} (
                      {totalLocales ? Math.round((summary.locales.pt / totalLocales) * 100) : 0}%)
                    </span>
                    <span className="text-white/25">|</span>
                    <span>
                      EN: {summary.locales.en} (
                      {totalLocales ? Math.round((summary.locales.en / totalLocales) * 100) : 0}%)
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9B978F]">
                  TOP PÁGINAS
                </p>
                <ul className="mt-4 space-y-2.5 text-xs">
                  {summary.topPages.length === 0 ? (
                    <li className="text-[#9B978F]">Sem dados ainda.</li>
                  ) : (
                    summary.topPages.map((p) => (
                      <li key={p.path} className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[#E2DFD7]">{p.path}</span>
                        <span className="font-mono text-[#F7A828]">{p.views}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9B978F]">
                  FILMES & CASES MAIS VISTOS
                </p>
                <ul className="mt-4 space-y-2.5 text-xs">
                  {summary.topProjects.length === 0 ? (
                    <li className="text-[#9B978F]">Nenhum clique em projeto ainda.</li>
                  ) : (
                    summary.topProjects.map((item) => (
                      <li key={item.label} className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[#E2DFD7]">
                          <Play className="h-3 w-3 shrink-0 text-[#F7A828]" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="font-mono text-[#F7A828]">{item.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9B978F]">
                  ORIGENS & UTMS
                </p>
                <ul className="mt-4 space-y-2.5 text-xs">
                  {summary.referrers.length === 0 ? (
                    <li className="text-[#9B978F]">Sem origens registradas.</li>
                  ) : (
                    summary.referrers.map((r) => (
                      <li key={r.source} className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[#E2DFD7]">{r.source}</span>
                        <span className="font-mono text-[#F7A828]">{r.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>

            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#F7A828]" />
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  EVENTOS RECENTES ({summary.recentEvents.length})
                </p>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left font-mono text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase tracking-[0.12em] text-[#9B978F]">
                    <tr>
                      <th className="py-2 pr-4">Horário</th>
                      <th className="py-2 pr-4">Evento</th>
                      <th className="py-2 pr-4">Página</th>
                      <th className="py-2 pr-4">Tela</th>
                      <th className="py-2 pr-4">Idioma</th>
                      <th className="py-2">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 text-[#B8B5AD]">
                    {summary.recentEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5 pr-4 text-[#9B978F]">
                          {ev.timestamp.slice(11, 19)}
                        </td>
                        <td className="py-2.5 pr-4 text-[#F7A828]">{ev.event}</td>
                        <td className="py-2.5 pr-4 text-[#F5F3EE]">{ev.path}</td>
                        <td className="py-2.5 pr-4">
                          {ev.device} ({ev.viewport})
                        </td>
                        <td className="py-2.5 pr-4 uppercase">{ev.locale}</td>
                        <td className="max-w-xs truncate py-2.5 text-[#9B978F]">
                          {ev.meta ? JSON.stringify(ev.meta) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Captured Leads Tab */}
        {tab === 'leads' && (
          <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="h-5 w-5 text-[#F7A828]" />
                <h2 className="font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                  BRIEFINGS RECEBIDOS ({summary?.leadsTotal ?? leadsList.length})
                </h2>
              </div>
              {(summary?.leadsTotal ?? 0) > 50 && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <button
                    type="button"
                    disabled={leadsPage <= 1 || loadingData}
                    onClick={() => setLeadsPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] cursor-pointer rounded-[2px] border border-white/15 bg-[#16181F] px-3 text-[#F5F3EE] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <span className="text-[#9B978F]">
                    Página {leadsPage} / {Math.max(1, Math.ceil((summary?.leadsTotal ?? 0) / 50))}
                  </span>
                  <button
                    type="button"
                    disabled={leadsPage * 50 >= (summary?.leadsTotal ?? 0) || loadingData}
                    onClick={() => setLeadsPage((p) => p + 1)}
                    className="min-h-[36px] cursor-pointer rounded-[2px] border border-white/15 bg-[#16181F] px-3 text-[#F5F3EE] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Próxima
                  </button>
                </div>
              )}
            </div>
            <p className="mt-1 text-xs text-[#B8B5AD]">
              Leads capturados diretamente pelo mini-briefing no servidor (Cloudflare D1), mesmo
              quando o visitante não tem cliente de email configurado.
            </p>

            {summary?.leadsRedacted || user.role === 'viewer' ? (
              <p className="mt-6 font-mono text-xs text-[#9B978F]">
                O perfil viewer não tem permissão para visualizar dados de contato dos leads.
              </p>
            ) : leadsList.length === 0 ? (
              <p className="mt-6 font-mono text-xs text-[#9B978F]">
                Nenhum briefing recebido ainda.
              </p>
            ) : (
              <div className="mt-6 space-y-4">
                {leadsList.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-[2px] border border-white/10 bg-[#16181F] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#F7A828]">{lead.id}</span>
                        <span className="font-semibold text-[#F5F3EE]">{lead.name}</span>
                        {lead.company && <span className="text-[#B8B5AD]">· {lead.company}</span>}
                      </div>
                      <span className="font-mono text-[10px] text-[#9B978F]">
                        {lead.createdAt}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-[#E2DFD7]">
                      {lead.contact} · {lead.projectType} · {lead.timeline}
                    </p>
                    {lead.referenceUrl && (
                      <p className="mt-1.5 break-all font-mono text-[11px] text-[#B8B5AD]">
                        Referência:{' '}
                        {/^https?:\/\//i.test(lead.referenceUrl) ? (
                          <a
                            href={lead.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#F7A828] underline"
                          >
                            {lead.referenceUrl}
                          </a>
                        ) : (
                          <span>{lead.referenceUrl}</span>
                        )}
                      </p>
                    )}
                    {lead.notes && <p className="mt-2 text-[#B8B5AD]">{lead.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Whitelist OAuth & Audit Tab */}
        {tab === 'whitelist' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#F7A828]" />
                  <h2 className="font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                    WHITELIST OAUTH (GOOGLE)
                  </h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#B8B5AD]">
                  Somente contas Google com email verificado presentes nesta tabela recebem sessão
                  HttpOnly no Cloudflare Worker. Apenas owners podem conceder ou revogar o papel
                  owner.
                </p>

                {wlMessage && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-4 flex items-center gap-2 rounded-[2px] border p-3 text-xs ${
                      wlMessage.kind === 'ok'
                        ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200'
                        : 'border-red-500/35 bg-red-950/35 text-red-200'
                    }`}
                  >
                    {wlMessage.kind === 'ok' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-red-400" />
                    )}
                    <span>{wlMessage.text}</span>
                  </div>
                )}

                <div className="mt-5 divide-y divide-white/10">
                  {whitelist.map((entry) => (
                    <div
                      key={entry.email}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm text-[#F5F3EE]">{entry.email}</span>
                          <span className="rounded-[2px] border border-[#F7A828]/40 bg-[#F7A828]/12 px-2 py-0.5 font-mono text-[10px] uppercase text-[#F7A828]">
                            {entry.role}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#9B978F]">
                          {entry.displayName} · adicionado por {entry.addedBy}
                        </p>
                      </div>

                      {user.role !== 'viewer' &&
                        entry.email !== user.email &&
                        (entry.role !== 'owner' || user.role === 'owner') && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveWhitelist(entry.email)}
                            aria-label={`Remover ${entry.email}`}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-[2px] border border-white/12 bg-[#16181F] px-3 font-mono text-[10px] uppercase text-[#B8B5AD] hover:border-red-500/50 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              </div>

              {user.role !== 'viewer' && (
                <form
                  onSubmit={(e) => void handleAddWhitelist(e)}
                  className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[#F7A828]" />
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                      ADICIONAR EMAIL NA WHITELIST
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="email"
                      required
                      aria-label="Email para whitelist OAuth"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="usuario@empresa.com.br"
                      className="min-h-[42px] rounded-[2px] border border-white/15 bg-[#16181F] px-3 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Nome de exibição"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nome de exibição"
                      className="min-h-[42px] rounded-[2px] border border-white/15 bg-[#16181F] px-3 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                    />
                    <select
                      aria-label="Papel de permissão"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as WhitelistRole)}
                      className="min-h-[42px] rounded-[2px] border border-white/15 bg-[#16181F] px-3 text-sm text-[#F5F3EE] focus:border-[#F7A828] focus:outline-none"
                    >
                      <option value="admin">admin</option>
                      <option value="viewer">viewer</option>
                      {user.role === 'owner' && <option value="owner">owner</option>}
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#F7A828] px-5 text-xs font-semibold uppercase tracking-[0.12em] text-[#070709] hover:bg-[#ffba47]"
                  >
                    <span>Autorizar email</span>
                  </button>
                </form>
              )}
            </div>

            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6 lg:col-span-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                AUDITORIA DE LOGIN & WHITELIST
              </p>
              <div className="mt-4 space-y-3">
                {audit.length === 0 ? (
                  <p className="text-xs text-[#9B978F]">Nenhum evento registrado ainda.</p>
                ) : (
                  audit.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[2px] border border-white/8 bg-[#16181F] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#F5F3EE]">{item.email}</span>
                        <span
                          className={`rounded-[2px] px-2 py-0.5 font-mono text-[10px] uppercase ${
                            item.allowed
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {item.allowed ? 'ALLOW' : 'DENY'}
                        </span>
                      </div>
                      <p className="mt-1 text-[#B8B5AD]">{item.reason}</p>
                      <p className="mt-1 font-mono text-[10px] text-[#9B978F]">
                        {item.provider} · {item.timestamp}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
