# ouput fault_

![ouput fault_ — Passing tests is not proof.](../brand/readme-banner.svg)

Write **ouput fault_** in lowercase, with a space between the words and one trailing underscore. Use `fault` in commands.

## Artwork

Use the SVG masters for scalable artwork. The PNGs are rendered from those paths. Both logo layouts and the standalone symbol have transparent backgrounds.

| Use | SVG | PNG |
| --- | --- | --- |
| Horizontal on dark backgrounds | [Horizontal](../brand/horizontal.svg) | [2048 px](../brand/horizontal.png) |
| Stacked on dark backgrounds | [Vertical](../brand/vertical.svg) | [1024 px](../brand/vertical.png) |
| Single color on light backgrounds | [Horizontal](../brand/mono.svg) | [2048 px](../brand/mono.png) |
| Stacked single color | [Vertical](../brand/vertical-mono.svg) | [1024 px](../brand/vertical-mono.png) |
| Standalone symbol | [Isotipo](../brand/isotipo.svg) | [1024 px](../brand/isotipo.png) |
| Browser tab | [Favicon](../brand/favicon.svg) | [64 px](../brand/favicon.png) |
| GitHub README | [Banner](../brand/readme-banner.svg) | [1200 × 320](../brand/readme-banner.png) |
| Social preview | [Banner](../brand/social-banner.svg) | [1280 × 640](../brand/social-banner.png) |

## Construction

The two braces form the first letter. The opening between them follows the geometry of ouput pulse_. Inside, the third pixel of a four-pixel row sits two cells above its place. That gap marks a case the tests missed. Each cell measures 11 × 11 units before the slant. The three trailing pixels remain in the full logo and standalone symbol. The favicon omits the trail for clarity at small sizes.

The lettering uses the original ouput paths and the 12° forward slant. The `a` mirrors the bowl of the `p`, and the `f` shares the stem and crossbar dimensions of the `t`. The cursor stays 57 × 17 units. Leave at least one cursor width clear around the artwork. Scale the complete SVG uniformly. Use the symbol when the full name becomes hard to read.

## Color and type

| Color | Hex | Use |
| --- | --- | --- |
| Ultramar | `#163DFF` | Primary background and single-color artwork |
| Perla | `#D6DEFF` | Braces, pixels and cursor on Ultramar |
| Blanco | `#FBFCFF` | Lettering on Ultramar and report background |
| Tinta | `#0C1539` | Report text on Blanco |

Use Manrope for supporting text. The banners include the outlines of “Passing tests is not proof.” at weight 650. Keep the logo itself as vector artwork.

The HTML report embeds [the horizontal SVG](../brand/horizontal.svg) in [the reporter](../src/reporters.ts) so it works offline. Keep the two copies in sync when updating the artwork. The report uses locally available Manrope or the system typeface and prints the logo in Ultramar.

## Terminal captures

The images in [brand/captures](../brand/captures) come from real runs. `npm run build && node scripts/capture.mjs demo regression` runs the commands in temporary repositories, records their output and draws it with the palette above. Timings and run IDs change on each run. Generate a new capture when the output changes. Do not edit the text of an image by hand.
