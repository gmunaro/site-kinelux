"""Gives the 3D stills a camera move: estimates depth, then renders a seamless loop where the
camera drifts around the subject and a light travels over it.

Output: public/media/loops/still-<name>.mp4 (muted, 6 s, 24 fps).
Needs numpy, opencv-python-headless, onnxruntime and ffmpeg, plus the Depth Anything V2 Small
model (Apache-2.0): huggingface.co/onnx-community/depth-anything-v2-small, onnx/model.onnx.

Usage: python scripts/animate-stills.py <model.onnx> [name ...]
Only re-render when a still changes: every version stays in git history.
"""

import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

MEDIA = Path(__file__).resolve().parent.parent / "public" / "media"
FPS, SECONDS = 24, 6
FRAMES = FPS * SECONDS

# name: (image, horizontal travel, vertical travel, push-in, strength of the light, its color RGB)
# Travel is a share of the width between the nearest and the farthest point.
STILLS = {
    "p1": ("packshots/packshot-01.jpg", 0.022, 0.004, 0.035, 0.50, (1.0, 0.96, 0.88)),
    "p2": ("packshots/packshot-02.jpg", 0.026, 0.004, 0.040, 0.55, (1.0, 0.75, 0.80)),
    "p3": ("packshots/packshot-03.jpg", 0.020, 0.004, 0.025, 0.35, (1.0, 0.90, 0.72)),
    "p4": ("packshots/packshot-04.jpg", 0.018, 0.004, 0.025, 0.45, (1.0, 0.80, 0.60)),
    "p5": ("packshots/packshot-05.jpg", 0.026, 0.010, 0.025, 0.45, (0.75, 1.0, 0.98)),
    "p6": ("packshots/packshot-06.jpg", 0.018, 0.004, 0.030, 0.40, (0.75, 0.88, 1.0)),
    "p7": ("packshots/packshot-07.jpg", 0.026, 0.006, 0.030, 0.70, (1.0, 0.92, 0.78)),
    "p8": ("packshots/packshot-08.jpg", 0.009, 0.004, 0.030, 0.55, (0.80, 0.95, 1.0)),
    "karcher-bot": ("projects/karcher-bot.jpg", 0.024, 0.004, 0.045, 0.40, (1.0, 0.88, 0.80)),
    "dicas-bradesco": ("projects/dicas-bradesco.jpg", 0.020, 0.004, 0.025, 0.30, (1.0, 0.90, 0.75)),
    "expocine-23": ("projects/expocine-23.jpg", 0.024, 0.008, 0.030, 0.55, (1.0, 0.90, 0.85)),
}

# Subjects over a plain background are cut out at this nearness and move on their own layer, with the
# background painted in behind them. The others move as a single surface.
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
    near = np.clip((raw - low) / (high - low + 1e-6), 0, 1).astype(np.float32)
    near = cv2.resize(near, (w, h), interpolation=cv2.INTER_CUBIC)
    # Grows the near side a little, so what stretches is the background and not the subject's edge
    grow = max(3, w // 160) | 1
    near = cv2.dilate(near, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
    return np.clip(cv2.GaussianBlur(near, (0, 0), w / 420), 0, 1)


def spread(values, mask, sigma):
    """Carries the values inside the mask outward, so a layer has no depth step at its edge."""
    weight = mask.astype(np.float32)
    far = cv2.GaussianBlur(values * weight, (0, 0), sigma) / (cv2.GaussianBlur(weight, (0, 0), sigma) + 1e-4)
    soft = cv2.GaussianBlur(weight, (0, 0), 2)
    return (values * soft + far * (1 - soft)).astype(np.float32)


def layers_of(name, source, near):
    """(picture, depth, alpha) from back to front."""
    picture = source.astype(np.float32) / 255
    if name not in CUTOUT:
        return [(picture, near, None)]
    width = source.shape[1]
    disc = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size | 1, size | 1))
    subject = (near > CUTOUT[name]).astype(np.uint8)
    hole = cv2.dilate(subject, disc(width // 60))
    painted = cv2.inpaint(source, hole, 9, cv2.INPAINT_TELEA)
    smooth = cv2.GaussianBlur(painted, (0, 0), width / 110)
    blend = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 3)[..., None]
    back = (painted * (1 - blend) + smooth * blend).astype(np.float32) / 255
    alpha = cv2.GaussianBlur(subject.astype(np.float32), (0, 0), 1.6)
    return [
        (back, spread(near, hole == 0, width / 30), None),
        (picture, spread(near, subject == 1, width / 60), alpha),
    ]


def render(session, name):
    image, travel_x, travel_y, push, light, color = STILLS[name]
    source = cv2.imread(str(MEDIA / image))
    # The packshots of the strip carry letterbox bars; the page frames them at 2.35:1
    h, w = source.shape[:2]
    out_w = w // 2 * 2
    out_h = round(out_w * h / w / 2) * 2
    source = cv2.resize(source, (out_w, out_h), interpolation=cv2.INTER_AREA)
    near = depth_of(session, source)
    layers = layers_of(name, source, near)

    # Relief from depth, for the travelling light
    relief = cv2.GaussianBlur(near, (0, 0), out_w / 300)
    gx = cv2.Sobel(relief, cv2.CV_32F, 1, 0, ksize=5) * out_w / 160
    gy = cv2.Sobel(relief, cv2.CV_32F, 0, 1, ksize=5) * out_w / 160
    norm = np.sqrt(gx * gx + gy * gy + 1)
    nx, ny, nz = -gx / norm, -gy / norm, 1 / norm

    xs, ys = np.meshgrid(np.arange(out_w, dtype=np.float32), np.arange(out_h, dtype=np.float32))
    cx, cy = out_w / 2, out_h / 2
    tint = np.array(color[::-1], np.float32)
    # Enough overscan that the moving edges never show
    base = 1 + 2 * max(travel_x, travel_y * out_w / out_h) + 0.01

    target = MEDIA / "loops" / f"still-{name}.mp4"
    encoder = subprocess.Popen(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{out_w}x{out_h}",
         "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264", "-preset", "slow", "-profile:v", "high",
         "-pix_fmt", "yuv420p", "-crf", "27", "-g", "48", "-movflags", "+faststart", str(target)],
        stdin=subprocess.PIPE,
    )
    for i in range(FRAMES):
        turn = 2 * np.pi * i / FRAMES
        sway_x, sway_y = np.sin(turn) * travel_x * out_w, np.cos(turn) * travel_y * out_w
        # A soft light circles in front of the scene; it only adds, on what is already lit
        lx, ly = cx + np.cos(turn) * out_w * 0.55, cy - out_h * 0.35 + np.sin(turn) * out_h * 0.35
        dx, dy, dz = (lx - xs) / out_w, (ly - ys) / out_w, 0.42 - 0.22 * near
        dist = np.sqrt(dx * dx + dy * dy + dz * dz)
        lambert = np.clip((nx * dx + ny * dy + nz * dz) / dist, 0, 1)
        spark = lambert**12 * 0.6
        glow = light * near * (lambert + spark) * np.exp(-3.2 * (dx * dx + dy * dy))
        frame = None
        for picture, depth, alpha in layers:
            # Backward warp, refined twice so the displacement reads the depth where the ray lands
            map_x, map_y = xs, ys
            for _ in range(3):
                here = cv2.remap(depth, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                scale = base + push * (0.5 - 0.5 * np.cos(turn)) * here
                map_x = (cx + (xs - cx) / scale - sway_x * (here - 0.45)).astype(np.float32)
                map_y = (cy + (ys - cy) / scale - sway_y * (here - 0.45)).astype(np.float32)
            on_subject = glow if alpha is not None or len(layers) == 1 else glow * 0
            amount = on_subject * (0.15 + picture.max(axis=2))
            lit = picture * (1 + 0.9 * amount[..., None] * tint)
            moved = cv2.remap(lit, map_x, map_y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            if alpha is None:
                frame = moved
            else:
                cover = cv2.remap(alpha, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[..., None]
                frame = frame * (1 - cover) + moved * cover
        encoder.stdin.write((np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
    encoder.stdin.close()
    if encoder.wait() != 0:
        raise SystemExit(f"ffmpeg failed on {name}")
    print(f"{target.name}: {out_w}x{out_h}, {target.stat().st_size // 1024} kB", flush=True)


if __name__ == "__main__":
    model, *names = sys.argv[1:]
    depth_session = onnxruntime.InferenceSession(model)
    for still in names or STILLS:
        render(depth_session, still)
