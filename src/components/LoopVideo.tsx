import { useEffect, useRef, useState } from 'react';
import { playMuted, useInView } from '../lib/ambientVideo';

interface LoopVideoProps {
  /** Absolute media URL (already passed through `assetUrl`). */
  src: string;
}

/**
 * Muted loop laid over a still, inside a `relative` box. It loads and plays only while on screen;
 * the still underneath shows until the first frame is ready, or for good if the video fails.
 */
export function LoopVideo({ src }: LoopVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useInView(videoRef);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (video && inView) return playMuted(video);
  }, [inView]);

  return (
    <video
      ref={videoRef}
      src={src}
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
