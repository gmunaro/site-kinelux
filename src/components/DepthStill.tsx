import { useEffect, useRef, useState } from 'react';
import { STILLS, stillFiles, type StillId } from '../data/stills';
import { assetUrl } from '../lib/assets';
import { useInView } from '../lib/ambientVideo';
import { mountStill } from '../lib/depthScene';

interface DepthStillProps {
  id: StillId;
  /** The picture, relative to the site root: the same one shown under this canvas. */
  image: string;
}

/**
 * Live 3D version of a still, laid over its picture inside a `relative` box. Camera and light follow
 * the pointer. It runs only near the screen; the picture underneath shows until the first frame.
 */
export function DepthStill({ id, image }: DepthStillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const near = useInView(canvasRef, '200px 0px');
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !near) return;
    const files = stillFiles(id);
    return mountStill(
      canvas,
      {
        picture: assetUrl(image),
        depth: assetUrl(files.depth),
        front: files.front && assetUrl(files.front),
        back: files.back && assetUrl(files.back),
        backDepth: files.backDepth && assetUrl(files.backDepth),
      },
      STILLS[id],
      () => setDrawn(true),
    );
  }, [near, id, image]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${
        drawn ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
