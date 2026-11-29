import { ArrowUpRight, Play } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale, ProjectTypeOption, VideoSource } from '../types';
import { getCopy } from '../data/i18n';
import { INHOUSE_PROJECTS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';

interface OriginalsPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayVideo: (title: string, subtitle: string, video: VideoSource) => void;
  onOpenBriefing: (type: ProjectTypeOption) => void;
}

export default function OriginalsPage({
  locale,
  onNavigate,
  onPlayVideo,
  onOpenBriefing,
}: OriginalsPageProps) {
  const copy = getCopy(locale);

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
        <div className="border-b border-white/10 pb-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
            {copy.originals.sectionIndex}
          </p>
          <h1 className="mt-2 font-display text-[clamp(2.8rem,6vw,5.4rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
            {copy.originals.title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
            {copy.originals.subtitle}
          </p>
        </div>

        <div className="mt-12 space-y-10">
          {INHOUSE_PROJECTS.map((item, idx) => (
            <article
              key={item.id}
              className="grid grid-cols-1 items-center gap-6 overflow-hidden rounded-[2px] border border-white/10 bg-[#0F1014] p-5 sm:p-8 lg:grid-cols-12 lg:gap-10"
            >
              <div
                className={`overflow-hidden rounded-[2px] border border-white/10 bg-[#070709] lg:col-span-7 ${
                  idx % 2 === 1 ? 'lg:order-2' : ''
                }`}
              >
                <div className="relative aspect-[16/10] w-full">
                  <img
                    src={assetUrl(item.image)}
                    alt={item.title}
                    className={`h-full w-full ${
                      item.id === 'isabel'
                        ? 'object-contain p-8'
                        : item.poster
                          ? 'bg-[#120406] object-contain p-2'
                          : 'object-cover'
                    }`}
                  />
                </div>
              </div>

              <div className={`space-y-4 lg:col-span-5 ${idx % 2 === 1 ? 'lg:order-1' : ''}`}>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
                  <span className="text-[#F7A828]">0{idx + 1}</span>
                  <span className="text-white/25">/</span>
                  <span className="text-[#B8B5AD]">{item.format[locale]}</span>
                  <span className="text-white/25">/</span>
                  <span className="text-[#B8B5AD]">{item.year}</span>
                </div>

                <h2 className="font-display text-4xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-5xl">
                  {item.title}
                </h2>

                <p className="text-sm leading-relaxed text-[#D2CFC7] sm:text-base">
                  {item.logline[locale]}
                </p>

                {item.credits && (
                  <p className="border-l-2 border-[#F7A828]/60 pl-3 font-mono text-[11px] leading-relaxed text-[#B8B5AD]">
                    {item.credits[locale]}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  {item.video && item.video.kind !== 'still-only' && (
                    <button
                      type="button"
                      onClick={() =>
                        onPlayVideo(item.title, `${item.format[locale]} · ${item.year}`, item.video!)
                      }
                      className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#F7A828] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        {item.video.kind === 'youtube'
                          ? copy.originals.watchOnYoutube
                          : copy.originals.watchOnVimeo}
                      </span>
                    </button>
                  )}

                  {item.slug && (
                    <AppLink
                      to={localizePath({ page: 'project', slug: item.slug }, locale)}
                      onNavigate={onNavigate}
                      className="inline-flex min-h-[46px] items-center gap-1.5 rounded-[2px] border border-white/18 bg-[#16181F] px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828]"
                    >
                      <span>{copy.work.viewCase}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </AppLink>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-14 flex flex-col justify-between gap-6 rounded-[2px] border border-white/12 bg-[#0F1014] p-7 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-3xl font-semibold uppercase text-[#F5F3EE]">
              {copy.conversion.title}
            </h3>
            <p className="mt-1 text-sm text-[#B8B5AD]">{copy.conversion.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBriefing('inhouse-collab')}
            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709]"
          >
            <span>{copy.nav.cta}</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </motion.main>
  );
}
