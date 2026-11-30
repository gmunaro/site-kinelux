import { useEffect, useState } from 'react';
import { Check, Copy, Download, Send, X } from 'lucide-react';
import { ANALYTICS_API_BASE } from '../lib/analytics';

export type DirectionChoice = 'A' | 'B' | 'C' | 'hybrid';

export interface LabVotePayload {
  voterName: string;
  favoriteDirection: DirectionChoice;
  ratings: { A: number; B: number; C: number };
  selectedEffects: string[];
  playerPreference: string;
  palettePreference: string;
  removeNotes: string;
  referencesNotes: string;
  generalNotes: string;
}

export interface SavedLabVote extends LabVotePayload {
  id: string;
  createdAt: string;
  syncedToServer: boolean;
}

const LOCAL_VOTES_KEY = 'kinelux_lab_votes_v1';

const DIRECTION_OPTIONS: Array<{ id: DirectionChoice; label: string; desc: string }> = [
  { id: 'A', label: 'A · Sala de Composição (DI)', desc: 'Preto puro, zero cards, pincel fluido de breakdown' },
  { id: 'B', label: 'B · Cinema Fluido 3D', desc: 'Navier-Stokes sobre o vídeo + timeline 3D de 10 anos' },
  { id: 'C', label: 'C · Galeria Editorial', desc: 'Museu de cinema, claro/escuro, tipografia protagonista' },
  { id: 'hybrid', label: 'Híbrido (misturar)', desc: 'Combinar elementos de duas ou mais direções' },
];

const EFFECT_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'hero-fluid', label: 'Fluido Navier-Stokes reativo sobre o vídeo no Hero' },
  { id: 'fluid-brush-breakdown', label: 'Pincel fluido de Breakdown (Final CGI vs Clay/Plate)' },
  { id: 'timeline-3d-videos', label: 'Timeline 3D com vídeos em movimento (história de 10 anos)' },
  { id: 'orbit-3d-reel', label: 'Órbita 3D: 8 filmes tocando juntos em volta do emblema' },
  { id: 'logo-360-opening', label: 'Logo 3D 360 da Kinelux na abertura' },
  { id: 'optical-grain-chroma', label: 'Grão 35mm + aberração cromática ótica' },
  { id: 'custom-3d-glb', label: 'Objeto 3D (.glb) autoral do estúdio interativo' },
];

const PLAYER_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'custom-r2', label: 'Player próprio 24fps (CDN / Cloudflare R2 instantâneo)' },
  { id: 'hybrid-player', label: 'Híbrido (loops instantâneos próprios + Vimeo nos filmes longos)' },
  { id: 'vimeo-only', label: 'Manter Vimeo em tudo' },
];

const PALETTE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'mono-black', label: 'Preto puro #000 + branco (monocromático)' },
  { id: 'black-micro-amber', label: 'Preto puro + âmbar cirúrgico só em 1 detalhe' },
  { id: 'light-editorial', label: 'Fundo claro editorial (papel galeria)' },
  { id: 'toggle-dark-light', label: 'Alternável entre escuro cinema e claro galeria' },
];

function loadSavedVotes(): SavedLabVote[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_VOTES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLabVote[]) : [];
  } catch {
    return [];
  }
}

function formatVoteText(vote: SavedLabVote): string {
  const dirLabel =
    DIRECTION_OPTIONS.find((d) => d.id === vote.favoriteDirection)?.label ?? vote.favoriteDirection;
  const effects = vote.selectedEffects
    .map((id) => EFFECT_OPTIONS.find((e) => e.id === id)?.label ?? id)
    .join('; ');
  const player =
    PLAYER_OPTIONS.find((p) => p.id === vote.playerPreference)?.label ?? vote.playerPreference;
  const palette =
    PALETTE_OPTIONS.find((p) => p.id === vote.palettePreference)?.label ?? vote.palettePreference;

  return [
    `VOTO DE DIRECAO ARTISTICA KINELUX (${vote.id})`,
    `Quem votou: ${vote.voterName}`,
    `Direcao favorita: ${dirLabel}`,
    `Notas: A=${vote.ratings.A}/5 | B=${vote.ratings.B}/5 | C=${vote.ratings.C}/5`,
    `Efeitos escolhidos: ${effects || 'Nenhum marcado'}`,
    `Player de video: ${player}`,
    `Paleta: ${palette}`,
    vote.removeNotes ? `Tirar do site atual: ${vote.removeNotes}` : '',
    vote.referencesNotes ? `Referencias: ${vote.referencesNotes}` : '',
    vote.generalNotes ? `Observacoes: ${vote.generalNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

interface CaioVotingDrawerProps {
  open: boolean;
  activeDirection: 'A' | 'B' | 'C';
  onClose: () => void;
}

export function CaioVotingDrawer({ open, activeDirection, onClose }: CaioVotingDrawerProps) {
  const [voterName, setVoterName] = useState('Caio Alves');
  const [favoriteDirection, setFavoriteDirection] = useState<DirectionChoice>(activeDirection);
  const [ratings, setRatings] = useState({ A: 4, B: 5, C: 4 });
  const [selectedEffects, setSelectedEffects] = useState<string[]>([
    'hero-fluid',
    'fluid-brush-breakdown',
    'logo-360-opening',
  ]);
  const [playerPreference, setPlayerPreference] = useState('custom-r2');
  const [palettePreference, setPalettePreference] = useState('mono-black');
  const [removeNotes, setRemoveNotes] = useState('');
  const [referencesNotes, setReferencesNotes] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [savedVotes, setSavedVotes] = useState<SavedLabVote[]>([]);
  const [lastSubmitted, setLastSubmitted] = useState<SavedLabVote | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSavedVotes(loadSavedVotes());
  }, []);

  useEffect(() => {
    if (open) {
      setFavoriteDirection((prev) => (prev === 'hybrid' ? prev : activeDirection));
    }
  }, [open, activeDirection]);

  if (!open) return null;

  const toggleEffect = (id: string) => {
    setSelectedEffects((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const payload: LabVotePayload = {
      voterName: voterName.trim() || 'Caio Alves',
      favoriteDirection,
      ratings,
      selectedEffects,
      playerPreference,
      palettePreference,
      removeNotes: removeNotes.trim(),
      referencesNotes: referencesNotes.trim(),
      generalNotes: generalNotes.trim(),
    };

    let voteId = `LAB-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    let createdAt = new Date().toISOString();
    let syncedToServer = false;

    if (ANALYTICS_API_BASE) {
      try {
        const res = await fetch(`${ANALYTICS_API_BASE}/api/lab/votes`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = (await res.json()) as { id?: string; createdAt?: string };
          if (data.id) voteId = data.id;
          if (data.createdAt) createdAt = data.createdAt;
          syncedToServer = true;
        }
      } catch {
        // Fallback cleanly to local storage
      }
    }

    const record: SavedLabVote = {
      ...payload,
      id: voteId,
      createdAt,
      syncedToServer,
    };

    const nextList = [record, ...savedVotes].slice(0, 20);
    setSavedVotes(nextList);
    setLastSubmitted(record);
    try {
      window.localStorage.setItem(LOCAL_VOTES_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    setSubmitting(false);
  };

  const handleCopySummary = async (vote: SavedLabVote) => {
    try {
      await navigator.clipboard.writeText(formatVoteText(vote));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = (vote: SavedLabVote) => {
    const blob = new Blob([JSON.stringify(vote, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinelux-voto-${vote.id.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voto de Direção Artística"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-white/15 bg-[#08080A] text-[#F5F3EE]">
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/50">
              REUNIAO DE DIRECAO ARTISTICA
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold uppercase tracking-wide text-white">
              Voto do Caio · v1
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de voto"
            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-white/75 hover:border-white hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {lastSubmitted && (
            <div className="border border-emerald-400/35 bg-emerald-500/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-emerald-300">
                  Voto salvo · {lastSubmitted.id}
                </p>
                <span className="font-mono text-[10px] text-emerald-200/80">
                  {lastSubmitted.syncedToServer ? 'Salvo na nuvem (D1)' : 'Salvo no navegador'}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopySummary(lastSubmitted)}
                  className="inline-flex items-center gap-1.5 border border-white/25 bg-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-black"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copiado' : 'Copiar resumo'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadJson(lastSubmitted)}
                  className="inline-flex items-center gap-1.5 border border-white/20 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-white/85 hover:border-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar JSON
                </button>
              </div>
            </div>
          )}

          {/* 1. Voter Name */}
          <div>
            <label
              htmlFor="lab-voter-name"
              className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
            >
              Quem esta votando
            </label>
            <input
              id="lab-voter-name"
              type="text"
              value={voterName}
              onChange={(e) => setVoterName(e.target.value)}
              className="mt-2 w-full border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-white focus:outline-none"
            />
          </div>

          {/* 2. Favorite Direction */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
              1. Direcao principal preferida
            </p>
            <div className="mt-2 grid gap-2">
              {DIRECTION_OPTIONS.map((opt) => {
                const active = favoriteDirection === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFavoriteDirection(opt.id)}
                    className={`border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black/50 text-white hover:border-white/40'
                    }`}
                  >
                    <p className="font-mono text-xs font-medium uppercase tracking-[0.12em]">
                      {opt.label}
                    </p>
                    <p className={`mt-0.5 text-xs ${active ? 'text-black/75' : 'text-white/55'}`}>
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Score each direction 1..5 */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
              2. Nota de 1 a 5 para cada direcao
            </p>
            <div className="mt-2 space-y-2">
              {(['A', 'B', 'C'] as const).map((dir) => (
                <div
                  key={dir}
                  className="flex items-center justify-between border border-white/12 bg-black/40 px-3 py-2"
                >
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-white/85">
                    Direcao {dir}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setRatings((prev) => ({ ...prev, [dir]: score }))}
                        className={`h-8 w-8 border font-mono text-xs transition-colors ${
                          ratings[dir] === score
                            ? 'border-white bg-white text-black'
                            : 'border-white/15 text-white/60 hover:border-white/50'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. WebGPU & CGI Effects */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
              3. Efeitos WebGPU / CGI que quer ativar
            </p>
            <div className="mt-2 space-y-1.5">
              {EFFECT_OPTIONS.map((fx) => {
                const checked = selectedEffects.includes(fx.id);
                return (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => toggleEffect(fx.id)}
                    className={`flex w-full items-center gap-3 border px-3 py-2 text-left text-xs transition-colors ${
                      checked
                        ? 'border-white/60 bg-white/10 text-white'
                        : 'border-white/12 bg-black/40 text-white/60 hover:border-white/30'
                    }`}
                  >
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center border ${
                        checked ? 'border-white bg-white text-black' : 'border-white/30'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span>{fx.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Video Player */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
              4. Hospedagem e player de video
            </p>
            <div className="mt-2 space-y-1.5">
              {PLAYER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlayerPreference(opt.id)}
                  className={`block w-full border px-3 py-2 text-left text-xs transition-colors ${
                    playerPreference === opt.id
                      ? 'border-white bg-white text-black'
                      : 'border-white/12 bg-black/40 text-white/75 hover:border-white/35'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 6. Palette */}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
              5. Paleta e atmosfera
            </p>
            <div className="mt-2 space-y-1.5">
              {PALETTE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPalettePreference(opt.id)}
                  className={`block w-full border px-3 py-2 text-left text-xs transition-colors ${
                    palettePreference === opt.id
                      ? 'border-white bg-white text-black'
                      : 'border-white/12 bg-black/40 text-white/75 hover:border-white/35'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 7. Open Notes */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="lab-remove-notes"
                className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
              >
                6. 3 coisas que voce quer tirar do site atual
              </label>
              <textarea
                id="lab-remove-notes"
                rows={2}
                value={removeNotes}
                onChange={(e) => setRemoveNotes(e.target.value)}
                placeholder="Ex.: badges amarelas, cards com borda, texto com cara de template..."
                className="mt-1.5 w-full border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-white/30 focus:border-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lab-ref-notes"
                className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
              >
                7. Links de sites ou estúdios referencia
              </label>
              <textarea
                id="lab-ref-notes"
                rows={2}
                value={referencesNotes}
                onChange={(e) => setReferencesNotes(e.target.value)}
                placeholder="Ex.: Framestore, Buck, Method, estúdio de cinema favorito..."
                className="mt-1.5 w-full border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-white/30 focus:border-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lab-general-notes"
                className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
              >
                8. Notas da reuniao / combinacoes
              </label>
              <textarea
                id="lab-general-notes"
                rows={2}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Ex.: gostei da abertura da B com o breakdown da A..."
                className="mt-1.5 w-full border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-white/30 focus:border-white focus:outline-none"
              />
            </div>
          </div>

          {savedVotes.length > 0 && (
            <div className="border-t border-white/10 pt-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
                Votos registrados neste dispositivo ({savedVotes.length})
              </p>
              <div className="mt-2 space-y-2">
                {savedVotes.slice(0, 3).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between border border-white/10 bg-black/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono text-white">{v.voterName}</span>
                      <span className="ml-2 font-mono text-[10px] text-white/50">
                        Dir {v.favoriteDirection} · A:{v.ratings.A} B:{v.ratings.B} C:{v.ratings.C}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(v)}
                      className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/70 underline hover:text-white"
                    >
                      Copiar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sticky bottom-0 -mx-5 border-t border-white/12 bg-[#08080A] px-5 py-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 bg-white px-4 py-3 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-black transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Salvando voto...' : 'Registrar voto de direcao'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
