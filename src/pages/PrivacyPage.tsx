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
        'Guardamos o endereço IP, a cidade e o CEP aproximados, a região, o país, o fuso horário, o provedor de internet, o navegador, o sistema, o idioma, o tipo e o tamanho da tela e a origem do acesso. Um código aleatório liga as visitas feitas no mesmo navegador, e assim vemos o histórico delas. Usamos isso para entender a audiência do site, por até 12 meses. Não há anúncios nem venda de dados.',
      ],
      [
        'O que você faz no site',
        'Junto com esses dados, registramos as páginas abertas e até onde você rolou, os filmes e projetos vistos, as comparações de cena, os filtros usados, a troca de idioma, os cliques em links externos e a cópia do nosso email. No pedido de orçamento, registramos quando ele é aberto, enviado ou copiado, por qual botão e o tipo de projeto escolhido. Esses registros também ficam por até 12 meses.',
      ],
      [
        'Reconstituição da visita',
        'Também gravamos a navegação, a rolagem, o movimento do cursor, os cliques e o uso do player de filmes, para rever como a visita aconteceu. Do pedido de orçamento, a gravação mostra só que ele foi aberto, fechado, enviado ou copiado: o cursor e os cliques dentro do formulário ficam de fora, e nada do que você digita é gravado. Ela fica guardada por 90 dias.',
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
    deletionBody:
      'Você pode pedir a exclusão do seu histórico de visitas ou do seu pedido de orçamento. Diga o dia e a cidade do acesso para acharmos o registro. Escreva para',
    metrics: 'Métricas neste navegador',
    on: 'As métricas estão ligadas. Ao desligar, este navegador para de enviar visitas, e o IP e a gravação deixam de ser registrados. O que já foi guardado sai no prazo acima ou quando você pedir.',
    off: 'As métricas estão desligadas neste navegador. Não registramos seu IP, suas páginas nem a gravação da visita.',
    turnOff: 'Desligar métricas',
    turnOn: 'Religar métricas',
  },
  en: {
    title: 'Privacy',
    sections: [
      [
        'Browsing',
        'We store the IP address, approximate city and postal code, region, country, time zone, internet provider, browser, operating system, language, screen type and size, and where the visit came from. A random code links the visits made from the same browser, which gives us their history. We use this to understand our audience, for up to 12 months. There are no ads and no sale of data.',
      ],
      [
        'What you do on the site',
        'Along with that data, we record the pages opened and how far you scrolled, the films and projects viewed, scene comparisons, filters used, language changes, clicks on external links and copies of our email address. For the quote request, we record when it is opened, sent or copied, with which button, and the project type chosen. These records are also kept for up to 12 months.',
      ],
      [
        'Visit replay',
        'We also record navigation, scrolling, cursor movement, clicks and use of the film player, so we can review how a visit went. For the quote request, the recording only shows that it was opened, closed, sent or copied: the cursor and clicks inside the form are left out, and nothing you type is recorded. It is kept for 90 days.',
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
    deletionBody:
      'You can ask us to delete your visit history or your quote request. Tell us the day and city of the visit so we can find the record. Write to',
    metrics: 'Metrics in this browser',
    on: 'Metrics are on. If you turn them off, this browser stops sending visits, and neither the IP address nor the recording is stored. What we already have is removed on the schedule above or when you ask.',
    off: 'Metrics are off in this browser. We do not record your IP address, your pages or a replay of your visit.',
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
