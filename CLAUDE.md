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

## Background glow: no grain (decided with the owner)
We tried dithering the glow gradients with noise (static alpha PNG, then animated blue noise with `mix-blend-mode: overlay`).
The owner disliked the result (stepped/"slideshow" look) and chose to **remove the grain entirely** and keep the plain, smooth glow.
Do not re-add a noise/grain layer or `steps()` animations on the glow unless asked. Notes if ever revisited:
- A blend-mode layer at root level forces the whole page into a render surface (expensive on scroll).
- Low-alpha white/black speckle PNGs don't dither very dark/light backgrounds (8-bit alpha).
