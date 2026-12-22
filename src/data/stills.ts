/** How camera and light move around each 3D still (src/lib/depthScene.ts). */
export interface StillMotion {
  /** Shift between the nearest and the farthest point, as a share of the width and of the height. */
  travel: readonly [number, number];
  /** Strength of the travelling light. */
  light: number;
  /** Color of the light, RGB from 0 to 1. */
  tint: readonly [number, number, number];
  /** The subject moves on its own layer. Keep in step with CUTOUT in scripts/depth-stills.py. */
  cutout?: boolean;
}

/** Keyed by the file name in media/depth/. */
export const STILLS = {
  p1: { travel: [0.025, 0.014], light: 0.9, tint: [1, 0.96, 0.88] },
  p2: { travel: [0.034, 0.016], light: 0.9, tint: [1, 0.75, 0.8] },
  p3: { travel: [0.028, 0.016], light: 0.35, tint: [1, 0.9, 0.72] },
  p4: { travel: [0.026, 0.014], light: 0.75, tint: [1, 0.8, 0.6], cutout: true },
  p5: { travel: [0.036, 0.024], light: 0.6, tint: [0.75, 1, 0.98], cutout: true },
  p6: { travel: [0.026, 0.016], light: 0.5, tint: [0.75, 0.88, 1] },
  p7: { travel: [0.036, 0.02], light: 0.7, tint: [1, 0.92, 0.78], cutout: true },
  p8: { travel: [0.014, 0.012], light: 0.5, tint: [0.8, 0.95, 1] },
  'karcher-bot': { travel: [0.032, 0.016], light: 0.7, tint: [1, 0.88, 0.8] },
  'dicas-bradesco': { travel: [0.028, 0.014], light: 0.5, tint: [1, 0.9, 0.75] },
  'expocine-23': { travel: [0.032, 0.02], light: 0.9, tint: [1, 0.9, 0.85] },
} satisfies Record<string, StillMotion>;

export type StillId = keyof typeof STILLS;

export function isStill(id: string): id is StillId {
  return id in STILLS;
}

/** Files a still needs besides its picture, relative to the site root. */
export function stillFiles(id: StillId) {
  const motion: StillMotion = STILLS[id];
  const base = `media/depth/${id}`;
  return {
    depth: `${base}.webp`,
    front: motion.cutout ? `${base}-front.webp` : null,
    back: motion.cutout ? `${base}-back.jpg` : null,
    backDepth: motion.cutout ? `${base}-back.webp` : null,
  };
}
