import type { ProjectItem, VideoSource } from '../types';
import type { FilmPlayerItem } from '../components/FilmPlayer';
import { assetUrl } from '../lib/assets';
import { HERO_HIGHLIGHTS, PROJECTS, SHOWREEL } from './kinelux';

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
  if (video.kind === 'vimeo') {
    if (video.id === SHOWREEL.id) return SHOWREEL.thumbnail;
    return HERO_HIGHLIGHTS.find((h) => h.vimeoId === video.id)?.thumbnail;
  }
  return undefined;
}

/** Player item for any catalog video: own master when there is one, embed fallback always attached. */
export function buildFilmItem(
  video: VideoSource,
  title: string,
  subtitle?: string,
  aspectRatio?: ProjectItem['aspectRatio'],
): FilmPlayerItem {
  const master = filmMasterPath(video);
  const poster = posterPathFor(video);
  return {
    title,
    subtitle,
    src: master ? assetUrl(master) : undefined,
    poster: poster ? assetUrl(poster) : undefined,
    embed: video,
    aspectRatio,
  };
}
