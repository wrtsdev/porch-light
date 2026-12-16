# Animatic maker: turns an approved still into a moving shot (slow push-in, two
# layers of light-tinted rain, film grain). Usage: python3 tools/make_animatic.py still.png out.mp4
# Then add sound and encode to the delivery spec (see docs/DEPLOYMENT.md / prompt pack).
import subprocess, sys, math
import numpy as np, cv2

SRC, OUT_V = sys.argv[1], sys.argv[2]
W, H, FPS, DUR = 1080, 1920, 24, 6.0
N = int(FPS * DUR)
rng = np.random.default_rng(7)

img = cv2.imread(SRC, cv2.IMREAD_COLOR)
base = cv2.resize(img, (1188, 2112), interpolation=cv2.INTER_LANCZOS4)  # 10% headroom
bh, bw = base.shape[:2]

# Light map for tinting rain: amber near the streetlight and shop window, cool elsewhere.
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def glow(cx, cy, r): return np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * r * r)))
warm = np.clip(1.25 * glow(0.66 * W, 0.03 * H, 420) + 0.7 * glow(0.08 * W, 0.40 * H, 380) + 0.35 * glow(0.6 * W, 0.75 * H, 600), 0, 1)[..., None]
cool = np.array([215, 200, 185], np.float32)   # BGR blue-gray
amber = np.array([90, 185, 255], np.float32)   # BGR amber
tint = (cool * (1 - warm) + amber * warm) / 255.0
bright = (0.35 + 0.9 * warm).astype(np.float32)

def streaks(n, lmin, lmax, vmin, vmax, amin, amax, thick):
    return dict(x=rng.uniform(-100, W + 100, n), y=rng.uniform(-H, H, n), l=rng.uniform(lmin, lmax, n),
                v=rng.uniform(vmin, vmax, n), a=rng.uniform(amin, amax, n), t=thick)
far = streaks(900, 18, 45, 1500, 2100, 0.10, 0.28, 1)
near = streaks(140, 70, 150, 2400, 3200, 0.18, 0.45, 2)
SLANT = 0.06

grain = [rng.normal(0, 3.0, (H, W, 1)).astype(np.float32) for _ in range(6)]

def ease(t): return t * t * (3 - 2 * t)

ff = subprocess.Popen(
    ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
     "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), OUT_V],
    stdin=subprocess.PIPE)

for i in range(N):
    t = i / FPS
    p = ease(i / (N - 1))
    z = 1.0 + 0.075 * p                       # push-in
    cw, ch = bw / z, bh / z
    cx = bw * (0.50 - 0.06 * p)               # drift toward Mara's face
    cy = bh * (0.50 - 0.10 * p)
    cx = min(max(cx, cw / 2), bw - cw / 2); cy = min(max(cy, ch / 2), bh - ch / 2)
    k = W / cw
    M = np.float32([[k, 0, -k * (cx - cw / 2)], [0, k, -k * (cy - ch / 2)]])
    frame = cv2.warpAffine(base, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT).astype(np.float32)

    layer = np.zeros((H, W), np.uint8)
    for s in (far, near):
        y = (s["y"] + s["v"] * t) % (H + 300) - 150
        x = s["x"] + y * SLANT
        for j in range(len(x)):
            x0, y0 = int(x[j]), int(y[j])
            x1, y1 = int(x[j] + s["l"][j] * SLANT), int(y[j] + s["l"][j])
            cv2.line(layer, (x0, y0), (x1, y1), int(255 * s["a"][j]), s["t"], cv2.LINE_AA)
    rain = layer.astype(np.float32)[..., None] / 255.0
    frame += rain * tint * bright * 255.0 * 0.9
    frame += grain[i % len(grain)]
    ff.stdin.write(np.clip(frame, 0, 255).astype(np.uint8).tobytes())

ff.stdin.close()
ff.wait()
print("frames", N)
