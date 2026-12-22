import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { assetUrl } from '../lib/assets';
import { StudioEmail } from './StudioEmail';

interface ClosingCtaProps {
  locale: Locale;
  onOpenBriefing: () => void;
  onEmailCopy?: () => void;
  /** Shows the neon sign that closes the studio's showreel. */
  withSign?: boolean;
}

export function ClosingCta({ locale, onOpenBriefing, onEmailCopy, withSign }: ClosingCtaProps) {
  const copy = getCopy(locale);
  return (
    <section className={withSign ? '' : 'section'}>
      {withSign && (
        <img
          src={assetUrl('media/loops/kinelux-neon.jpg')}
          alt=""
          loading="lazy"
          width={1920}
          height={1080}
          className="mx-auto h-auto max-h-[88svh] w-full max-w-[1400px] object-contain [mask-composite:intersect] [mask-image:linear-gradient(to_bottom,transparent,black_4%,black_72%,transparent_98%),linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
        />
      )}
      <div
        className={`shell flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between ${
          withSign ? 'pb-[clamp(4.5rem,10vw,9rem)]' : ''
        }`}
      >
        <div>
          <h2 className="display display-lg">{copy.conversion.title}</h2>
          <p className="lead mt-4">{copy.conversion.subtitle}</p>
        </div>
        <div className="flex flex-col items-start gap-3">
          <button type="button" onClick={onOpenBriefing} className="btn btn-primary">
            {copy.nav.cta}
          </button>
          <StudioEmail locale={locale} onCopy={onEmailCopy} />
        </div>
      </div>
    </section>
  );
}
