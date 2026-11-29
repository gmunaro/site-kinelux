import { useEffect, useState } from 'react';
import { Check, Copy, Mail, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { BriefingFormData, Locale, ProjectTypeOption, TimelineOption } from '../types';
import { getCopy } from '../data/i18n';
import {
  STUDIO_EMAIL,
  buildMailtoHref,
  formatBriefingSummary,
  getProjectTypeLabel,
  getTimelineLabel,
  isBriefingValid,
} from '../lib/briefing';

interface BriefingDrawerProps {
  open: boolean;
  locale: Locale;
  initialProjectType?: ProjectTypeOption;
  contextNote?: string;
  onClose: () => void;
  onTrackSubmit?: (method: 'email' | 'copy', projectType: ProjectTypeOption) => void;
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
  initialProjectType = 'commercial-3d',
  contextNote = '',
  onClose,
  onTrackSubmit,
  onTrackEmailCopy,
}: BriefingDrawerProps) {
  const copy = getCopy(locale);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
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
      setForm((prev) => ({
        ...prev,
        projectType: initialProjectType,
        notes: contextNote || prev.notes,
      }));
    }
  }, [open, initialProjectType, contextNote]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const valid = isBriefingValid(form);

  const handleCopySummary = async () => {
    const summary = formatBriefingSummary(form, locale);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      onTrackSubmit?.('copy', form.projectType);
      setTimeout(() => setCopiedSummary(false), 2600);
    } catch {
      // Fallback ignored if clipboard blocked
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
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7">
              {/* Step 1: Project type */}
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

              {/* Step 2: Timeline */}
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

              {/* Step 3: Contact details */}
              <div className="space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F5F3EE]">
                  {copy.briefing.step3}
                </p>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="block text-xs text-[#B8B5AD]">{copy.briefing.nameLabel}</span>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={copy.briefing.namePlaceholder}
                      className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#7A7770] focus:border-[#F7A828] focus:outline-none"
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
                      className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#7A7770] focus:border-[#F7A828] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="block text-xs text-[#B8B5AD]">
                    {copy.briefing.contactLabel}
                  </span>
                  <input
                    type="text"
                    value={form.contact}
                    onChange={(e) => setForm((p) => ({ ...p, contact: e.target.value }))}
                    placeholder={copy.briefing.contactPlaceholder}
                    className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#7A7770] focus:border-[#F7A828] focus:outline-none"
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
                    className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#12141B] px-3.5 text-sm text-[#F5F3EE] placeholder:text-[#7A7770] focus:border-[#F7A828] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs text-[#B8B5AD]">{copy.briefing.notesLabel}</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder={copy.briefing.notesPlaceholder}
                    className="w-full rounded-[2px] border border-white/15 bg-[#12141B] p-3.5 text-sm text-[#F5F3EE] placeholder:text-[#7A7770] focus:border-[#F7A828] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Footer actions */}
            <div className="space-y-3 border-t border-white/10 bg-[#070709] px-5 py-4 sm:px-7">
              {!valid && (
                <p className="font-mono text-[11px] text-[#7A7770]">
                  {copy.briefing.validationHint}
                </p>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                  className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-semibold uppercase tracking-[0.12em] transition-colors ${
                    valid
                      ? 'cursor-pointer bg-[#F7A828] text-[#070709] hover:bg-[#ffba47]'
                      : 'cursor-not-allowed bg-white/10 text-white/40'
                  }`}
                >
                  <Mail className="h-4 w-4" />
                  <span>{copy.briefing.sendEmail}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#12141B] px-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      <span>{copy.briefing.copiedSummary}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>{copy.briefing.copySummary}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#7A7770]">
                <span>{copy.briefing.directLabel}</span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-[#F5F3EE] hover:text-[#F7A828]"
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
