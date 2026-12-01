# Notes for Claude

## Versioning
The site version lives in the footer: `PAGE_DATA.footer` in `index.html` (e.g. `"Артем Гай · 2026 · v3.0"`).
Bump it in **every** change that gets published (the owner asked for this explicitly):
- new feature / noticeable change → minor: v3.0 → v3.1
- bug fix / small tweak / performance → patch: v3.1 → v3.1.1
- huge overhaul → major: v3.x → v4.0
Mention the new version in the reply to the user.

## CSS gotcha (happened twice)
Buttons/cards here have an invisible `1px` border. Any gradient `background`/`background-image` on such an element
must use `background-origin: border-box; background-repeat: no-repeat;` (or `... border-box no-repeat` in the
`background` shorthand) — otherwise the gradient repeats inside the border and shows a light/dark stripe at the edges.
Check every new gradient on a bordered element with a zoomed screenshot (deviceScaleFactor 4).

## Background grain / banding (lessons learned)
- Gradient banding is dithered with **blue-noise grain** (`img/grain.png`, void-and-cluster tile, 128×128 *device* px). The tile "jumps" to random offsets
  10×/s (Web Animations, `transform` only) so the eye doesn't read a static pattern. Offsets are whole device px; `image-rendering: pixelated`.
- Light/dark: grain is `mix-blend-mode: overlay` **inside the isolated `.bg-glow` group** (opaque bg + blobs). Never put a blend-mode layer at root level
  (it forces the whole page into a render surface — big scroll cost). The glow animations are `steps()` (≈6 fps) so that group repaints rarely.
- Low-alpha white/black speckle PNGs do NOT work on very dark/light backgrounds (8-bit alpha ≈ 1 level steps, white speckles vanish) —
  they are used only for Aqua (mid-tone background): `img/noise-aqua.png`.
- Measure banding on real screenshots (share of pixels with a perfectly flat 4-neighbourhood, only inside the tinted area), not on theory.
