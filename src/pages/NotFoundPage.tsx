import { ArrowLeft } from 'lucide-react';
import type { Locale } from '../types';
import { localizePath } from '../lib/router';
import { AppLink } from '../components/AppLink';

interface NotFoundPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
}

export default function NotFoundPage({ locale, onNavigate }: NotFoundPageProps) {
  const isPt = locale === 'pt';
  return (
    <main className="flex min-h-[78svh] items-center justify-center bg-[#070709] px-4 pt-24">
      <div className="max-w-lg text-center">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#F7A828]">404 · NOT FOUND</p>
        <h1 className="mt-3 font-display text-6xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-7xl">
          {isPt ? 'CENA NÃO ENCONTRADA' : 'FRAME NOT FOUND'}
        </h1>
        <p className="mt-4 text-sm text-[#B8B5AD]">
          {isPt
            ? 'Este endereço não existe ou foi movido para o novo catálogo da Kinelux Studios.'
            : 'This URL does not exist or has moved to the new Kinelux Studios archive.'}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <AppLink
            to={localizePath({ page: 'home' }, locale)}
            onNavigate={onNavigate}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[2px] bg-[#F7A828] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isPt ? 'Voltar ao início' : 'Back to Home'}</span>
          </AppLink>
          <AppLink
            to={localizePath({ page: 'work' }, locale)}
            onNavigate={onNavigate}
            className="inline-flex min-h-[48px] items-center rounded-[2px] border border-white/20 bg-[#0F1014] px-6 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE]"
          >
            {isPt ? 'Ver projetos' : 'Browse work'}
          </AppLink>
        </div>
      </div>
    </main>
  );
}
