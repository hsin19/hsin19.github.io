---
name: layered-art
description: Change the painted World Tree stage in apps/web/src/assets - remove, add or clean up something in the picture, redo or restyle a plate, or fix leftovers, halos and water that flows in the wrong place. Use whenever a picture on the stage has to change.
---

# Changing the World Tree art

The stage is a painting taken apart into layers, with code moving on top of it. The loop: change the picture in a scratch folder outside the repo, compare it with the old one, put it in `apps/web/src/assets/`, look at it on the site, and let the owner judge it.

What has to hold is the list of plates, the order of the steps and the traps below. The models named here are what worked in December 2026: if you have a better one for a step, use it. `scripts/separate.py` is an example to copy and adapt, not a tool to maintain. Only finished plates go into the repo; scripts, masks and previews made for one job stay out.

## Small change or new painting

- **Something to remove, clean up or fix**: change that part and keep the rest of the plate as it is. Work from a copy of the current plate shrunk to 1344x756; nothing else is needed.
- **The same scene through a better upscaler, or the tree cut out anew**: ask the owner whether they still have the original 1344x756 painting. The current plates work too, but the old upscaler's lines are already in them.
- **A new landmark, another layout or another style**: paint one complete new scene with everything in it, then take it apart. Layers generated one by one never agree on light, colour and line weight. `references/style-prompts.md` has the prompts. Show the owner the painting before separating it.

## Order of the steps

1. **Erase at the small size** (1344x756), everything in one go: whatever moves, stands in front, or is drawn by code.
2. **Upscale 4x** with a model made for drawings. Use the same one, once, for the ground and for what is cut out of it.
3. **Cut out** what stands in front, from the untouched painting.
4. **Blend** anything soft, such as light that fades, after the upscale.
5. **For a small change, paste only that area** onto the current plate, with a soft edge. A fresh run fills the space behind the tree differently each time, and then rivers no longer match the water map.
6. **Save each plate once.** Every save costs detail, so keep the lossless PNG outside the repo, make all changes in it, then save the plate from that. The pictures are AVIF at quality 65 (Pillow, 4:2:0), about 40% smaller than WebP at 90 with no difference to see at full size. The mask and the water map stay lossless WebP: code reads them as numbers.
7. **Redo what hangs on it** (see the table), then compare old and new at full size. Have a script list the areas that changed by more than about 20 of 255 (less is noise from saving): there should be none you didn't mean to change.

The example does steps 1 to 3, with Big-LaMa to erase, `4xNomos2_hq_dat2` to upscale (preserving painterly brushwork without adding black outlines), and BiRefNet to cut out.

## Where to run it

The owner uses Google Colab through its CLI, already signed in. A T4 needs about two minutes:

```sh
colab new --gpu T4 -s art
colab install -s art spandrel transformers timm kornia safetensors einops opencv-python-headless
colab upload -s art master.jpg /content/master.jpg
colab exec -s art --timeout 600 -f separate.py
colab download -s art /content/out/world-ground.png world-ground.png
colab stop -s art && colab sessions
```

Always stop the machine, also when a step fails: it uses up the owner's compute units until then. On an Apple Silicon Mac `uv run separate.py` does the same in about a minute.

## Plates

| File in `apps/web/src/assets/` | Size                | What it is, and what to redo with it                                                                                                                                                     |
| ------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `world-ground.avif`            | 5760x3240           | The continent without its tree, boat and clouds, and with the spire unlit: `SpireBeam.tsx` draws all of its light. Everything below hangs on it.                                         |
| `world-ground-blur.avif`       | 2560x1440           | The ground with its clouds laid over it, made smaller and blurred by 1.4px. Always redo it. The career list shows it 3.65x larger, so more blur turns into haze.                         |
| `world-clouds.avif`            | 3420x750            | The clouds over the continent, for rows 260 to 1010 of the ground. They drift by, so the left and right ends have to meet. What the spire used to hide is filled in.                     |
| `world-sky-mask.webp`          | 3840x750            | Where those clouds may show: above the horizon and not in front of the spire. Redo it when either changes.                                                                               |
| `world-water-map.webp`         | 1920x1080, lossless | Where `WorldWater.tsx` finds water (red) and which way it runs (green and blue, `(v * 127 + 128) / 255`). Change it where water, or something standing in water, changed; keep the rest. |
| `world-tree.avif`              | 4182x2496           | The tree, placed by percentages in `WorldTreeStage.tsx`. It has to come from the same painting as the ground.                                                                            |
| `root-mist-fg.webp`            | 1280x460            | Mist over the seam between tree and ground.                                                                                                                                              |
| `harbor-boat.webp`             | small               | The inbound boat returning to the pier berth; its route is in `WorldEffectsLayer.tsx`.                                                                                                   |
| `harbor-boat-outbound.webp`    | small               | The outbound boat sailing down-left out of the bay with matching upper-left sunlight; used instead of mirroring `harbor-boat.webp`.                                                      |
| `canopy-cutout.avif`           | 3912x1416           | The treetop on the cover, cut directly from the same high-res painting as `world-tree.avif` so brushwork and light agree.                                                                |
| `clouds-bank.avif`             | 2560 wide           | The clouds between the cover and the career list.                                                                                                                                        |
| `sky-backdrop.avif`            | 3480x2160           | The sky on the cover. It drifts by, so its left and right ends have to meet. Lush clouds on both flanks and upper wisps; no sunbeams (`SunRays.tsx` draws them) and no moon.             |

`apps/web/public/link-preview.jpg` (1200x630) is what a shared link shows: the cover with only the role and the name on it. Take it again with `scripts/link-preview.ts` when the pictures of the cover, the name or the role change, and look at the square in its middle too, which is all that Slack shows.

When a landmark moves, so do its numbers in `world-landmarks.ts`, `WorldWater.tsx`, `SpireBeam.tsx` and `WorldEffectsLayer.tsx`. They are in fractions or pixels of the ground.

## Traps

- **An object is more than its outline.** Take its shadow, its reflection, its wake and the foam around it too. A shadow without its boat is worse than the boat.
- **Erasing on the 4K plate leaves flat patches** without brush strokes. Erase small, then upscale.
- **The model that fills a hole copies what lies next to it.** Light, foam or a bright edge at the border gets smeared inwards. The hole has to cover the object's whole rim, or its colour gets smeared through, but must not touch what stays: 4px of margin in open water, 1px next to a pier.
- **Light in front of plain sky needs no model.** A fill model left debris where the spire's light was. Taking the sky's colour from both sides at every height and drawing that in between was clean.
- **Erasers that take a text prompt invent a new object** where the old one was. Use one that only continues the surroundings.
- **Models made for anime draw a black line around everything** and flatten the paint in between. Use a brushwork-preserving upscaler such as `4xNomos2_hq_dat2` and compare a crop with the painting before enlarging the rest.
- **Never pass an older cartoon-outlined ground plate as a layout reference** when repainting the world: the generator will copy its outlines and miniature proportions. Pass only the cover canopy and sky plates for palette and brushwork, and specify landmark regions in text.
- **The upscale turns soft edges into hard ones.** That is why step 4 comes after it. It can also draw a line around a filled hole; soften that when pasting.
- **Sky shows blue between leaves and along edges** after cutting out. Remove it by colour, and check the cut-out on both a light and a dark background.
- **The water map decides what flows.** A rock, a pier or a treetop marked as water gets dragged along. Look at the map laid over the ground.
- **A picture that repeats needs two things**: a cut between its ends along the path where they differ least, and plain sky of one colour at each height from end to end. Look at the ends next to each other.
- **A cloud is see-through at its edge and solid inside**, but its grey shadows have the colour of the sky. Trace the solid part by hand; telling it by colour leaves holes that show once the cloud moves.
- **Old model files stop loading.** torch 2.16 can no longer open Big-LaMa's.

## Before showing it

`pnpm run check` passes with a wrong picture, so look for yourself: every page at desktop and phone size, and the changed spot at the closest zoom (2.25x). Then show the owner before and after next to each other.

- `pnpm dev` uses port 6476 and stops if that is taken, usually by the owner's own. In `apps/web`, `pnpm exec vp dev --port <other> --bypass-lock` starts a second one.
- For a screenshot of one place, open its address afresh, such as `/#realm-show-me-way`. Jumping there by script leaves the camera behind.
