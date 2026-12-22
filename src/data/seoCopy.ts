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
      pt: 'Estúdio de VFX, 3D, packshots e finalização em São Paulo. Dez anos de mercado em publicidade, TV e cinema, com filmes para HBO, Shell, Jeep, Uber e Bauducco.',
      en: 'VFX, 3D, packshot and finishing studio in São Paulo. Ten years in commercials, TV and film, with work for HBO, Shell, Jeep, Uber and Bauducco.',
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
      pt: 'Filmes publicitários, animação 3D e produções próprias da Kinelux Studios para Shell, Jeep, HBO, Bauducco, Uber e Banco do Brasil.',
      en: 'Commercials, 3D animation and original films by Kinelux Studios for Shell, Jeep, HBO, Bauducco, Uber and Banco do Brasil.',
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
      pt: 'Os filmes próprios da Kinelux Studios: MUJIRA, Helga, Isabel e Pietro, exibido na Expocine 23 com som Dolby Atmos.',
      en: 'Original films by Kinelux Studios: MUJIRA, Helga, Isabel and Pietro, screened at Expocine 23 in Dolby Atmos.',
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
      pt: 'De documentários para o History Channel a VFX, 3D e Dolby Atmos: a história, a equipe e os clientes da Kinelux Studios, em Pinheiros.',
      en: 'From History Channel documentaries to VFX, 3D and Dolby Atmos: the history, team and clients of Kinelux Studios in São Paulo.',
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
      pt: 'Envie o escopo do seu projeto em 30 segundos ou escreva para a produção da Kinelux Studios em São Paulo.',
      en: 'Send your project scope in 30 seconds or write to the Kinelux Studios production team in São Paulo.',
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
      pt: 'Envie seu reel de composição, animação 3D, modelagem, simulação, edição ou color grading para a Kinelux Studios.',
      en: 'Send your compositing, 3D animation, modeling, simulation, editing or grading reel to Kinelux Studios.',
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
