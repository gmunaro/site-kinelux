import { ArrowUpRight, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale, ProjectTypeOption } from '../types';
import { getCopy } from '../data/i18n';
import { CLIENT_LOGOS, SOCIAL_LINKS, TEAM_MEMBERS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';

interface StudioPageProps {
  locale: Locale;
  onOpenBriefing: (type?: ProjectTypeOption) => void;
}

export default function StudioPage({ locale, onOpenBriefing }: StudioPageProps) {
  const copy = getCopy(locale);

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
        {/* Intro */}
        <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-14 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
              {copy.studio.sectionIndex}
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.8rem,6vw,5.4rem)] font-semibold uppercase leading-[0.94] tracking-tight text-[#F5F3EE]">
              {copy.studio.title}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#D2CFC7] sm:text-lg">
              {copy.studio.intro}
            </p>
            <p className="mt-4 text-sm leading-relaxed text-[#B8B5AD] sm:text-base">
              {copy.studio.manifesto}
            </p>
          </div>

          <div className="overflow-hidden rounded-[2px] border border-white/12 bg-[#0F1014] lg:col-span-5">
            <img
              src={assetUrl('media/team/studio-bts.jpg')}
              alt="Kinelux Studios - São Paulo"
              className="aspect-[16/11] w-full object-cover"
            />
          </div>
        </div>

        {/* Key metrics */}
        <div className="grid grid-cols-2 gap-4 border-b border-white/10 py-10 lg:grid-cols-4">
          {copy.studio.stats.map((stat) => (
            <div
              key={stat.value}
              className="rounded-[2px] border border-white/10 bg-[#0F1014] p-5"
            >
              <p className="font-display text-4xl font-semibold text-[#F7A828] sm:text-5xl">
                {stat.value}
              </p>
              <p className="mt-2 text-xs text-[#B8B5AD] sm:text-sm">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Leadership */}
        <section className="py-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
            {copy.studio.headsTitle}
          </p>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {TEAM_MEMBERS.map((member) => (
              <div
                key={member.id}
                className="overflow-hidden rounded-[2px] border border-white/10 bg-[#0F1014]"
              >
                <div className="aspect-[4/4.4] w-full overflow-hidden bg-[#070709]">
                  <img
                    src={assetUrl(member.photo)}
                    alt={member.name}
                    loading="lazy"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="p-5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#F7A828]">
                    {member.role[locale]}
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-semibold uppercase tracking-tight text-[#F5F3EE]">
                    {member.name}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#B8B5AD]">
                    {member.bio[locale]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Full Clients & Partners Grid */}
        <section className="border-t border-white/10 py-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
            {copy.studio.clientsTitle}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {CLIENT_LOGOS.map((client) => (
              <div
                key={client.id}
                className="flex h-24 items-center justify-center rounded-[2px] border border-white/8 bg-[#0F1014] p-5 opacity-75 transition-opacity hover:border-white/20 hover:opacity-100"
              >
                <img
                  src={assetUrl(client.logo)}
                  alt={client.name}
                  loading="lazy"
                  className="max-h-9 max-w-[110px] object-contain"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Location */}
        <section className="flex flex-col justify-between gap-6 rounded-[2px] border border-white/12 bg-[#0F1014] p-7 sm:flex-row sm:items-center sm:p-10">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F7A828]">
              <MapPin className="h-3.5 w-3.5" />
              <span>{copy.studio.locationTitle}</span>
            </p>
            <h3 className="font-display text-3xl font-semibold uppercase text-[#F5F3EE] sm:text-4xl">
              {copy.studio.addressLine1}
            </h3>
            <p className="text-sm text-[#B8B5AD]">{copy.studio.addressLine2}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={SOCIAL_LINKS.maps}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] border border-white/20 bg-[#070709] px-5 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828]"
            >
              <span>{copy.studio.openMaps}</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => onOpenBriefing('vfx-film')}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] hover:bg-[#ffba47]"
            >
              <span>{copy.nav.cta}</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>
    </motion.main>
  );
}
