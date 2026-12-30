# /// script
# # Big-LaMa is a TorchScript file, which torch 2.16 and Python 3.14 can no longer load.
# requires-python = ">=3.11,<3.14"
# dependencies = [
#   "einops", "kornia", "numpy", "opencv-python-headless", "pillow", "safetensors",
#   "spandrel", "timm", "torch<2.16", "torchvision", "transformers",
# ]
# ///
"""Example: splits one painting into a clean ground and a cut-out tree. Copy it and change it to fit the job.

Reads master.jpg from the working directory and writes to ./out. The models and LAYOUT are what the plates of December
2026 were made with; see SKILL.md for when to swap them.
"""

import json
import os
import urllib.request
from pathlib import Path

# BiRefNet needs an operation that Apple's GPU lacks. Read when torch is imported.
os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
# Saves a one-minute wait on Colab for a token that is not needed.
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"

import cv2
import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFilter
from spandrel import ModelLoader
from transformers import AutoModelForImageSegmentation

# Pixels of a 1344x756 painting; outlines are "x,y x,y ...".
SIZE = (1344, 756)
LAYOUT = {
    "erase": [
        # World Tree. The wide feather suits its misty roots.
        {
            "feather": 9,
            "outline": "410,26 934,26 934,284 813,344 860,450 773,472 585,465 524,412 585,352 410,276",
        },
        # Sailboat with its shadow and reflection.
        {
            "outline": "236,688 252,678 258,660 251,641 266,635 284,650 286,668 297,660 300,668 292,680 306,679 "
            "300,690 309,702 287,702 288,722 284,733 262,733 254,722 250,706 238,698",
        },
        # Its wake.
        {
            "outline": "172,727 173,717 198,705 238,692 252,700 290,699 262,716 240,730 202,752 "
            "190,748 206,733 184,726",
        },
        # Dark patch in the bay that looked like the shadow of a missing boat, with the foam around it.
        {
            "outline": "308,662 318,634 340,642 350,650 362,656 364,668 354,680 328,680 308,672",
        },
    ],
    # The tree, with room around it.
    "subject": (396, 23, 948, 480),
}

OUT = Path("out")
DEVICE = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"


def download(url: str) -> str:
    path = Path(url.rsplit("/", 1)[1])
    if not path.exists():
        urllib.request.urlretrieve(url, path)
    return str(path)


def smooth(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


@torch.no_grad()
def erase(lama, picture: Image.Image, areas: list[dict]) -> Image.Image:
    """Fills in all areas at once, so nothing that is about to go is used to fill in something else."""
    w, h = picture.size
    hidden = Image.new("L", (w, h))
    use = np.zeros((h, w), np.float32)
    for area in areas:
        shape = Image.new("L", (w, h))
        outline = [tuple(map(int, point.split(","))) for point in area["outline"].split()]
        ImageDraw.Draw(shape).polygon(outline, fill=255)
        # 4px wider, so that no rim of the object is left to be smeared. Use less next to something that stays.
        shape = shape.filter(ImageFilter.MaxFilter(9))
        hidden.paste(255, mask=shape)
        part = np.asarray(shape.filter(ImageFilter.GaussianBlur(area.get("feather", 1))), np.float32) / 255
        use = np.maximum(use, part)
    # Sides have to be multiples of 8.
    pad = ((0, -h % 8), (0, -w % 8))
    image = np.pad(np.asarray(picture, np.float32) / 255, (*pad, (0, 0)), mode="reflect")
    mask = np.pad((np.asarray(hidden) > 127).astype(np.float32), pad)
    device = next(lama.parameters()).device
    filled = lama(
        torch.from_numpy(image).permute(2, 0, 1)[None].to(device), torch.from_numpy(mask)[None, None].to(device)
    )
    filled = filled[0, :, :h, :w].permute(1, 2, 0).float().cpu().numpy().clip(0, 1) * 255
    use = use[..., None]
    return Image.fromarray((filled * use + np.asarray(picture, np.float32) * (1 - use)).round().astype(np.uint8))


@torch.no_grad()
def upscale(model, picture: Image.Image, tile: int = 384, pad: int = 32) -> Image.Image:
    """Four times larger, in overlapping tiles to fit in memory."""
    source = torch.from_numpy(np.asarray(picture, np.float32) / 255).permute(2, 0, 1)[None]
    h, w = source.shape[2:]
    out = np.zeros((h * 4, w * 4, 3), np.uint8)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            top, left = max(0, y - pad), max(0, x - pad)
            piece = source[:, :, top : y + tile + pad, left : x + tile + pad].to(DEVICE)
            big = model(piece)[0].clamp(0, 1).permute(1, 2, 0).cpu().numpy()
            big = big[(y - top) * 4 :, (x - left) * 4 :][: tile * 4, : tile * 4]
            big = big[: (h - y) * 4, : (w - x) * 4]
            out[y * 4 : y * 4 + big.shape[0], x * 4 : x * 4 + big.shape[1]] = (big * 255).round()
    return Image.fromarray(out)


@torch.no_grad()
def cut_out(model, picture: Image.Image) -> Image.Image:
    small = np.asarray(picture.resize((1024, 1024), Image.Resampling.BILINEAR), np.float32) / 255
    small = (small - np.float32([0.485, 0.456, 0.406])) / np.float32([0.229, 0.224, 0.225])
    found = model(torch.from_numpy(small).permute(2, 0, 1)[None].to(DEVICE))[-1].sigmoid().float().cpu()[0, 0].numpy()
    alpha = cv2.resize(found, picture.size, interpolation=cv2.INTER_CUBIC).clip(0, 1)

    rgb = np.asarray(picture, np.float32).copy()
    warm, blue = rgb[..., :2].max(axis=2), rgb[..., 2]
    # Sky seen through the leaves goes, and so does its blue on their edges.
    alpha = np.where((blue - warm > 20) & (blue > 130), 0, alpha)
    # The lower edge melts into the ridge.
    alpha = alpha * smooth((0.975 - np.linspace(0, 1, picture.height)[:, None]) / 0.125)
    alpha = np.where(alpha > 0.92, alpha, cv2.GaussianBlur(alpha, (0, 0), 1.1))
    rgb[..., 2] = np.where((alpha < 0.96) & (blue - warm > 5), np.minimum(blue, warm * 0.94), blue)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8), "RGBA")


def main() -> None:
    OUT.mkdir(exist_ok=True)
    print("running on", DEVICE)
    master = Image.open("master.jpg").convert("RGB")
    assert master.size == SIZE, "LAYOUT is in pixels of another size"

    # 1. Erase before the upscale, which then gives the filled-in parts the same lines and brush as the rest.
    url = "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt"
    # Traced for CUDA and the CPU, where it takes seconds.
    lama = torch.jit.load(download(url), map_location="cuda" if DEVICE == "cuda" else "cpu").eval()
    ground = erase(lama, master, LAYOUT["erase"])
    ground.save(OUT / "ground-small.png")

    # 2. The same brushwork-preserving upscale for ground and tree, avoiding cartoon black lines.
    url = "https://huggingface.co/Phips/4xNomos2_hq_dat2/resolve/main/4xNomos2_hq_dat2.safetensors"
    model = ModelLoader(device="cpu").load_from_file(download(url)).eval().to(DEVICE)
    ground = upscale(model, ground).resize((3840, 2160), Image.Resampling.LANCZOS)
    ground.save(OUT / "world-ground.png")
    tree = upscale(model, master.crop(LAYOUT["subject"]))

    # 3. Cut out the tree. Pinned, because loading it runs code from its author.
    model = AutoModelForImageSegmentation.from_pretrained(
        "ZhengPeng7/BiRefNet", revision="ee8863f3d5a45cee9a24359528309b5b8b8ced06", trust_remote_code=True
    )
    tree = cut_out(model.float().eval().to(DEVICE), tree)
    tree.save(OUT / "world-tree.png")

    x0, y0, x1, y1 = LAYOUT["subject"]
    scene = ground.convert("RGBA")
    scale = scene.width / SIZE[0]
    scene.alpha_composite(
        tree.resize((round((x1 - x0) * scale), round((y1 - y0) * scale)), Image.Resampling.LANCZOS),
        (round(x0 * scale), round(y0 * scale)),
    )
    scene.convert("RGB").save(OUT / "preview.jpg", quality=92)
    place = (x0 / SIZE[0], y0 / SIZE[1], (x1 - x0) / SIZE[0], (y1 - y0) / SIZE[1])
    print("left, top, width, height:", json.dumps([f"{v:.4%}" for v in place]))


main()
