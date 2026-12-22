import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { largeLoopPath, needsLargeLoop, playMuted, useInView } from '../lib/ambientVideo';

interface LoopVideoProps {
  /** Absolute media URL (already passed through `assetUrl`). */
  src: string;
}

/**
 * Muted loop laid over a still, inside a `relative` box. It loads and plays only near the screen;
 * the still underneath shows until the first frame is ready, or for good if the video fails.
 */
export function LoopVideo({ src }: LoopVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useInView(videoRef, '200px 0px');
  const [started, setStarted] = useState(false);
  const [large, setLarge] = useState(false);

  useLayoutEffect(() => setLarge(needsLargeLoop(videoRef.current)), []);

  useEffect(() => {
    const video = videoRef.current;
    if (video && inView) return playMuted(video);
  }, [inView]);

  return (
    <video
      ref={videoRef}
      src={large ? largeLoopPath(src) : src}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setStarted(true)}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
        started ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
