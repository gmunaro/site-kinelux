import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { STUDIO_EMAIL } from '../lib/briefing';

interface CareersPageProps {
  locale: Locale;
}

export default function CareersPage({ locale }: CareersPageProps) {
  const copy = getCopy(locale);
  const subject = encodeURIComponent(
    locale === 'pt' ? 'JOBS - Sua especialidade' : 'JOBS - Your discipline',
  );

  return (
    <main className="page shell">
      <h1 className="display display-xl">{copy.careers.title}</h1>
      <p className="lead mt-4">{copy.careers.subtitle}</p>

      <div className="mt-[clamp(3rem,6vw,6rem)] grid gap-x-6 gap-y-14 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <h2 className="display display-lg">{copy.careers.specialtiesTitle}</h2>
          <ul className="mt-6 border-t border-line">
            {copy.careers.specialties.map((item) => (
              <li key={item} className="border-b border-line py-4 text-lg text-ink">
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section className="lg:col-span-5 lg:pl-8">
          <h2 className="display display-lg">{copy.careers.howToApply}</h2>
          <p className="lead mt-6">{copy.careers.instructions}</p>
          <a href={`mailto:${STUDIO_EMAIL}?subject=${subject}`} className="btn btn-primary mt-7">
            {copy.careers.sendPortfolio}
          </a>
        </section>
      </div>
    </main>
  );
}
