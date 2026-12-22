import { assetUrl } from '../lib/assets';
import { filmPreviewPath } from '../data/films';
import { isStill } from '../data/stills';
import { DepthStill } from './DepthStill';
import { LoopVideo } from './LoopVideo';

interface FilmFrameProps {
  slug: string;
  image: string;
  /** Empty when the film title sits right next to the frame. */
  alt?: string;
  /** Above the fold: load now and decode before paint. */
  priority?: boolean;
  /** Sets the aspect ratio of the frame. */
  className?: string;
}

/** A film still with its muted loop on top or, without footage, moving in 3D. It is also what page transitions morph. */
export function FilmFrame({
  slug,
  image,
  alt = '',
  priority = false,
  className = 'aspect-video',
}: FilmFrameProps) {
  const preview = filmPreviewPath(slug);
  return (
    <div data-film-frame={slug} className={`relative overflow-hidden bg-surface ${className}`}>
      <img
        src={assetUrl(image)}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : undefined}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {preview && <LoopVideo src={assetUrl(preview)} />}
      {isStill(slug) && <DepthStill id={slug} image={image} />}
    </div>
  );
}
