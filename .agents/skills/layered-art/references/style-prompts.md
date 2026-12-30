# Style Prompt Templates

Keep a consistent **painterly fantasy concept-art** look across every plate by locking the shared brushwork, lighting angle, architectural scale, palette, and negative constraints, while swapping only scene subjects and spatial coordinates.

Describe the technique, materials, and lighting—never name a studio, artist, or game franchise, because these prompts live in a public repository.

## Shared Style DNA

Include these cues in every prompt so separate plates look painted by the same hand:

- **Brushwork & rendering**: `high-end painterly fantasy environment concept painting with sculptural digital oil and gouache brushwork, visible layered brush texture, crisp sunlit architectural planes and deep cool shadow planes; ZERO black ink outlines, ZERO cartoon line art, ZERO anime cel-shading, ZERO flat vector fills`
- **Architectural scale**: `monumental, awe-inspiring scale with gleaming white ivory-marble walls, stepped terraces, colonnades, burnished-gold domes, and sweeping multi-arch stone aqueducts proportioned realistically against vast cliffs, dense layered forests, and misty valleys—never like miniature toys`
- **Lighting & palette**: `warm golden sunlight from upper-left, luminous clear azure sky, lush emerald-and-gold foliage with deep teal-emerald shadows, subtle cloud shadows over valleys, rich atmospheric blue perspective receding toward a gently curved ocean horizon`
- **Exclusions**: `NO text, NO UI, NO labels, NO characters, NO borders, NO watermarks`

## Template 1: Panoramic Multi-Landmark Master (`16:9`)

Use explicit percentage regions so landmarks never crowd UI cards and future animated areas have clean boundaries. Pass the approved cover canopy and sky plates as color and brushwork references only—never pass an older cartoon-outlined ground plate as a layout reference, or the generator will copy its outlines and miniature proportions.

```text
Create a breathtaking 16:9 widescreen painterly fantasy environment concept painting showing a vast sunlit continent with a MONUMENTAL ancient centerpiece rising from its center under a clear luminous azure sky with soft volumetric sunlit cumulus clouds along the far left and right ocean horizon.

STYLE & RENDERING (CRITICAL):
- Pure sculptural digital oil and gouache concept-art brushwork with soft lost edges in the distance and crisp sunlit planes in the mid-ground.
- ZERO black ink outlines, ZERO cartoon line art, ZERO anime cel-shading, ZERO flat fills.
- Monumental scale: gleaming pale white-marble architecture with burnished-gold domes, terraced stone walls, and soaring multi-arch aqueducts proportioned realistically against towering cliffs, dense emerald forests, and drifting mountain mist.
- Warm golden sunlight from the upper-left, cool teal-blue atmospheric shadows on the right faces, luminous clear azure sky receding toward a gently curved distant ocean horizon.

CRITICAL COMPOSITION & PROPORTIONS (strictly follow these spatial positions):
1. CENTER — MAIN SUBJECT (x=32% to 68%, y=4% to 62%):
   - [Describe the centerpiece, e.g., a colossal ancient World Tree with a massive braided trunk spanning y=30% to y=55% so close-up crops stay on the trunk without exposing roots; lush emerald-and-gold crown; mossy roots gripping dramatic rocky cliffs veiled by drifting white mountain mist.]
2. LOWER-LEFT (x=6% to 26%, y=68% to 95%) — LANDMARK A:
   - [Describe the lower-left landmark. If an object will animate later, leave uniform water or sky around it, e.g., one distinct small wooden sailboat moored in clear open turquoise bay water with open water ahead.]
3. MID-LEFT (x=24% to 44%, y=52% to 74%) — LANDMARK B:
   - [Describe the mid-left landmark, e.g., a grand white-marble and burnished-gold domed citadel with stepped walls and a sweeping multi-arch stone aqueduct across a green river valley, leaving open sunlit air above it for flying wildlife.]
4. MID-RIGHT (x=72% to 86%, y=30% to 66%) — LANDMARK C:
   - [Describe the mid-right landmark, e.g., a soaring white-marble and silver twin-pronged beacon spire atop a jagged alpine massif. Paint the spire completely UNLIT with clean open azure sky directly behind and above its tips, because the shader draws all of its light.]
5. CENTER-BOTTOM (x=43% to 61%, y=66% to 98%) — LANDMARK D:
   - [Describe the lower-center focal zone, e.g., a steep rocky chasm with twin sweeping waterfalls plunging into billowing mist, framing a shadowed cavern softly glowing with luminous cyan crystal spires.]

EXCLUSIONS:
- NO sunbeams, NO lens flares, NO moons, NO text, NO UI, NO labels, NO characters, NO borders, NO watermarks.
```

## Template 2: Isolated Foreground Element (Flat Chroma Sky)

Use for elements that parallax or sweep independently (such as the cover domed canopy crown). A flat, featureless sky-blue background prevents milky halos along fine leaves.

```text
Create a breathtaking 16:9 widescreen painterly fantasy illustration with rich layered gouache and digital oil brushwork and ZERO ink outlines, showing ONLY [foreground subject, e.g., the lush emerald-and-gold summit foliage crown of a colossal World Tree] rising across the bottom half of the frame against a completely clean, uniform, flat bright sky-blue background (#4AA3DF) with NO clouds, NO sun, NO moon, and NO ground visible.

CRITICAL SILHOUETTE & SHAPE:
- Fills the bottom edge from far left (x=0%) to far right (x=100%), reaching all the way to y=100% with dense overlapping clusters.
- [Profile shape, e.g., central crown peaks gracefully higher around y=42% to 46% while left and right flanks taper lower to y=58% to 65%.]
- Keep the top 40% of the canvas 100% empty solid uniform sky blue with zero floating detached leaves, zero clouds, zero text, zero watermarks.
- Warm golden sunlight hits the upper-left clusters; rich deep emerald-teal shadows add painterly depth below.
```

## Template 3: Clean Sky Backdrop (`16:9`)

```text
Create a breathtaking 16:9 widescreen painterly daytime sky backdrop with soft, luminous digital gouache and oil brushwork, a clear deep-to-pale azure sky gradient, warm sunlight from the upper-left with NO visible sunbeams and NO moon, rich multi-layered cream-gold backlit cumulus cloud banks towering along both flanks of the horizon, and delicate sunlit fair-weather cumulus puffs and cirrus streaks drifting across the upper-left and upper-right sky. Keep the upper-center sky open and calm for typography, and keep left and right edge heights and colors similar for seamless horizontal tiling. NO ground, NO trees, NO buildings, NO characters, NO text, NO watermarks.
```

## Animation-Ready Composition Checklist

- **Flow-map water shader**: Keep riverbanks and waterfalls continuous and well-defined rather than broken up by stray foreground foliage or mist.
- **Extractable sprites (boats, airships)**: Surround the moving object with clean uniform water or sky so local inpainting never smears adjacent piers, bridges, or rocks.
- **Interactive shader beams**: Paint the spire unlit, its prongs ending cleanly against open blue sky, because the shader draws all of the light.
- **Foreground wildlife (birds, motes)**: Leave clear mid-tone or sunlit sky behind flight paths so small outlined silhouettes remain legible at both `1x` horizon and `2.25x` landmark zoom.
