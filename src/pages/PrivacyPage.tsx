import { useState } from 'react';
import type { Locale } from '../types';
import { isAnalyticsOptedOut, setAnalyticsOptOut } from '../lib/analytics';
import { STUDIO_EMAIL } from '../lib/briefing';

interface PrivacyPageProps {
  locale: Locale;
}

const TEXT = {
  pt: {
    title: 'Privacidade',
    sections: [
      [
        'Navegação',
        'Registramos páginas visitadas, idioma, tipo de tela, origem do acesso e cliques em vídeos e no formulário de orçamento. Cada navegador recebe um código aleatório, sem nome nem email. Não há anúncios, pixels de retargeting nem venda de dados. Esses registros ficam guardados por até 12 meses.',
      ],
      [
        'Pedidos de orçamento',
        'Nome, empresa, contato e resumo do projeto servem só para responder ao seu pedido. Ficam guardados durante o atendimento ou até você pedir a exclusão.',
      ],
      [
        'Serviços que usamos',
        'Os dados ficam na Cloudflare (Workers e D1), com acesso restrito à equipe autorizada e registro de quem acessou. Alguns filmes tocam pelo Vimeo ou pelo YouTube, nos modos com menos rastreamento que eles oferecem.',
      ],
    ],
    deletion: 'Exclusão dos seus dados',
    deletionBody: 'Peça a qualquer momento por email:',
    metrics: 'Métricas neste navegador',
    on: 'A coleta de métricas de navegação está ligada.',
    off: 'A coleta de métricas de navegação está desligada neste navegador.',
    turnOff: 'Desligar métricas',
    turnOn: 'Religar métricas',
  },
  en: {
    title: 'Privacy',
    sections: [
      [
        'Browsing',
        'We record pages viewed, language, screen type, where the visit came from and clicks on videos and on the quote form. Each browser gets a random code, with no name or email attached. There are no ads, no retargeting pixels and no sale of data. These records are kept for up to 12 months.',
      ],
      [
        'Quote requests',
        'Your name, company, contact and project summary are used only to answer your request. We keep them while we are in touch or until you ask us to delete them.',
      ],
      [
        'Services we use',
        'Data is stored with Cloudflare (Workers and D1). Access is limited to authorized staff and logged. Some films play through Vimeo or YouTube, in the lower-tracking modes they offer.',
      ],
    ],
    deletion: 'Deleting your data',
    deletionBody: 'Ask at any time by email:',
    metrics: 'Metrics in this browser',
    on: 'Browsing metrics are on.',
    off: 'Browsing metrics are off in this browser.',
    turnOff: 'Turn metrics off',
    turnOn: 'Turn metrics on',
  },
} as const;

export default function PrivacyPage({ locale }: PrivacyPageProps) {
  const text = TEXT[locale];
  const [optedOut, setOptedOut] = useState(() => isAnalyticsOptedOut());

  const toggle = () => {
    setAnalyticsOptOut(!optedOut);
    setOptedOut(!optedOut);
  };

  return (
    <main className="page shell">
      <h1 className="display display-xl">{text.title}</h1>
      <div className="mt-10 max-w-[68ch] space-y-10 text-lg leading-relaxed text-body">
        {text.sections.map(([heading, body]) => (
          <section key={heading}>
            <h2 className="display display-md">{heading}</h2>
            <p className="mt-3">{body}</p>
          </section>
        ))}
        <section>
          <h2 className="display display-md">{text.deletion}</h2>
          <p className="mt-3">
            {text.deletionBody}{' '}
            <a href={`mailto:${STUDIO_EMAIL}`} className="text-link">
              {STUDIO_EMAIL}
            </a>
          </p>
        </section>
        <section>
          <h2 className="display display-md">{text.metrics}</h2>
          <p role="status" className="mt-3">
            {optedOut ? text.off : text.on}
          </p>
          <button type="button" onClick={toggle} className="btn btn-quiet mt-4">
            {optedOut ? text.turnOn : text.turnOff}
          </button>
        </section>
      </div>
    </main>
  );
}
