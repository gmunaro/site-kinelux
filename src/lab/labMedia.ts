import { assetUrl } from '../lib/assets';

export interface LabFilmItem {
  id: string;
  client: string;
  title: string;
  year: string;
  duration: string;
  aspect: string;
  pipeline: string;
  note: string;
  videoSrc: string;
  posterSrc: string;
  secondarySrc?: string;
  secondaryLabel?: string;
}

export interface TimelineChapter {
  id: string;
  era: string;
  title: string;
  subtitle: string;
  caption: string;
  videoSrc: string;
  posterSrc: string;
  metrics: string;
}

/** One clip inside a 2x2 video atlas; col/row 0 is the top-left tile. */
export interface OrbitTile {
  atlas: 0 | 1;
  col: 0 | 1;
  row: 0 | 1;
  client: string;
  title: string;
  /** Film opened in the DI player on click; absent when there is no standalone master. */
  filmId?: string;
}

export const LAB_MEDIA = {
  orbit: {
    // Two 1280x720 atlases = 8 clips with only 2 video decoders (phones choke on 8)
    atlasSrcs: [assetUrl('media/lab/orbit-atlas-a.mp4'), assetUrl('media/lab/orbit-atlas-b.mp4')],
    posterSrc: assetUrl('media/lab/poster-orbit.jpg'),
    tiles: [
      { atlas: 0, col: 0, row: 0, client: 'KINELUX', title: '10 YEARS SHOWREEL', filmId: 'showreel-10y' },
      { atlas: 0, col: 1, row: 0, client: 'HBO', title: 'GOBLIN GAME', filmId: 'hbo-goblin-pair' },
      { atlas: 0, col: 0, row: 1, client: 'JEEP', title: 'BLACKHAWK · FX', filmId: 'jeep-fx' },
      { atlas: 0, col: 1, row: 1, client: 'SHELL', title: 'V-POWER · 3D', filmId: 'shell-3d' },
      { atlas: 1, col: 0, row: 0, client: 'BAUDUCCO', title: 'SHIPPA · CGI', filmId: 'bauducco-witcher' },
      { atlas: 1, col: 1, row: 0, client: 'ESPORTES DA SORTE', title: 'CORINTHIANS', filmId: 'esportes-sorte' },
      { atlas: 1, col: 0, row: 1, client: 'ORIGINAL KINELUX', title: 'ISABEL · TRAILER' },
      { atlas: 1, col: 1, row: 1, client: 'CINEMAIS', title: 'KRONOS · ANIMAÇÃO' },
    ] satisfies OrbitTile[],
  },
  logo360: {
    videoSrc: assetUrl('media/lab/kinelux-logo-360.mp4'),
    posterSrc: assetUrl('media/lab/poster-logo-360.jpg'),
  },
  showreelHero: {
    videoSrc: assetUrl('media/lab/showreel-10y-hero.mp4'),
    posterSrc: assetUrl('media/lab/poster-showreel.jpg'),
  },
  showreelMaster: {
    id: 'showreel-10y',
    client: 'KINELUX STUDIOS',
    title: '10 YEARS SHOWREEL',
    year: '2026',
    duration: '01:03:01',
    aspect: '16:9',
    pipeline: 'VFX · CGI · 3D · COMPOSITING · DOLBY ATMOS',
    note: 'Master 24fps com áudio estéreo em CDN próprio (faststart, zero branding Vimeo).',
    videoSrc: assetUrl('media/lab/showreel-10y-master.mp4'),
    posterSrc: assetUrl('media/lab/poster-showreel.jpg'),
  } satisfies LabFilmItem,
  hboBreakdownPair: {
    id: 'hbo-goblin-pair',
    client: 'HBO',
    title: 'GOBLIN GAME · FINAL vs CLAY',
    year: '2026',
    duration: '00:08:00',
    aspect: '16:9',
    pipeline: 'CHAR 3D · LOOKDEV · LIGHTING · COMPOSITING',
    note: 'Mesmo shot em 24fps exatos: passe o cursor ou dedo para dissolver o render final no passe 3D/Storyboard real.',
    videoSrc: assetUrl('media/lab/hbo-goblin-final.mp4'),
    secondarySrc: assetUrl('media/lab/hbo-goblin-clay.mp4'),
    secondaryLabel: 'CLAY / STORYBOARD',
    posterSrc: assetUrl('media/lab/poster-hbo.jpg'),
  } satisfies LabFilmItem,
  reelItems: [
    {
      id: 'jeep-fx',
      client: 'JEEP',
      title: 'BLACKHAWK · FX BREAKDOWN',
      year: '2025',
      duration: '00:12:17',
      aspect: '16:9',
      pipeline: 'AUTOMOTIVE VFX · PARTICLES · CLEANUP',
      note: 'Simulação de poeira, remoção de rig automotivo e composição anamórfica.',
      videoSrc: assetUrl('media/lab/jeep-fx-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-jeep.jpg'),
    },
    {
      id: 'shell-3d',
      client: 'SHELL',
      title: 'V-POWER · 3D & ENVIRONMENT',
      year: '2026',
      duration: '00:15:05',
      aspect: '16:9',
      pipeline: '3D ASSETS · MATCHMOVE · COMPOSITING',
      note: 'Extensão de ambiente, integração de marca em 3D e acabamento fotorrealista.',
      videoSrc: assetUrl('media/lab/shell-3d-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-shell.jpg'),
    },
    {
      id: 'bauducco-witcher',
      client: 'BAUDUCCO',
      title: 'SHIPPA · VFX BREAKDOWN',
      year: '2026',
      duration: '00:07:11',
      aspect: '16:9',
      pipeline: 'FULL CGI · VOLUMETRICS · COMPOSITING',
      note: 'Composição de cenário fantástico, fumaça volumétrica e integração de produto.',
      videoSrc: assetUrl('media/lab/bauducco-witcher-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-bauducco.jpg'),
    },
    {
      id: 'esportes-sorte',
      client: 'ESPORTES DA SORTE',
      title: 'CORINTHIANS · STADIUM VFX',
      year: '2026',
      duration: '00:13:10',
      aspect: '16:9',
      pipeline: 'CROWD · STADIUM EXTENSION · FX',
      note: 'Multidão digital, simulação de fogo e extensão de estádio para campanha 60s.',
      videoSrc: assetUrl('media/lab/esportes-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-esportes.jpg'),
    },
  ] satisfies LabFilmItem[],
  timelineChapters: [
    {
      id: 'era-2016',
      era: '2016 a 2019',
      title: 'ORIGEM, DOCUMENTÁRIO E CINEMA',
      subtitle: 'Da narrativa de longa duração ao domínio do frame',
      caption: 'Fundação em São Paulo. Documentários para History Channel e primeiros pipelines autorais de pós-produção.',
      videoSrc: assetUrl('media/lab/kinelux-logo-360.mp4'),
      posterSrc: assetUrl('media/lab/poster-logo-360.jpg'),
      metrics: 'PINHEIROS · SP · 24FPS',
    },
    {
      id: 'era-2021',
      era: '2020 a 2023',
      title: 'VFX INVISÍVEL & CAMPANHAS NACIONAIS',
      subtitle: 'Supervisão de set, cleanup cirúrgico e composição em escala',
      caption: 'Parcerias com as principais produtoras de publicidade: Jeep, Shell, Uber e grandes filmes automotivos.',
      videoSrc: assetUrl('media/lab/jeep-fx-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-jeep.jpg'),
      metrics: 'ON-SET SUPERVISION · NUKE · MATCHMOVE',
    },
    {
      id: 'era-2024',
      era: '2024 a 2025',
      title: 'CRIATURAS 3D, FLUIDOS & PACKSHOTS',
      subtitle: 'Simulações físicas, personagens CGI e lookdev autoral',
      caption: 'Produção de personagens completos em 3D para HBO, cenários CGI para Bauducco e curtas in-house.',
      videoSrc: assetUrl('media/lab/hbo-goblin-final.mp4'),
      posterSrc: assetUrl('media/lab/poster-hbo.jpg'),
      metrics: 'HOUDINI · BLENDER · ACEScg',
    },
    {
      id: 'era-2026',
      era: '2026 · 10 ANOS',
      title: 'ESTÚDIO INTEGRADO & DOLBY ATMOS',
      subtitle: 'Do conceito 3D ao master de cinema DCP',
      caption: 'Uma década construindo imagens que parecem impossíveis de separar da câmera real.',
      videoSrc: assetUrl('media/lab/esportes-breakdown.mp4'),
      posterSrc: assetUrl('media/lab/poster-esportes.jpg'),
      metrics: '10 YEARS · DOLBY ATMOS · DCP',
    },
  ] satisfies TimelineChapter[],
};
