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
  const [submittedNotified, setSubmittedNotified] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState('');

  const [form, setForm] = useState<BriefingFormData>({
    projectType: initialProjectType,
    timeline: 'this-month',
    name: '',
    company: '',
    contact: '',
    referenceUrl: '',
    notes: contextNote,
  });

  const updateForm = (patch: Partial<BriefingFormData>) => {
    setSubmittedId(null);
    setSubmitError(null);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    if (open) {
      setSubmittedId(null);
      setSubmittedNotified(false);
      setSubmitError(null);
      setHoneypot('');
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
    if (!valid || submitting || submittedId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitBriefingLead(form, locale, sourcePath, honeypot);
      if (!result.ok) {
        if (result.reason === 'rate_limited') {
          setSubmitError(
            locale === 'pt'
              ? 'Foram muitos envios seguidos. Espere um minuto ou use o botão Email abaixo.'
              : 'Too many submissions in a row. Wait a minute or use the Email button below.',
          );
        } else if (result.reason === 'invalid_fields') {
          setSubmitError(
            locale === 'pt'
              ? 'Confira nome e contato (email ou WhatsApp) antes de enviar.'
              : 'Check your name and contact (email or WhatsApp) before sending.',
          );
        } else {
          setSubmitError(
            locale === 'pt'
              ? 'O envio online está fora do ar agora. Use o botão Email ou copie o resumo abaixo.'
              : 'Online sending is down right now. Use the Email button or copy the summary below.',
          );
        }
        return;
      }
      setSubmittedId(result.id || 'OK');
      setSubmittedNotified(Boolean(result.notified));
      onTrackSubmit?.('api', form.projectType);
    } catch {
      setSubmitError(
        locale === 'pt'
          ? 'Não conseguimos enviar agora. Use o botão Email ou copie o resumo abaixo.'
          : 'We could not send it right now. Use the Email button or copy the summary below.',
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
          className="fixed inset-0 z-50 flex justify-end bg-canvas/80"
        >
          <motion.div
            ref={drawerRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[100dvh] w-full max-w-xl flex-col bg-surface"
            style={{
              paddingTop: 'var(--safe-top)',
              paddingBottom: 'var(--safe-bottom)',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-7">
              <div>
                <h2 className="display display-md">
                  {copy.briefing.title}
                </h2>
                <p className="mt-2 text-body">
                  {copy.briefing.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.briefing.close}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-ink/80 hover:text-ink"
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
                  className="flex items-start gap-3 rounded-[2px] border border-emerald-500/40 bg-emerald-950/35 p-4 text-[0.9375rem] text-emerald-100"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-semibold text-emerald-200">
                      {locale === 'pt'
                        ? `Pedido recebido. Protocolo ${submittedId}.`
                        : `Request received. Reference ${submittedId}.`}
                    </p>
                    <p className="mt-1 text-emerald-100/80">
                      {submittedNotified
                        ? locale === 'pt'
                          ? 'A produção já foi avisada. Para mandar roteiro ou referências em anexo, use o botão Email abaixo.'
                          : 'Production has been notified. To attach a script or references, use the Email button below.'
                        : locale === 'pt'
                          ? 'Seu pedido está guardado com a produção. Se tiver pressa ou roteiro em anexo, mande também pelo botão Email abaixo.'
                          : 'Your request is saved with production. If it is urgent or you have a script to attach, also use the Email button below.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Anti-spam honeypot field */}
              <input
                type="text"
                name="website"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[2px] border border-red-400/60 bg-red-950/40 p-3.5 text-[0.9375rem] text-ink"
                >
                  {submitError}
                </div>
              )}

              <fieldset className="space-y-2.5">
                <legend className="font-semibold text-ink">
                  {copy.briefing.step1}
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PROJECT_TYPES.map((opt) => {
                    const active = form.projectType === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateForm({ projectType: opt })}
                        aria-pressed={active}
                        className={`min-h-[44px] cursor-pointer rounded-[2px] border px-3.5 py-2.5 text-left text-[0.9375rem] font-medium transition-colors ${
                          active
                            ? 'border-accent bg-accent/12 text-ink'
                            : 'border-white/20 text-body hover:border-white/45 hover:text-ink'
                        }`}
                      >
                        {getProjectTypeLabel(opt, locale)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="font-semibold text-ink">
                  {copy.briefing.step2}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {TIMELINES.map((opt) => {
                    const active = form.timeline === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateForm({ timeline: opt })}
                        aria-pressed={active}
                        className={`min-h-[44px] cursor-pointer rounded-[2px] border px-3.5 py-2.5 text-left text-[0.9375rem] font-medium transition-colors ${
                          active
                            ? 'border-accent bg-accent/12 text-ink'
                            : 'border-white/20 text-body hover:border-white/45 hover:text-ink'
                        }`}
                      >
                        {getTimelineLabel(opt, locale)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-4">
                <p className="font-semibold text-ink">
                  {copy.briefing.step3}
                </p>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="block text-[0.9375rem] text-body">{copy.briefing.nameLabel}</span>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => updateForm({ name: e.target.value })}
                      placeholder={copy.briefing.namePlaceholder}
                      className="min-h-12 w-full rounded-[2px] border border-white/20 bg-canvas px-3.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="block text-[0.9375rem] text-body">
                      {copy.briefing.companyLabel}
                    </span>
                    <input
                      type="text"
                      value={form.company}
                      onChange={(e) => updateForm({ company: e.target.value })}
                      placeholder={copy.briefing.companyPlaceholder}
                      className="min-h-12 w-full rounded-[2px] border border-white/20 bg-canvas px-3.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="block text-[0.9375rem] text-body">
                    {copy.briefing.contactLabel}
                  </span>
                  <input
                    type="text"
                    required
                    value={form.contact}
                    onChange={(e) => updateForm({ contact: e.target.value })}
                    placeholder={copy.briefing.contactPlaceholder}
                    className="min-h-12 w-full rounded-[2px] border border-white/20 bg-canvas px-3.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-[0.9375rem] text-body">
                    {copy.briefing.referenceLabel}
                  </span>
                  <input
                    type="text"
                    inputMode="url"
                    value={form.referenceUrl}
                    onChange={(e) => updateForm({ referenceUrl: e.target.value })}
                    placeholder={copy.briefing.referencePlaceholder}
                    className="min-h-12 w-full rounded-[2px] border border-white/20 bg-canvas px-3.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-[0.9375rem] text-body">{copy.briefing.notesLabel}</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => updateForm({ notes: e.target.value })}
                    placeholder={copy.briefing.notesPlaceholder}
                    className="w-full rounded-[2px] border border-white/20 bg-canvas p-3.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
            </form>

            {/* Footer actions */}
            <div className="space-y-3 border-t border-line px-5 py-4 sm:px-7">
              {!valid && (
                <p className="text-[0.9375rem] text-body">
                  {copy.briefing.validationHint}
                </p>
              )}

              <button
                type="submit"
                form="kinelux-brief-form"
                disabled={!valid || submitting || Boolean(submittedId)}
                className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-base font-semibold transition-colors ${
                  valid && !submitting && !submittedId
                    ? 'cursor-pointer bg-accent text-accent-ink hover:bg-[#ffbd52]'
                    : 'cursor-not-allowed bg-white/10 text-ink/55'
                }`}
              >
                <Send className="h-4 w-4" />
                <span>
                  {submittedId
                    ? locale === 'pt'
                      ? 'Pedido recebido'
                      : 'Request received'
                    : submitting
                      ? locale === 'pt'
                        ? 'Enviando...'
                        : 'Sending...'
                      : locale === 'pt'
                        ? 'Enviar pedido'
                        : 'Send request'}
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
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[2px] border px-3 text-[0.9375rem] font-medium transition-colors ${
                    valid
                      ? 'cursor-pointer border-white/20 text-ink hover:border-white/45'
                      : 'cursor-not-allowed border-white/10 text-ink/45'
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
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/20 px-3 text-[0.9375rem] font-medium text-ink transition-colors hover:border-white/45"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/20 px-3 text-[0.9375rem] font-medium text-ink transition-colors hover:border-white/45"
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.9375rem] text-body">
                <span>{copy.briefing.directLabel}</span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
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
