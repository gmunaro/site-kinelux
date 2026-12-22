"""Prepares the 3D stills for src/lib/depthScene.ts, which moves camera and light around them live.

Output, in public/media/depth/:
  <name>.webp         R = nearness, G and B = slope of the surface (what the light reads)
  <name>-front.webp   the subject alone, for stills whose subject moves on its own layer
  <name>-back.jpg     the same picture with the background painted in behind the subject
  <name>-back.webp    nearness and slope of that background

Needs numpy, opencv-python-headless and onnxruntime, plus the Depth Anything V2 Small model
(Apache-2.0): huggingface.co/onnx-community/depth-anything-v2-small, onnx/model.onnx.

Usage: python scripts/depth-stills.py <model.onnx> [name ...]
"""

import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

MEDIA = Path(__file__).resolve().parent.parent / "public" / "media"
OUT = MEDIA / "depth"
MAP_WIDTH = 960

STILLS = {
    **{f"p{n}": f"packshots/packshot-0{n}.jpg" for n in range(1, 9)},
    "karcher-bot": "projects/karcher-bot.jpg",
    "dicas-bradesco": "projects/dicas-bradesco.jpg",
    "expocine-23": "projects/expocine-23.jpg",
}

# Subjects over a plain background are cut out at this nearness. Keep in step with `cutout` in
# src/data/stills.ts.
CUTOUT = {"p4": 0.62, "p5": 0.30, "p7": 0.42}


def depth_of(session, bgr):
    """Nearness, 0 (far) to 1 (near), with edges aligned to the picture."""
    h, w = bgr.shape[:2]
    side = 14 * 44
    small = cv2.resize(bgr, (side, max(14, round(side * h / w / 14) * 14)), interpolation=cv2.INTER_AREA)
    rgb = small[:, :, ::-1].astype(np.float32) / 255
    rgb = (rgb - (0.485, 0.456, 0.406)) / (0.229, 0.224, 0.225)
    raw = session.run(None, {"pixel_values": rgb.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    low, high = np.percentile(raw, (2, 98))
    near = (raw - low) / (high - low + 1e-6)
    # Eases into both ends: a hard clip leaves a plateau whose rim the light picks up
    ends = 0.15
    near = np.where(near > 1 - ends, 1 - ends * np.exp(-(near - 1 + ends) / ends), near)
    near = np.where(near < ends, ends * np.exp((near - ends) / ends), near).astype(np.float32)
    near = cv2.resize(near, (w, h), interpolation=cv2.INTER_CUBIC)
    # Grows the near side a little, so what stretches is the background and not the subject's edge
    grow = max(3, w // 160) | 1
    near = cv2.dilate(near, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
    return np.clip(cv2.GaussianBlur(near, (0, 0), w / 420), 0, 1)


def spread(values, mask, sigma):
    """Carries the values inside the mask outward, so a layer has no depth step at its edge."""
    weight = mask.astype(np.float32)
    far = cv2.GaussianBlur(values * weight, (0, 0), sigma) / (cv2.GaussianBlur(weight, (0, 0), sigma) + 1e-4)
    soft = cv2.GaussianBlur(weight, (0, 0), values.shape[1] / 540)
    return (values * soft + far * (1 - soft)).astype(np.float32)


def write_map(path, near):
    w = near.shape[1]
    relief = cv2.GaussianBlur(near, (0, 0), w / 300)
    gx = cv2.Sobel(relief, cv2.CV_32F, 1, 0, ksize=5) * w / 160
    gy = cv2.Sobel(relief, cv2.CV_32F, 0, 1, ksize=5) * w / 160
    norm = np.sqrt(gx * gx + gy * gy + 1)
    packed = np.dstack([-gy / norm * 0.5 + 0.5, -gx / norm * 0.5 + 0.5, near])
    size = (MAP_WIDTH, round(near.shape[0] * MAP_WIDTH / w))
    packed = cv2.resize(packed, size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(path), (np.clip(packed, 0, 1) * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])


def prepare(session, name):
    source = cv2.imread(str(MEDIA / STILLS[name]))
    near = depth_of(session, source)
    if name not in CUTOUT:
        write_map(OUT / f"{name}.webp", near)
        return
    width = source.shape[1]
    disc = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size | 1, size | 1))
    subject = (near > CUTOUT[name]).astype(np.uint8)
    # The map was grown past the subject; its outline goes back to where the picture has it
    tight = cv2.erode(subject, disc(width // 150))
    hole = cv2.dilate(subject, disc(width // 60))
    # The fill is smooth anyway, so it is painted small
    small = (width // 3, source.shape[0] // 3)
    painted = cv2.inpaint(cv2.resize(source, small, interpolation=cv2.INTER_AREA),
                          cv2.resize(hole, small, interpolation=cv2.INTER_NEAREST), 6, cv2.INPAINT_TELEA)
    smooth = cv2.GaussianBlur(cv2.resize(painted, source.shape[1::-1], interpolation=cv2.INTER_CUBIC), (0, 0), width / 110)
    blend = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), width / 360)[..., None]
    back = source * (1 - blend) + smooth * blend
    alpha = cv2.GaussianBlur(tight.astype(np.float32), (0, 0), width / 900)
    cv2.imwrite(str(OUT / f"{name}-back.jpg"), back.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
    cv2.imwrite(str(OUT / f"{name}-front.webp"), np.dstack([source, (alpha * 255).astype(np.uint8)]),
                [cv2.IMWRITE_WEBP_QUALITY, 92])
    # The background is out of focus: soft depth keeps its own steps from showing as lines
    write_map(OUT / f"{name}-back.webp", cv2.GaussianBlur(spread(near, hole == 0, width / 30), (0, 0), width / 28))
    write_map(OUT / f"{name}.webp", spread(near, subject == 1, width / 60))


if __name__ == "__main__":
    model, *names = sys.argv[1:]
    OUT.mkdir(exist_ok=True)
    depth_session = onnxruntime.InferenceSession(model)
    for still in names or STILLS:
        prepare(depth_session, still)
    for file in sorted(OUT.iterdir()):
        print(file.name, file.stat().st_size // 1024, "kB")
