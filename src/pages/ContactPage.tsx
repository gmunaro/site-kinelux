import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Mail, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { SOCIAL_LINKS } from '../data/kinelux';
import { STUDIO_EMAIL } from '../lib/briefing';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';

interface ContactPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onOpenBriefing: (type?: ProjectTypeOption) => void;
  onTrackEmailCopy?: () => void;
}

export default function ContactPage({
  locale,
  onNavigate,
  onOpenBriefing,
  onTrackEmailCopy,
}: ContactPageProps) {
  const copy = getCopy(locale);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_EMAIL);
      setCopied(true);
      onTrackEmailCopy?.();
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore
    }
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="max-w-3xl border-b border-white/10 pb-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
            {copy.contact.eyebrow}
          </p>
          <h1 className="mt-2 font-display text-[clamp(2.8rem,6.5vw,5.6rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
            {copy.contact.title}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
            {copy.contact.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-[2px] border border-[#F7A828]/35 bg-[#0F1014] p-6 sm:p-10 lg:col-span-7">
            <div className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
                {copy.contact.commercialChannel}
              </p>
              <h2 className="break-all font-display text-[clamp(1.6rem,5.4vw,3.1rem)] font-semibold uppercase tracking-tight text-[#F5F3EE]">
                {STUDIO_EMAIL}
              </h2>
              <p className="text-sm text-[#B8B5AD]">
                Vitor Gardiman (CEO) · Gabriel Gardiman (CTO) · Caio Alves (COO)
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={() => onOpenBriefing('commercial-3d')}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
              >
                <span>{copy.conversion.primaryCta}</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <a
                href={`mailto:${STUDIO_EMAIL}`}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#070709] px-5 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828]"
              >
                <Mail className="h-4 w-4 text-[#F7A828]" />
                <span>Email</span>
              </a>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#070709] px-5 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span role="status" aria-live="polite">
                      {copy.conversion.emailCopied}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>{copy.conversion.copyEmail}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6 sm:p-7">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
                <MapPin className="h-3.5 w-3.5" />
                <span>{copy.contact.studioBase}</span>
              </p>
              <p className="mt-3 font-display text-2xl font-semibold uppercase text-[#F5F3EE]">
                {copy.studio.addressLine1}
              </p>
              <p className="mt-1 text-sm text-[#B8B5AD]">{copy.studio.addressLine2}</p>
              <a
                href={SOCIAL_LINKS.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F7A828] hover:underline"
              >
                <span>{copy.studio.openMaps}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6 sm:p-7">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9B978F]">
                {copy.contact.socialLabel}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {[
                  { label: 'Vimeo', href: SOCIAL_LINKS.vimeo },
                  { label: 'Instagram', href: SOCIAL_LINKS.instagram },
                ].map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#16181F] px-4 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828]"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ))}
              </div>
            </div>

            <div className="rounded-[2px] border border-white/10 bg-[#0F1014] p-6">
              <p className="text-sm text-[#B8B5AD]">{copy.contact.careersNote}</p>
              <AppLink
                to={localizePath({ page: 'careers' }, locale)}
                onNavigate={onNavigate}
                className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-[#F7A828] hover:underline"
              >
                <span>{copy.contact.careersLink}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </AppLink>
            </div>
          </div>
        </div>
      </div>
    </motion.main>
  );
}
