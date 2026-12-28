---
name: layered-art
description: "Create and update 4K hand-painted Ghibli/Shinkai/Etrian Odyssey layered stage assets (master concept art, structural object erasure, unified 4x upscaling, fine-edge matting, flow maps, and sprite cutouts). Use when regenerating, extending, or replacing illustrations in apps/web/src/assets/ or building matching multi-layer scenes."
---

# Layered Art Pipeline

Produces cohesive 4K multi-layer hand-painted web stage plates that stay pixel-locked across desktop, ultrawide, and mobile viewports without sticker-like cutouts or style drift.

## Core Rule: Paint One Master First, Then Separate

Whenever a foreground subject must sit naturally inside a background landscape (for example, the central World Tree over the continent, or a moving sailboat over the harbor bay), **do not generate the foreground and background separately**. Separate generations almost always diverge in lighting angle, color grading, and line weight.

Instead:

1. Generate one complete `16:9` master scene and confirm the composition visually before processing.
2. Structurally erase the subject from the master to produce a clean background plate.
3. Upscale both the erased background and the subject crop with the **same 4x anime super-resolution pass** so brush weight and sharpness match.
4. Mat the subject with fine-edge alpha extraction, remove sky/water color spill, feather the contact boundary, and add a soft foreground mist overlay where the subject meets terrain.

Only generate a plate standalone when it has no terrain seam (for example, the Act 1 summit canopy crown), and generate it over a **flat, uniform sky-blue background** so edge matting stays razor-clean.

## Workflow

### 1. Plan Composition and Animation Hooks

Before generating art, lock down:

- **Layer contract**: check which files in `apps/web/src/assets/` are changing (see `Stage Asset Contract` below).
- **Spatial layout**: place landmarks opposite their UI cards and leave clean margins around anything that will animate later (open water ahead of boats, clean sky above light beams, unobstructed riverbanks for flow shaders, open air above landmarks for birds/particles).
- **Close-up proportions**: if an act zooms tightly onto part of a subject (such as Act 2 locking onto the World Tree mid-trunk), make sure that portion is tall enough to fill the zoomed frame without exposing roots or edges.

### 2. Generate Concept Masters and Review

Use any available image-generation model (built-in generator, external studio, or hand-painted art) with the fixed style templates in `references/style-prompts.md`.

Inspect the concept image before running GPU separation:

- Verify landmark placement, silhouette balance, and clean boundaries around animated elements.
- Confirm the concept with the requester before spending GPU time.

### 3. Run the 4K Separation Pipeline

The reference pipeline in `references/separation-pipeline.md` uses three open-source PyTorch models:

- **Structural erasure**: `Big-LaMa` (`big-lama.pt`) — pure structural inpainting that extends surrounding terrain without hallucinating a replacement tree or boat (avoid text-conditioned SDXL inpainting for erasure).
- **Unified 4x upscaling**: `RealESRGAN_x4plus_anime_6B` — run once at the same scale factor on both the erased ground and the subject crop; never double-upscale the subject alone.
- **Fine-edge matting**: `ZhengPeng7/BiRefNet` — extracts leafy/fine silhouettes, followed by sky/water chroma despill and subtle edge/bottom feathering.

Run the script wherever a GPU (or CPU) is convenient:

- **Local GPU / Apple Silicon**: run directly with `uv` on CUDA or MPS.
- **Google Colab**: run via `google-colab-cli` (T4 GPU takes ~1–2 minutes) or paste into a Colab notebook; always shut down cloud runtimes immediately after downloading outputs.
- **Any cloud GPU or GUI tool**: Kaggle, Modal, RunPod, ComfyUI, or manual Photoshop/Affinity/Krita painting are equally valid as long as the exported assets match the layer contract below.

### 4. Inspect Previews Before Integrating

Always inspect every separated preview (`preview-ground.jpg`, `preview-subject.png`, `preview-composite.jpg`, `preview-canopy.png`) visually before replacing production assets:

- Check for sky/water halo fringes, trapped gaps between leaves or rigging, residual ghosting on the erased ground, and hard bottom seams.
- If the ground art moves rivers, waterfalls, or the harbor, redraw `world-water-map.webp` to match (`R` = water mask, `G/B` = flow vector encoded as `(v * 127 + 128) / 255`), and remove any painted spire beam above the prong tips so `SpireBeam.tsx` bends over clean sky.
- Calibrate `world-ground-blur.webp` for the Act 2 camera zoom: divide the desired on-screen bokeh radius by the zoom scale (for example, `1.4px` blur on `2560x1440` becomes a clean telephoto depth-of-field at `3.65x` zoom; heavy pre-blur turns into flat gray haze).

### 5. Wire Coordinates and Verify

- Update the subject and mist placement percentages in `apps/web/src/stage/WorldTreeStage.tsx` from the pipeline's `layer-meta.json` (kept inside `.world-camera`, which locks a `16:9` frame via `container-type: size`).
- Update landmark focus points in `apps/web/src/stage/world-landmarks.ts` and shader/sprite regions in `apps/web/src/stage/WorldWater.tsx`, `SpireBeam.tsx`, and `WorldEffectsLayer.tsx` if any landmark moved.
- Run `pnpm run check` (including Playwright E2E) and visually inspect desktop and mobile viewports.

## Stage Asset Contract (`apps/web/src/assets/`)

| File                     | Resolution / Format | Role                                                           |
| ------------------------ | ------------------- | -------------------------------------------------------------- |
| `sky-backdrop.webp`      | `3840x2160` RGB     | Act 1 sunlit sky backdrop                                      |
| `canopy-cutout.webp`     | `2880px` wide RGBA  | Act 1 domed summit canopy foreground                           |
| `clouds-bank.webp`       | `2560px` wide RGBA  | Act 1 -> Act 2 two-layer dive clouds                           |
| `world-ground.webp`      | `3840x2160` RGB     | Treeless continent (no static boat, spire beam ends at prongs) |
| `world-ground-blur.webp` | `2560x1440` RGB     | Zoom-calibrated out-of-focus horizon for Act 2 rack focus      |
| `world-water-map.webp`   | `1920x1080` RGB     | Half-res flow map for `WorldWater.tsx` (`R`: mask, `GB`: flow) |
| `world-tree.webp`        | Native 4x RGBA      | Standalone World Tree locked 1:1 to `world-ground.webp`        |
| `root-mist-fg.webp`      | `1280x460` RGBA     | Soft foreground ridge mist embedding the lower roots           |
| `harbor-boat.webp`       | Cropped RGBA        | Hand-painted sailboat sprite animated along harbor routes      |
