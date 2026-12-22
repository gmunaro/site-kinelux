import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';

interface NotFoundPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
}

export default function NotFoundPage({ locale, onNavigate }: NotFoundPageProps) {
  const copy = getCopy(locale);
  const isPt = locale === 'pt';
  return (
    <main className="page shell">
      <h1 className="display display-xl max-w-[14ch]">
        {isPt ? 'Página não encontrada' : 'Page not found'}
      </h1>
      <p className="lead mt-4">
        {isPt
          ? 'O endereço mudou ou não existe. Os filmes estão todos em Projetos.'
          : 'The address has changed or does not exist. All our films are under Work.'}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <AppLink
          to={localizePath({ page: 'work' }, locale)}
          onNavigate={onNavigate}
          className="btn btn-primary"
        >
          {copy.work.viewAll}
        </AppLink>
        <AppLink
          to={localizePath({ page: 'home' }, locale)}
          onNavigate={onNavigate}
          className="btn btn-quiet"
        >
          {copy.nav.home}
        </AppLink>
      </div>
    </main>
  );
}
