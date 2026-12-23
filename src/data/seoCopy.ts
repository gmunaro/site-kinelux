import type { LocalizedText } from '../types';

export interface RouteSeo {
  title: LocalizedText;
  description: LocalizedText;
  /** Share image, relative to public/. */
  image: string;
  priority: string;
}

/** Titles and descriptions of the static routes, shared by the app and by scripts/postbuild.mjs. */
export const ROUTE_SEO = {
  home: {
    title: {
      pt: 'Kinelux Studios | VFX, 3D e pós-produção em São Paulo',
      en: 'Kinelux Studios | VFX, 3D and post-production in São Paulo',
    },
    description: {
      pt: 'Fazemos VFX, 3D, packshots e finalização em São Paulo para publicidade, TV e cinema. Assista aos filmes para HBO, Shell, Jeep, Uber e Bauducco.',
      en: 'We do VFX, 3D, packshots and finishing in São Paulo for commercials, TV and film. Watch our work for HBO, Shell, Jeep, Uber and Bauducco.',
    },
    image: 'media/loops/hero-wide.jpg',
    priority: '1.0',
  },
  work: {
    title: {
      pt: 'Projetos de VFX, 3D e publicidade | Kinelux Studios',
      en: 'VFX, 3D and commercial work | Kinelux Studios',
    },
    description: {
      pt: 'Assista aos filmes que fizemos para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil, além dos nossos originais.',
      en: 'Watch the films we made for Shell, Jeep, HBO, Bauducco, Uber and Banco do Brasil, along with our own.',
    },
    image: 'media/projects/vimeo-1144668042.jpg',
    priority: '0.9',
  },
  originals: {
    title: {
      pt: 'Curtas e filmes originais | Kinelux Studios',
      en: 'Original shorts and films | Kinelux Studios',
    },
    description: {
      pt: 'Assista a MUJIRA, Helga e Pietro, os filmes que fizemos por vontade própria, e conheça Isabel, nosso curta em desenvolvimento.',
      en: 'Watch MUJIRA, Helga and Pietro, the films we made because we wanted to, and see Isabel, our short film in development.',
    },
    image: 'media/projects/vimeo-1249460549.jpg',
    priority: '0.8',
  },
  studio: {
    title: {
      pt: 'O estúdio: dez anos em São Paulo | Kinelux Studios',
      en: 'The studio: ten years in São Paulo | Kinelux Studios',
    },
    description: {
      pt: 'Começamos com documentários para o History Channel e hoje fazemos VFX, 3D e som para cinema em Pinheiros. Conheça a equipe e os clientes.',
      en: 'We started with History Channel documentaries and now do VFX, 3D and cinema sound in São Paulo. Meet the team and our clients.',
    },
    image: 'media/team/studio-bts.jpg',
    priority: '0.8',
  },
  contact: {
    title: {
      pt: 'Contato e orçamento de VFX e 3D | Kinelux Studios',
      en: 'Contact and VFX quotes | Kinelux Studios',
    },
    description: {
      pt: 'Conte o que você precisa e respondemos com um caminho técnico, prazo e orçamento. Estamos em Pinheiros, São Paulo.',
      en: 'Tell us what you need and we’ll reply with a technical approach, schedule and quote. We’re in Pinheiros, São Paulo.',
    },
    image: 'media/loops/hero-wide.jpg',
    priority: '0.9',
  },
  careers: {
    title: {
      pt: 'Trabalhe com a gente | Kinelux Studios',
      en: 'Work with us | Kinelux Studios',
    },
    description: {
      pt: 'Trabalha com composição, 3D, simulação, edição ou cor? Mande seu reel para a Kinelux Studios.',
      en: 'Do you work in compositing, 3D, simulation, editing or color? Send your reel to Kinelux Studios.',
    },
    image: 'media/loops/hero-wide.jpg',
    priority: '0.6',
  },
  privacy: {
    title: {
      pt: 'Privacidade e LGPD | Kinelux Studios',
      en: 'Privacy | Kinelux Studios',
    },
    description: {
      pt: 'Quais dados o site da Kinelux Studios coleta, por quanto tempo ficam guardados e como pedir a exclusão.',
      en: 'What data the Kinelux Studios website collects, how long it is kept and how to request deletion.',
    },
    image: 'media/loops/hero-wide.jpg',
    priority: '0.4',
  },
} satisfies Record<string, RouteSeo>;
