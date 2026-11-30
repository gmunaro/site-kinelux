import type { VideoSource } from '../types';

/** Embed URL for the Vimeo/YouTube fallback player; null for still-only sources. */
export function embedUrlFor(video: VideoSource, autoplay: boolean): string | null {
  const ap = autoplay ? '1' : '0';
  if (video.kind === 'vimeo') {
    return `https://player.vimeo.com/video/${video.id}?autoplay=${ap}&title=0&byline=0&portrait=0&dnt=1`;
  }
  if (video.kind === 'youtube') {
    return `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=${ap}&rel=0`;
  }
  return null;
}

/** Public page of the film on its platform, for the "open on Vimeo/YouTube" link. */
export function externalUrlFor(video: VideoSource): string | null {
  if (video.kind === 'vimeo') return `https://vimeo.com/${video.id}`;
  if (video.kind === 'youtube') return `https://www.youtube.com/watch?v=${video.id}`;
  return null;
}
