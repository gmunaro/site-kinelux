import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, MessageCircle, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { BriefingFormData, Locale, ProjectTypeOption, TimelineOption } from '../types';
import { getCopy } from '../data/i18n';
import {
  STUDIO_EMAIL,
  buildMailtoHref,
  buildWhatsappHref,
  formatBriefingSummary,
  getProjectTypeLabel,
  getTimelineLabel,
  isBriefingValid,
  submitBriefingLead,
} from '../lib/briefing';
import { useFocusTrap } from '../lib/useFocusTrap';

interface BriefingDrawerProps {
  open: boolean;
  locale: Locale;
  sourcePath: string;
  initialProjectType?: ProjectTypeOption;
  contextNote?: string;
  onClose: () => void;
  onTrackSubmit?: (method: 'api' | 'email' | 'whatsapp' | 'copy', projectType: ProjectTypeOption) => void;
  onTrackEmailCopy?: () => void;
}

const PROJECT_TYPES: ProjectTypeOption[] = [
  'commercial-3d',
  'vfx-film',
  'event-atmos',
  'inhouse-collab',
];

const TIMELINES: TimelineOption[] = ['urgent', 'this-month', 'quarter', 'bidding'];

export function BriefingDrawer({
  open,
  locale,
  sourcePath,
  initialProjectType = 'commercial-3d',
  contextNote = '',
  onClose,
  onTrackSubmit,
  onTrackEmailCopy,
}: BriefingDrawerProps) {
  const copy = getCopy(locale);
  const drawerRef = useRef<HTMLDivElement>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState<BriefingFormData>({
    projectType: initialProjectType,
    timeline: 'this-month',
    name: '',
    company: '',
    contact: '',
    referenceUrl: '',
    notes: contextNote,
  });

  useEffect(() => {
    if (open) {
      setSubmittedId(null);
      setSubmitError(null);
      setForm((prev) => ({
        ...prev,
        projectType: initialProjectType,
        notes: contextNote || prev.notes,
      }));
    }
  }, [open, initialProjectType, contextNote]);

  useFocusTrap(drawerRef, open, onClose);

  const valid = isBriefingValid(form);
  const whatsappHref = valid ? buildWhatsappHref(form, locale) : null;

  const handleServerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitBriefingLead(form, locale, sourcePath);
      setSubmittedId(result.id || 'OK');
      onTrackSubmit?.('api', form.projectType);
    } catch {
      setSubmitError(
        locale === 'pt'
          ? 'Não foi possível enviar online agora. Use o botão Email ou Copiar resumo abaixo.'
          : 'Could not reach the server right now. Use Email or Copy summary below.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    const summary = formatBriefingSummary(form, locale);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      onTrackSubmit?.('copy', form.projectType);
      setTimeout(() => setCopiedSummary(false), 2600);
    } catch {
      // ignore
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_EMAIL);
      setCopiedEmail(true);
      onTrackEmailCopy?.();
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={copy.briefing.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#070709]/80 backdrop-blur-sm"
        >
          <motion.div
            ref={drawerRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[100dvh] w-full max-w-xl flex-col border-l border-white/15 bg-[#0B0C10]"
            style={{
              paddingTop: 'var(--safe-top)',
              paddingBottom: 'var(--safe-bottom)',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-7">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
                  KINELUX STUDIOS · SP
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                  {copy.briefing.title}
                </h2>
                <p className="mt-1 text-xs text-[#B8B5AD] sm:text-sm">
                  {copy.briefing.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.briefing.close}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-white/15 bg-[#16181F] text-[#F5F3EE] hover:border-[#F7A828] hover:text-[#F7A828]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form body */}
            <form
              id="kinelux-brief-form"
              onSubmit={(e) => void handleServerSubmit(e)}
              className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7"
            >
              {submittedId && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-3 rounded-[2px] border border-emerald-500/40 bg-emerald-950/35 p-4 text-xs text-emerald-100"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-semibold text-emerald-200">
                      {locale === 'pt'
                        ? `Briefing registrado (${submittedId}).`
                        : `Brief received (${submittedId}).`}
                    </p>
                    <p className="mt-1 text-emerald-100/80">
                      {locale === 'pt'
                        ? 'Nossa produção executiva já recebeu seu contato. Se quiser anexar roteiros grandes agora, use o botão Email abaixo.'
                        : 'Our executive production team has your details. Use the Email button below if you want to attach large files.'}
                    </p>
                  </div>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[2px] border border-amber-500/40 bg-amber-950/35 p-3.5 text-xs text-amber-200"
                >
                  {submitError}
                </div>
              )}

              <fieldset className="space-y-2.5">
                <legend className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  {copy.briefing.step1}
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PROJECT_TYPES.map((opt) => {
                    const active = form.projectType === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, projectType: opt }))}
                        aria-pressed={active}
                        className={`min-h-[44px] cursor-pointer rounded-[2px] border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#F7A828] bg-[#F7A828]/15 text-[#F5F3EE]'
                            : 'border-white/12 bg-[#12141B] text-[#B8B5AD] hover:border-white/30 hover:text-[#F5F3EE]'
                        }`}
                      >
                        {getProjectTypeLabel(opt, locale)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  {copy.briefing.step2}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {TIMELINES.map((opt) => {
                    const active = form.timeline === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, timeline: opt }))}
                        aria-pressed={active}
                        className={`min-h-[42px] cursor-pointer rounded-[2px] border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-[#F7A828] bg-[#F7A828]/15 text-[#F5F3EE]'
                            : 'border-white/12 bg-[#12141B] text-[#B8B5AD] hover:border-white/30 hover:text-[#F5F3EE]'
                        }`}
                      >
                        {getTimelineLabel(opt, locale)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  {copy.briefing.step3}
                </p>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="block text-xs text-[#B8B5AD]">{copy.briefing.nameLabel}</span>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={copy.briefing.namePlaceholder}
                      className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="block text-xs text-[#B8B5AD]">
                      {copy.briefing.companyLabel}
                    </span>
                    <input
                      type="text"
                      value={form.company}
                      onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                      placeholder={copy.briefing.companyPlaceholder}
                      className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="block text-xs text-[#B8B5AD]">
                    {copy.briefing.contactLabel}
                  </span>
                  <input
                    type="text"
                    required
                    value={form.contact}
                    onChange={(e) => setForm((p) => ({ ...p, contact: e.target.value }))}
                    placeholder={copy.briefing.contactPlaceholder}
                    className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs text-[#B8B5AD]">
                    {copy.briefing.referenceLabel}
                  </span>
                  <input
                    type="url"
                    value={form.referenceUrl}
                    onChange={(e) => setForm((p) => ({ ...p, referenceUrl: e.target.value }))}
                    placeholder={copy.briefing.referencePlaceholder}
                    className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs text-[#B8B5AD]">{copy.briefing.notesLabel}</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder={copy.briefing.notesPlaceholder}
                    className="w-full rounded-[2px] border border-white/15 bg-[#12141B] p-3.5 text-sm text-[#F5F3EE] placeholder:text-[#9B978F] focus:border-[#F7A828] focus:outline-none"
                  />
                </label>
              </div>
            </form>

            {/* Footer actions */}
            <div className="space-y-3 border-t border-white/10 bg-[#070709] px-5 py-4 sm:px-7">
              {!valid && (
                <p className="font-mono text-[11px] text-[#9B978F]">
                  {copy.briefing.validationHint}
                </p>
              )}

              <button
                type="submit"
                form="kinelux-brief-form"
                disabled={!valid || submitting}
                className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-semibold uppercase tracking-[0.14em] transition-colors ${
                  valid && !submitting
                    ? 'cursor-pointer bg-[#F7A828] text-[#070709] hover:bg-[#ffba47]'
                    : 'cursor-not-allowed bg-white/10 text-white/40'
                }`}
              >
                <Send className="h-4 w-4" />
                <span>
                  {submitting
                    ? locale === 'pt'
                      ? 'Enviando...'
                      : 'Sending...'
                    : locale === 'pt'
                      ? 'Enviar briefing para a produção'
                      : 'Send brief to production'}
                </span>
              </button>

              <div className={`grid gap-2 ${whatsappHref ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <a
                  href={valid ? buildMailtoHref(form, locale) : undefined}
                  aria-disabled={!valid}
                  onClick={(e) => {
                    if (!valid) {
                      e.preventDefault();
                      return;
                    }
                    onTrackSubmit?.('email', form.projectType);
                  }}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] border px-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors ${
                    valid
                      ? 'cursor-pointer border-white/20 bg-[#12141B] text-[#F5F3EE] hover:border-[#F7A828]'
                      : 'cursor-not-allowed border-white/10 bg-white/5 text-white/35'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email</span>
                </a>

                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onTrackSubmit?.('whatsapp', form.projectType)}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-white/20 bg-[#12141B] px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-[#F5F3EE] transition-colors hover:border-[#F7A828]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-white/20 bg-[#12141B] px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-[#B8B5AD] transition-colors hover:border-white/35 hover:text-[#F5F3EE]"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span role="status" aria-live="polite">
                        {copy.briefing.copiedSummary}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{locale === 'pt' ? 'Copiar' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#9B978F]">
                <span>{copy.briefing.directLabel}</span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 font-mono text-[11px] text-[#F5F3EE] hover:text-[#F7A828]"
                >
                  <span>{STUDIO_EMAIL}</span>
                  {copiedEmail ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
