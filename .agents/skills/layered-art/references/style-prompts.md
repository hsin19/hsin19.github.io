# Style Prompt Templates

Keep a consistent **Studio Ghibli x Makoto Shinkai x Etrian Odyssey** painted anime-fantasy look across every plate by locking the shared style DNA, lighting angle, palette, and negative constraints, while swapping only scene subjects and spatial coordinates.

## Shared Style DNA

Include these cues in every prompt so separate plates look painted by the same studio:

- **Aesthetic**: `hand-painted anime-fantasy landscape illustration in the style of Studio Ghibli, Makoto Shinkai, and Etrian Odyssey`
- **Lighting & palette**: `warm golden sunlight from upper-left, luminous clear azure sky, lush emerald-and-gold foliage with deep teal-emerald shadows, harmonious atmospheric blue perspective toward a gently curved horizon`
- **Exclusions**: `NO text, NO UI, NO labels, NO characters, NO borders, NO watermarks`

## Template 1: Panoramic Multi-Landmark Master (`16:9`)

Use explicit percentage regions so landmarks never crowd UI cards and future animated areas have clean boundaries.

```text
Create a breathtaking 16:9 widescreen hand-painted anime-fantasy landscape illustration in the style of Studio Ghibli, Makoto Shinkai, and Etrian Odyssey, showing a vast curved sunlit fantasy continent with a MONUMENTAL centerpiece rising from its center under a clear luminous azure sky with two faint translucent moons and distant soft cumulus clouds along the far horizon.

CRITICAL COMPOSITION & PROPORTIONS (strictly follow these spatial positions):
1. CENTER — MAIN SUBJECT (x=30% to 70%, y=3% to 63%):
   - [Describe the centerpiece, e.g., a tall stately World Tree with a thick braided trunk spanning y=30% to y=55% so close-up crops stay on the trunk without exposing roots; lush emerald-and-gold crown; mossy roots softly veiled by natural drifting mist where they meet the ridge.]
2. LOWER-LEFT (x=10% to 26%, y=68% to 92%) — LANDMARK A:
   - [Describe the lower-left landmark. If an object will animate later, leave uniform water/sky around it, e.g., one distinct wooden sailboat moored in a clear turquoise bay with open water ahead.]
3. MID-LEFT (x=28% to 44%, y=58% to 78%) — LANDMARK B:
   - [Describe the mid-left landmark, leaving open sunlit air above it for flying wildlife or ambient particles.]
4. MID-RIGHT (x=72% to 84%, y=36% to 68%) — LANDMARK C:
   - [Describe the mid-right landmark. If a beam or plume rises from it, keep clean blue sky directly above the tip.]
5. CENTER-BOTTOM (x=44% to 60%, y=66% to 98%) — LANDMARK D:
   - [Describe the lower-center focal zone, e.g., twin waterfalls cascading into a glowing cyan crystal cavern.]

STYLE & RENDERING:
- Lush, clean, painterly anime background art (Makoto Shinkai / Ghibli / Etrian Odyssey X world map), crisp continuous river paths and waterfalls, rich warm sunlight from upper-left, harmonious atmospheric blue perspective toward the curved ocean horizon.
- NO text, NO UI, NO labels, NO characters, NO borders, NO watermarks.
```

## Template 2: Isolated Foreground Element (Flat Chroma Sky)

Use for elements that parallax or sweep independently (such as the Act 1 domed canopy crown). A flat, featureless sky-blue background prevents milky halos along fine leaves.

```text
Create a breathtaking 16:9 widescreen hand-painted anime-fantasy illustration in the exact style of Studio Ghibli and Makoto Shinkai showing ONLY [foreground subject, e.g., the lush emerald-and-gold summit foliage crown of a colossal World Tree] rising across the bottom half of the frame against a completely clean, uniform, flat bright sky-blue background (#4AA3DF) with NO clouds, NO sun, NO moon, and NO ground visible.

CRITICAL SILHOUETTE & SHAPE:
- Fills the bottom edge from far left (x=0%) to far right (x=100%), reaching all the way to y=100% with dense overlapping clusters.
- [Profile shape, e.g., central crown peaks gracefully higher around y=42% to 46% while left and right flanks taper lower to y=58% to 65%.]
- Keep the top 40% of the canvas 100% empty solid uniform sky blue with zero floating detached leaves, zero clouds, zero text, zero watermarks.
- Warm golden sunlight hits the upper-left clusters; rich deep emerald-teal shadows add painterly depth below.
```

## Template 3: Clean Sky Backdrop (`16:9`)

```text
Create a breathtaking 16:9 widescreen hand-painted Makoto Shinkai / Studio Ghibli anime sky backdrop with a clear luminous azure gradient, warm diagonal sunbeams entering from upper-left, one soft translucent pale daytime moon in the upper-right sky, and soft sunlit cumulus clouds resting low along the bottom horizon. Keep the upper and center sky open and calm for typography. NO ground, NO trees, NO buildings, NO characters, NO text, NO watermarks.
```

## Animation-Ready Composition Checklist

- **Flow-map water shader**: Keep riverbanks and waterfalls continuous and well-defined rather than broken up by stray foreground foliage or mist.
- **Extractable sprites (boats, airships)**: Surround the moving object with clean uniform water or sky so local inpainting never smears adjacent piers, bridges, or rocks.
- **Interactive shader beams**: End the spire prongs cleanly against open blue sky so the shader draws the beam independently without warping clouds or moons behind it.
- **Foreground wildlife (birds, motes)**: Leave clear mid-tone or sunlit sky behind flight paths so small outlined silhouettes remain legible at both `1x` horizon and `2.25x` landmark zoom.
