import { useEffect, useRef, useState, type RefObject } from 'react';
import { assetUrl } from '../lib/assets';
import { filmPreviewPath } from '../data/films';
import { useAmbientVideo, useInView, useMediaQuery } from '../lib/useAmbientVideo';

interface FilmFrameProps {
  slug: string;
  image: string;
  /** Empty when the film title sits right next to the frame. */
  alt?: string;
  /** Card the pointer enters to start the preview. Without it the frame is a still. */
  previewTrigger?: RefObject<HTMLElement | null>;
  /** Above the fold: load now and decode before paint. */
  priority?: boolean;
  /** Sets the aspect ratio of the frame. */
  className?: string;
}

/**
 * A film still, optionally with its muted preview: on hover with a mouse, once through when the
 * card crosses the middle of a touch screen. It is also what page transitions morph.
 */
export function FilmFrame({
  slug,
  image,
  alt = '',
  previewTrigger,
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
      {preview && previewTrigger && (
        <FramePreview src={assetUrl(preview)} trigger={previewTrigger} />
      )}
    </div>
  );
}

function FramePreview({ src, trigger }: { src: string; trigger: RefObject<HTMLElement | null> }) {
  const allowed = useAmbientVideo();
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const centered = useInView(trigger, '-38% 0px -38% 0px');
  const [hovered, setHovered] = useState(false);
  const [showing, setShowing] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const active = allowed && (canHover ? hovered : centered);

  useEffect(() => {
    const el = trigger.current;
    if (!el) return;
    const enter = () => setHovered(true);
    const leave = () => setHovered(false);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
    };
  }, [trigger]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active) {
      video.currentTime = 0;
      video.play().catch(() => {});
    } else {
      video.pause();
      setShowing(false);
    }
  }, [active]);

  if (!allowed) return null;
  return (
    <video
      ref={videoRef}
      src={src}
      muted
      playsInline
      loop={canHover}
      preload="none"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setShowing(true)}
      onEnded={() => setShowing(false)}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
        showing ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
