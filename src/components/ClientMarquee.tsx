import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { CLIENT_LOGOS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';

interface ClientMarqueeProps {
  locale: Locale;
}

export function ClientMarquee({ locale }: ClientMarqueeProps) {
  const copy = getCopy(locale);
  const featuredLogos = CLIENT_LOGOS.filter((c) => c.tier === 'marquee');
  const doubled = [...featuredLogos, ...featuredLogos];

  return (
    <section
      aria-label={copy.hero.clientsLead}
      className="border-y border-white/10 bg-[#0A0B0E] py-8 sm:py-10"
    >
      <div className="mx-auto mb-5 max-w-[1600px] px-4 sm:px-6 lg:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9B978F]">
          {copy.hero.clientsLead}
        </p>
      </div>

      <div className="marquee-wrap relative overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-[#0A0B0E] to-transparent sm:w-28" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-[#0A0B0E] to-transparent sm:w-28" />

        <div className="animate-marquee items-center gap-12 sm:gap-16">
          {doubled.map((client, idx) => (
            <div
              key={`${client.id}-${idx}`}
              className="flex h-11 shrink-0 items-center justify-center px-2 opacity-65 transition-opacity hover:opacity-100"
              aria-hidden={idx >= featuredLogos.length}
            >
              <img
                src={assetUrl(client.logo)}
                alt={idx < featuredLogos.length ? client.name : ''}
                loading="lazy"
                className="max-h-7 max-w-[120px] object-contain sm:max-h-8 sm:max-w-[138px]"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
