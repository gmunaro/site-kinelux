import { Mail } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { STUDIO_EMAIL } from '../lib/briefing';

interface CareersPageProps {
  locale: Locale;
}

export default function CareersPage({ locale }: CareersPageProps) {
  const copy = getCopy(locale);

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
          {copy.careers.eyebrow}
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.8rem,6vw,5rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
          {copy.careers.title}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
          {copy.careers.subtitle}
        </p>

        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {copy.careers.specialties.map((spec, idx) => (
            <div
              key={spec}
              className="flex items-center gap-3 rounded-[2px] border border-white/10 bg-[#0F1014] px-4 py-4"
            >
              <span className="font-mono text-xs text-[#F7A828]">0{idx + 1}</span>
              <span className="text-sm font-medium text-[#F5F3EE]">{spec}</span>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-[2px] border border-white/12 bg-[#0F1014] p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
            {copy.careers.howToApply}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[#D2CFC7] sm:text-base">
            {copy.careers.instructions}
          </p>
          <a
            href={`mailto:${STUDIO_EMAIL}?subject=${encodeURIComponent('JOBS - Portfolio / Reel')}`}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
          >
            <Mail className="h-4 w-4" />
            <span>{copy.careers.sendPortfolio}</span>
          </a>
        </div>
      </div>
    </motion.main>
  );
}
