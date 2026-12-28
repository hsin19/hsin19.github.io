# 4K Layer Separation Pipeline

The separation pipeline is standard Python + PyTorch using three open-source models and has no vendor lock-in:

| Model                        | Source                                        | Purpose                                                                              |
| ---------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Big-LaMa` (`big-lama.pt`)   | `enesmsahin/simple-lama-inpainting` release   | Pure structural object erasure (extends terrain without hallucinating a new subject) |
| `RealESRGAN_x4plus_anime_6B` | `xinntao/Real-ESRGAN` (loaded via `spandrel`) | Unified 4x painterly super-resolution matching ground and subject line weight        |
| `BiRefNet`                   | `ZhengPeng7/BiRefNet`                         | High-precision botanical/fine-edge alpha matting                                     |

## Where to Run It

Pick whichever runtime is easiest for you:

1. **Local GPU / Apple Silicon / CPU** (no cloud account required):
   Run the script with `uv run` in a scratch directory (`torch`, `torchvision`, `spandrel`, `transformers`, `timm`, `kornia`, `safetensors`, `einops`, `opencv-python-headless`, `pillow`, `numpy`). On NVIDIA CUDA it takes ~1–2 minutes; on Apple Silicon MPS or CPU, adjust `DEVICE` and disable `.half()` on CPU.
2. **Google Colab** (free/Pro T4 GPU, ~1–2 minutes):
   - Via CLI:
     ```bash
     uv tool install google-colab-cli
     colab new --gpu T4 -s artpipe
     colab install -s artpipe spandrel transformers timm kornia safetensors einops opencv-python-headless
     colab upload -s artpipe master_scene.jpg /content/master_scene.jpg
     colab exec -s artpipe --timeout 600 -f pipeline.py
     # Download previews & finals, then ALWAYS stop the runtime immediately:
     colab stop --all && colab sessions && colab usage
     ```
   - Or paste the script directly into a browser Colab notebook with a T4 runtime.
3. **Any other cloud GPU or GUI workflow**:
   Kaggle Notebooks, Modal, RunPod, ComfyUI, or manual layering in Photoshop / Affinity / Krita work identically as long as the exported `.webp` files match the stage asset contract in `SKILL.md`.

## Reference Separation Script (`pipeline.py`)

Adjust `WORK_DIR`, `ERASE_POLYGON`, `CROP_BOX`, and `MIST_BOX` for your master image.

```python
import gc
import json
import os
import urllib.request
from pathlib import Path

# Avoids a 60s secret-vault timeout when running inside Google Colab.
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"

import cv2
import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFilter
from spandrel import ModelLoader
from torchvision import transforms
from transformers import AutoModelForImageSegmentation

WORK_DIR = Path(os.environ.get("ART_WORK_DIR", "/content"))
OUT = WORK_DIR / "out"
OUT.mkdir(parents=True, exist_ok=True)

DEVICE = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
USE_FP16 = DEVICE == "cuda"

# Relative coordinates (0..1) tuned to the master illustration.
ERASE_POLYGON = [
    (0.305, 0.035), (0.695, 0.035), (0.695, 0.375),
    (0.605, 0.455), (0.640, 0.595), (0.575, 0.625),
    (0.435, 0.615), (0.390, 0.545), (0.435, 0.465),
    (0.305, 0.365),
]
CROP_BOX = (0.295, 0.030, 0.705, 0.635)  # x0, y0, x1, y1
MIST_BOX = (32.0, 48.0, 38.0, 20.0)      # leftPct, topPct, widthPct, heightPct


def clear_memory() -> None:
    gc.collect()
    if DEVICE == "cuda":
        torch.cuda.empty_cache()


esrgan_path = WORK_DIR / "RealESRGAN_x4plus_anime_6B.pth"
if not esrgan_path.exists():
    urllib.request.urlretrieve(
        "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth",
        esrgan_path,
    )

lama_path = WORK_DIR / "big-lama.pt"
if not lama_path.exists():
    urllib.request.urlretrieve(
        "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt",
        lama_path,
    )

# 1. Structural erasure via Big-LaMa (zero hallucinated replacement subjects).
master = Image.open(WORK_DIR / "master_scene.jpg").convert("RGB")
pw, ph = master.size

mask = Image.new("L", (pw, ph), 0)
ImageDraw.Draw(mask).polygon([(int(pw * x), int(ph * y)) for x, y in ERASE_POLYGON], fill=255)
mask_dil = mask.filter(ImageFilter.MaxFilter(11))

lama_device = "cuda" if DEVICE == "cuda" else "cpu"
lama = torch.jit.load(str(lama_path), map_location=lama_device).eval()
pad_w, pad_h = (8 - pw % 8) % 8, (8 - ph % 8) % 8
img_np = np.asarray(master, dtype=np.float32) / 255.0
msk_np = (np.asarray(mask_dil, dtype=np.float32) > 127).astype(np.float32)
if pad_w or pad_h:
    img_np = np.pad(img_np, ((0, pad_h), (0, pad_w), (0, 0)), mode="reflect")
    msk_np = np.pad(msk_np, ((0, pad_h), (0, pad_w)), mode="constant")

with torch.no_grad():
    res_t = lama(
        torch.from_numpy(img_np).permute(2, 0, 1).unsqueeze(0).to(lama_device),
        torch.from_numpy(msk_np).unsqueeze(0).unsqueeze(0).to(lama_device),
    )[0, :, :ph, :pw].clamp(0, 255)
    if float(res_t.max()) <= 1.5:
        res_t = res_t * 255.0
    bg_np = res_t.permute(1, 2, 0).cpu().numpy().round().astype(np.uint8)

bg_clean = Image.composite(Image.fromarray(bg_np), master, mask_dil.filter(ImageFilter.GaussianBlur(9)))
bg_clean.save(OUT / "preview-ground.jpg", "JPEG", quality=92)
del lama
clear_memory()

# 2. Unified 4x Real-ESRGAN Anime upscale so ground and subject share identical line weight.
upscaler = ModelLoader().load_from_file(str(esrgan_path)).eval().to(DEVICE)
if USE_FP16:
    upscaler = upscaler.half()


@torch.no_grad()
def upscale_rgb(pil_img: Image.Image, tile: int = 384, pad: int = 32) -> Image.Image:
    rgb = pil_img.convert("RGB")
    w, h = rgb.size
    tensor = torch.from_numpy(np.asarray(rgb, dtype=np.float32) / 255.0).permute(2, 0, 1).unsqueeze(0).to(DEVICE)
    if USE_FP16:
        tensor = tensor.half()
    scale = 4
    out = torch.zeros((1, 3, h * scale, w * scale), dtype=tensor.dtype, device=DEVICE)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            px0, py0 = max(0, x - pad), max(0, y - pad)
            px1, py1 = min(w, x + tile + pad), min(h, y + tile + pad)
            sr = upscaler(tensor[:, :, py0:py1, px0:px1]).clamp(0, 1)
            ox0, oy0 = (x - px0) * scale, (y - py0) * scale
            sw, sh = min(tile, w - x) * scale, min(tile, h - y) * scale
            out[:, :, y * scale : y * scale + sh, x * scale : x * scale + sw] = sr[:, :, oy0 : oy0 + sh, ox0 : ox0 + sw]
    return Image.fromarray((out.squeeze(0).permute(1, 2, 0).float().cpu().numpy() * 255.0).round().astype(np.uint8))


ground_4k = upscale_rgb(bg_clean).resize((3840, 2160), Image.Resampling.LANCZOS)
ground_4k.save(OUT / "world-ground.webp", "WEBP", quality=89, method=6)

# Calibrated pre-blurred plate for Act 2 rack focus (scale blur down by the close-up zoom factor).
ground_blur = ground_4k.resize((2560, 1440), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(radius=1.4))
ground_blur.save(OUT / "world-ground-blur.webp", "WEBP", quality=86, method=6)

x0, y0 = int(round(pw * CROP_BOX[0])), int(round(ph * CROP_BOX[1]))
x1, y1 = int(round(pw * CROP_BOX[2])), int(round(ph * CROP_BOX[3]))
subject_4x = upscale_rgb(master.crop((x0, y0, x1, y1)))

canopy_path = WORK_DIR / "master_canopy.jpg"
canopy_4x = upscale_rgb(Image.open(canopy_path).convert("RGB")) if canopy_path.exists() else None
del upscaler
clear_memory()

# 3. BiRefNet fine-edge matting + sky despill + subtle seam feathering.
birefnet = AutoModelForImageSegmentation.from_pretrained("ZhengPeng7/BiRefNet", trust_remote_code=True).eval().to(DEVICE)
if USE_FP16:
    birefnet = birefnet.half()

tf = transforms.Compose([
    transforms.Resize((1024, 1024)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


@torch.no_grad()
def predict_mask(pil_img: Image.Image) -> np.ndarray:
    inp = tf(pil_img).unsqueeze(0).to(DEVICE)
    if USE_FP16:
        inp = inp.half()
    pred = birefnet(inp)[-1].sigmoid().float().cpu()[0, 0].numpy()
    return np.asarray(
        Image.fromarray((pred * 255).clip(0, 255).astype(np.uint8)).resize(pil_img.size, Image.Resampling.LANCZOS),
        dtype=np.float32,
    ) / 255.0


m = predict_mask(subject_4x)
arr = np.asarray(subject_4x.convert("RGBA"), dtype=np.float32).copy()
H, W, _ = arr.shape
r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
blue_excess = b - np.maximum(r, g)
m = np.where((blue_excess > 20) & (b > 130), 0.0, m)

ny = np.linspace(0.0, 1.0, H)[:, None]
bot_fade = np.clip((0.975 - ny) / 0.125, 0.0, 1.0)
bot_fade = bot_fade * bot_fade * (3.0 - 2.0 * bot_fade)
m = m * bot_fade
m_soft = cv2.GaussianBlur(m.astype(np.float32), (0, 0), sigmaX=1.1)
m = np.where(m > 0.92, m, m_soft)

arr[:, :, 2] = np.where((m < 0.96) & (blue_excess > 5), np.minimum(b, np.maximum(r, g) * 0.94), b)
arr[:, :, 3] = (m * 255.0).clip(0, 255)
subject_rgba = Image.fromarray(arr.astype(np.uint8), mode="RGBA")
subject_rgba.save(OUT / "world-tree.webp", "WEBP", quality=90, method=6)
subject_rgba.resize((1000, int(1000 * H / W)), Image.Resampling.LANCZOS).save(OUT / "preview-subject.png", "PNG")

if canopy_4x is not None:
    mc = predict_mask(canopy_4x)
    ca = np.asarray(canopy_4x.convert("RGBA"), dtype=np.float32).copy()
    ch, cw, _ = ca.shape
    cb_ex = ca[:, :, 2] - np.maximum(ca[:, :, 0], ca[:, :, 1])
    mc = np.where((cb_ex > 24) & (ca[:, :, 2] > 145), 0.0, mc)
    mc = np.where(np.linspace(0.0, 1.0, ch)[:, None] > 0.92, 1.0, mc)
    ca[:, :, 2] = np.where((mc < 0.97) & (cb_ex > 4), np.minimum(ca[:, :, 2], np.maximum(ca[:, :, 0], ca[:, :, 1]) * 0.92), ca[:, :, 2])
    ca[:, :, 3] = (mc * 255.0).clip(0, 255)
    rows = np.where(ca[:, :, 3].max(axis=1) > 8)[0]
    top_row = max(0, int(rows[0]) - 24) if len(rows) else 0
    can_img = Image.fromarray(ca.astype(np.uint8), mode="RGBA").crop((0, top_row, cw, ch))
    can_img = can_img.resize((2880, int(round(can_img.height * 2880 / can_img.width))), Image.Resampling.LANCZOS)
    can_img.save(OUT / "canopy-cutout.webp", "WEBP", quality=89, method=6)
    can_img.resize((1200, int(1200 * can_img.height / can_img.width)), Image.Resampling.LANCZOS).save(OUT / "preview-canopy.png", "PNG")

del birefnet
clear_memory()

# 4. Soft foreground ridge mist + verification composite.
mw, mh = 1280, 460
rng = np.random.default_rng(42)
noise = sum(
    cv2.resize(rng.random(sz, dtype=np.float32), (mw, mh), interpolation=cv2.INTER_CUBIC) * wt
    for sz, wt in [((10, 28), 0.45), ((22, 60), 0.32), ((48, 130), 0.16), ((96, 260), 0.07)]
)
noise = (noise - noise.min()) / max(1e-6, noise.max() - noise.min())
my, mx = np.mgrid[0:mh, 0:mw]
nmx, nmy = (mx / (mw - 1) - 0.5) * 2.0, (my / (mh - 1) - 0.5) * 2.0
env = np.clip(
    np.exp(-(((nmx + 0.36) / 0.46) ** 2 + ((nmy - 0.14) / 0.58) ** 2)) * 0.85
    + np.exp(-(((nmx - 0.40) / 0.48) ** 2 + ((nmy - 0.08) / 0.60) ** 2)) * 0.92
    + np.exp(-(((nmx) / 0.65) ** 2 + ((nmy - 0.32) / 0.45) ** 2)) * 0.65,
    0.0,
    1.0,
)
alpha = cv2.GaussianBlur(
    (env * np.clip((1 - np.abs(nmx)) / 0.25, 0, 1) * np.clip((1 - np.abs(nmy)) / 0.28, 0, 1) * (0.42 + 0.58 * noise) * 0.72).astype(np.float32),
    (0, 0),
    sigmaX=7.0,
)
mist = np.zeros((mh, mw, 4), dtype=np.uint8)
mist[:, :, 0] = (218 + 24 * noise).astype(np.uint8)
mist[:, :, 1] = (229 + 20 * noise).astype(np.uint8)
mist[:, :, 2] = (238 + 15 * noise).astype(np.uint8)
mist[:, :, 3] = np.clip(alpha * 255, 0, 255).astype(np.uint8)
mist_img = Image.fromarray(mist, mode="RGBA")
mist_img.save(OUT / "root-mist-fg.webp", "WEBP", quality=88, method=6)

gw, gh = ground_4k.size
verify = ground_4k.convert("RGBA")
verify.alpha_composite(
    subject_rgba.resize((int(round(gw * (x1 - x0) / pw)), int(round(gh * (y1 - y0) / ph))), Image.Resampling.LANCZOS),
    (int(round(gw * x0 / pw)), int(round(gh * y0 / ph))),
)
verify.alpha_composite(
    mist_img.resize((int(round(gw * MIST_BOX[2] / 100)), int(round(gh * MIST_BOX[3] / 100))), Image.Resampling.LANCZOS),
    (int(round(gw * MIST_BOX[0] / 100)), int(round(gh * MIST_BOX[1] / 100))),
)
verify.convert("RGB").resize((1344, 756), Image.Resampling.LANCZOS).save(OUT / "preview-composite.jpg", "JPEG", quality=93)

meta = {
    "subject": {
        "leftPct": round(x0 / pw * 100, 4),
        "topPct": round(y0 / ph * 100, 4),
        "widthPct": round((x1 - x0) / pw * 100, 4),
        "heightPct": round((y1 - y0) / ph * 100, 4),
    },
    "mist": {"leftPct": MIST_BOX[0], "topPct": MIST_BOX[1], "widthPct": MIST_BOX[2], "heightPct": MIST_BOX[3]},
}
(OUT / "layer-meta.json").write_text(json.dumps(meta, indent=2))
print("DONE:", meta)
```

## Extracting a Small Movable Sprite (e.g., Harbor Boat)

To animate a small object that was painted into `world-ground.webp` without leaving a static ghost behind:

1. Crop tightly around the object, run `BiRefNet`, knock out any trapped water/sky color between sails or rigging (for turquoise bay water: `g > r + 18 and b > r + 18 and b > 105`), trim with `getbbox()`, and save as `.webp`.
2. Crop a local patch (~20% of the canvas around the object), erase only the object and its shadow with `Big-LaMa`, feather the patch mask, and paste back onto `world-ground.webp` so the rest of the 4K canvas stays untouched.
3. Regenerate `world-ground-blur.webp` from the cleaned `world-ground.webp`.
