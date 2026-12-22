import type { LocalizedText, ProjectItem, VideoSource } from '../types';
import type { FilmPlayerItem } from '../components/FilmPlayer';
import { assetUrl } from '../lib/assets';
import { PROJECTS, SHOWREEL } from './kinelux';

/**
 * Self-hosted web masters (1080p H.264 + AAC, faststart) under `public/media/films/`,
 * keyed by the published `kind:id`. Films missing here play through the Vimeo/YouTube
 * embed inside the same player. Encode once with fixed settings before committing:
 * every re-encode stays in git history forever.
 */
export const FILM_MASTERS: Partial<Record<string, string>> = {
  'vimeo:1210631934': 'media/films/kinelux-10-years.mp4',
  'vimeo:1249460549': 'media/films/mujira.mp4',
  'vimeo:1194136099': 'media/films/shell-v-power.mp4',
  'vimeo:1194135287': 'media/films/bauducco-shippa.mp4',
  'vimeo:1194135747': 'media/films/hbo-champions.mp4',
  'vimeo:1152034327': 'media/films/alongue-se-blackthorn.mp4',
  'vimeo:1204338678': 'media/films/esportes-da-sorte-corinthians.mp4',
  'vimeo:1204337593': 'media/films/esportes-da-sorte-casa-do-chapeu.mp4',
};

/** Masters above 1080p, by the path of their 1080p version. Only films finished above it have one. */
export const FILM_MASTERS_LARGE: Partial<Record<string, string>> = {
  'media/films/esportes-da-sorte-corinthians.mp4': 'media/films/esportes-da-sorte-corinthians-4k.mp4',
  'media/films/mujira.mp4': 'media/films/mujira-2350.mp4',
};

/** Relative path of the self-hosted master for a video source, or null when it only exists as an embed. */
export function filmMasterPath(video: VideoSource): string | null {
  if (video.kind === 'still-only') return null;
  return FILM_MASTERS[`${video.kind}:${video.id}`] ?? null;
}

function sameVideo(a: VideoSource, b: VideoSource): boolean {
  if (a.kind === 'still-only' || b.kind === 'still-only') return false;
  return a.kind === b.kind && a.id === b.id;
}

/** Catalog thumbnail of a film, used as the player poster. */
function posterPathFor(video: VideoSource): string | undefined {
  if (video.kind === 'still-only') return undefined;
  const project = PROJECTS.find((p) => sameVideo(p.video, video));
  if (project) return project.thumbnail;
  return video.kind === 'vimeo' && video.id === SHOWREEL.id ? SHOWREEL.thumbnail : undefined;
}

/** Player item for any catalog video: own master when there is one, embed fallback always attached. */
export function buildFilmItem(
  video: VideoSource,
  title: string,
  subtitle?: string,
  aspectRatio?: ProjectItem['aspectRatio'],
): FilmPlayerItem {
  const master = filmMasterPath(video);
  const large = master ? FILM_MASTERS_LARGE[master] : undefined;
  const poster = posterPathFor(video);
  return {
    title,
    subtitle,
    src: master ? assetUrl(master) : undefined,
    largeSrc: large ? assetUrl(large) : undefined,
    poster: poster ? assetUrl(poster) : undefined,
    embed: video,
    aspectRatio,
  };
}

/**
 * Films in the opening edit (media/loops/hero-*.mp4) and the second each one comes on screen.
 * Mirrors SHOTS in scripts/encode-loops.sh; re-encode and update both together.
 */
export const HERO_SHOTS = [
  { slug: 'mujira', start: 0 },
  { slug: 'hbo-champions', start: 2.917 },
  { slug: 'bauducco-shippa', start: 6.167 },
  { slug: 'esportes-da-sorte-casa-do-chapeu', start: 8.667 },
  { slug: 'esportes-da-sorte-corinthians', start: 11.167 },
  { slug: 'shell-v-power', start: 14.083 },
] as const;

/** Muted preview loops on film frames: media/loops/<slug>.mp4, and <slug>-hd.mp4 for large frames. */
const PREVIEW_SLUGS = new Set([
  'mujira',
  'jeep-blackhawk',
  'uber-for-business',
  'subway-sub-insano',
  'bb-tem-tem-tem',
  'helga',
  'shell-v-power',
  'bauducco-shippa',
  'hbo-champions',
  'esportes-da-sorte-corinthians',
  'esportes-da-sorte-casa-do-chapeu',
  'alongue-se-blackthorn',
]);

/** Projects without footage: their still moves instead (scripts/animate-stills.py). */
const ANIMATED_STILL_SLUGS = new Set(['karcher-bot', 'dicas-bradesco', 'expocine-23']);

export function filmPreviewPath(slug: string): string | null {
  if (PREVIEW_SLUGS.has(slug)) return `media/loops/${slug}.mp4`;
  return ANIMATED_STILL_SLUGS.has(slug) ? `media/loops/still-${slug}.mp4` : null;
}

/** 1920 px version of the preview, or null when the source is no larger than the regular one. */
export function filmPreviewLargePath(slug: string): string | null {
  return PREVIEW_SLUGS.has(slug) ? `media/loops/${slug}-hd.mp4` : null;
}

export interface FilmBreakdown {
  slug: string;
  src: string;
  poster: string;
  /** Short muted cut that plays on the card. */
  loop: string;
  note: LocalizedText;
}

/** Real breakdown reels per film. HBO Champions has the storyboard/final pair instead (GoblinCompare). */
export const BREAKDOWNS: FilmBreakdown[] = [
  {
    slug: 'bauducco-shippa',
    src: 'media/lab/bauducco-witcher-breakdown.mp4',
    poster: 'media/loops/breakdown-bauducco-shippa.jpg',
    loop: 'media/loops/breakdown-bauducco-shippa.mp4',
    note: {
      pt: 'A floresta em 3D, a atriz em fundo verde e a composição.',
      en: 'The 3D forest, the actress on green screen and the composite.',
    },
  },
  {
    slug: 'shell-v-power',
    src: 'media/lab/shell-3d-breakdown.mp4',
    poster: 'media/loops/breakdown-shell-v-power.jpg',
    loop: 'media/loops/breakdown-shell-v-power.mp4',
    note: {
      pt: 'A fachada Shell modelada em 3D e aplicada sobre um posto real.',
      en: 'The Shell canopy modeled in 3D and placed over a real station.',
    },
  },
  {
    slug: 'jeep-blackhawk',
    src: 'media/lab/jeep-fx-breakdown.mp4',
    poster: 'media/loops/breakdown-jeep-blackhawk.jpg',
    loop: 'media/loops/breakdown-jeep-blackhawk.mp4',
    note: {
      pt: 'O olho da ave, os céus e a poeira, antes e depois.',
      en: 'The bird’s eye, the skies and the dust, before and after.',
    },
  },
  {
    slug: 'esportes-da-sorte-corinthians',
    src: 'media/lab/esportes-breakdown.mp4',
    poster: 'media/loops/breakdown-esportes-da-sorte-corinthians.jpg',
    loop: 'media/loops/breakdown-esportes-da-sorte-corinthians.mp4',
    note: {
      pt: 'O raio sobre a estátua e as marcas nos uniformes.',
      en: 'The lightning over the statue and the logos on the shirts.',
    },
  },
];

/** Slug of the film whose storyboard, model and final render ship as an interactive pair. */
export const GOBLIN_PAIR_SLUG = 'hbo-champions';

/** Player item for a breakdown reel. */
export function buildBreakdownItem(breakdown: FilmBreakdown, title: string): FilmPlayerItem {
  return {
    title,
    subtitle: 'Breakdown',
    src: assetUrl(breakdown.src),
    poster: assetUrl(breakdown.poster),
  };
}
