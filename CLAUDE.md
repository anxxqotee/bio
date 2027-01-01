# Notes for Claude

## Versioning
The site version lives in the footer: `PAGE_DATA.footer` in `index.html` (e.g. `"Артем Гай · 2026 · v3.0"`).
Bump it in **every** change that gets published (the owner asked for this explicitly):
- new feature / noticeable change → minor: v3.0 → v3.1
- bug fix / small tweak / performance → patch: v3.1 → v3.1.1
- huge overhaul → major: v3.x → v4.0
Mention the new version in the reply to the user.

## Publishing
Owner (December 2026): publish finished main-site changes to `main` right away, without asking. Publish only the main-site files changed (never merge the dev branch: `tape/` stays unpublished until asked; their full tracks are never committed). Then check the live site. SongRate commits on `main` have bumped the same footer number, so look at it first.

## Main page layout (v5.0 redesign, made with Leonxlnx/taste-skill)
- (v5.24, owner's wish) One centred column: `.who` header on top (logo LEFT of the name, name in ONE line (smaller while the snow field is open), text, three handles in one full-width row right above the blocks, support tile; from 960px as wide as the grid with its two buttons side by side, narrowed to 480px while the snow field is open) and the `.links-list` grid below (max 720px on desktop). No accordions: channels, photos and games are visible at once.
- Each `PAGE_DATA.buttons` item has a `slot` → class `.at-<slot>` sets its place in the grid; `slot: "support"` goes to `#supportBox`. `primary: true` marks the main button of a tile and puts it first.
- Snow, disco, site wreck and the egg rely on `.link-item-wrapper`, `.link-card`, `.username-badge`, `.avatar-wrapper`, `.avatar-inner`, `.theme-toggle`: keep these classes.
- The handwritten «дук :)» note for Telegram visitors was removed in v5.23 (owner).
- Style rules the owner's skill sets: one flat teal-tinted surface colour, one filled lead tile (YouTube), one-colour icons, no pulsing glows, no decorative arrows.

## Snow (`js/snow.js`, v5.1, seasonal until 31 January 2027)
- Piles are small canvases attached inside each block (`drawCap`/`drawPile`), so they move with it; the owner insists snow stays glued to the blocks.
- Snow can be scooped and thrown (mouse, or sideways finger swipe); it regrows in `GROW` seconds. There are no ready-made snowmen: visitors build them (owner's wish).
- Snowballs grow with the snow scooped (`ballR`). Dropped gently (impact under `SOFT`) they stay whole: `s.stacks` = balls bottom to top. 2-4 = snowman, 5 = head with the owner's easter egg face, 6th = everything collapses into a big mound. Balls keep exactly the size they were made (owner: no shrinking). `heap` is mass-based and ADDS snow, steep slopes slide down in `relax`. A harder hit or a higher drop breaks them. Pressing a stack takes its top ball off. The cursor sways a snowman (`brush`), a fast ram (`KNOCK`) bursts it: every ball falls separately and becomes a mound. On touch the ball is held 34 px above the finger.
- Snowballs treat blocks as solid: they break on the block's EDGE (`edgeDist`/`hitEdge`), never in the middle of a tile (the owner rejected that). A ball released over a tile first leaves it.
- First snow is never faded in (owner): piles start at zero and grow (`seedSnow` adds small random portions, no extra particles). No opening blizzard (it cost fps): the flake count is normal from the start. Flakes melt where they land or fade just above the drift.
- Snow field (v5.6): button under the theme toggle. `js/field.js` = panel, scenery, toolbar; physics is in `snow.js` (`field` is a second floor next to `ground`, see `floorAt`). On desktop `.who` stays visible and slides left (the tiles fade out), on phones the field is full screen. Balls released on a slope roll down and grow by the layer they pick up. The sled always crosses left to right (faster downhill, slower uphill, flies off crests). The firecracker is handed to the player and its fuse starts only when thrown or put down. Also blizzard and reset. Page, panel and toolbar slide with one shared curve. No hint texts, and each tool button shows only "?" until its first press (`field_found_v1`): the owner wants curiosity.
- Field music: `music/field.mp3` (the owner's file), loaded on first entry, loops, fades with the panel, pauses in a hidden tab; mute button remembered in `field_mute_v1`. Vibration: `buzz(p, level)` in `snow.js` over `window.siteHaptics`; a weaker one never cuts a stronger one.
- A press that starts on snow never opens the link under it. Redraw only dirty piles: `s.hot` lifts the redraw throttle for a moment.
- Bump `?v=` on `snow.js` in `index.html` when it changes. Measure fps with one page open: parallel headless pages give false drops.

## New Year (`js/newyear.js`)
From 31 December 2026 00:00 to the end of 7 January 2027 (visitor's local clock, owner's dates) every page load plays fireworks that assemble into "2027", then quiet fireworks behind the tiles and in the snow field's sky. Keep the particle counts low (owner). `?ny` previews it on any day. A tap skips it.

## Ice tiles (`js/ice.js`, v5.2, same season as the snow)
- `html.ice` + a static canvas `.ice` inside every `.link-card` and `.username-badge` (bevel, cracks, bubbles; colours per theme in `LOOK`). Drawn once, redrawn on theme change/resize only. Without the script the normal flat tiles return.
- Instagram photos are not links (owner's wish; the profile button below them is). They are frosted glass (`.frost` canvas; real per-pixel gaussian in `blur()`, never fake it by downscaling, the owner noticed the blocks): wiping with cursor/finger clears it, ice grows back from the borders of the wiped area inward (`depth()` keeps distance to the nearest ice; `o.g` thickens slowly behind the front so there is no hard line; owner rejected patches, an even fade and a sharp front); drops leave a trail exactly their own width.
- Far snowflakes are drawn on `#snow-back` behind the blocks so they show through the ice.

## Intro logo (inline in `index.html`)
After the strokes assemble, the sign flies onto `.avatar-mark` (`fly()`; the numbers tie the SVG glyph to `img/logo-trn.webp`). The flight is Web Animations on transform/opacity only (two stacked copies cross-fade the colour) so it stays smooth while the page builds; do not animate it from JS per frame. `html.logo-fly` hides the real mark until landing; `html.logo-land` shows the circle early. If the page opens scrolled, it just fades. `snow.js` holds still until `introdone`.

## CSS gotcha (happened twice)
Buttons/cards here have an invisible `1px` border. Any gradient `background`/`background-image` on such an element
must use `background-origin: border-box; background-repeat: no-repeat;` (or `... border-box no-repeat` in the
`background` shorthand) — otherwise the gradient repeats inside the border and shows a light/dark stripe at the edges.
Check every new gradient on a bordered element with a zoomed screenshot (deviceScaleFactor 4).

## Background glow: WebGL + shader dithering (v4.10)
The glow is drawn by `js/glow-gl.js` (WebGL2 canvas inside `.bg-glow`, adds `html.gl-on`, which hides the CSS blobs).
CSS blobs stay as the fallback (no WebGL2, context loss, slow device via the adaptive guard, `?nogl`). `?forcegl` disables the guard/caveat check.
Dithering lives **inside the shader** (interleaved gradient noise, TPDF, new pattern each frame) — this is what removed the banding.
Idle draws are throttled to ~30 fps; scroll/theme tween run at full rate.
Still do NOT add noise/grain overlay layers (PNG speckles, `mix-blend-mode`) or `steps()` animations on the glow — the owner rejected them (stepped/"slideshow" look, blend-mode at root is expensive).
`glow-test.html` is a hidden CSS-vs-WebGL comparison page.

## Tape recorder page (`tape/`, v4.35)
Alternative version of the site styled as a cassette recorder: `/tape/` (links) and `/tape/#player` (music player).
- Links there are hardcoded in `tape/index.html` and duplicate `PAGE_DATA`: when a link changes on the main page, change it there too.
- Songs: put the mp3 into `tape/music/` and add a line to `tape/songs.js`.
- The recorder is a Blender/Cycles render (CPU, ~25 min for both layouts), not CSS. `tape/src/render.py m|d <out> 100 64 <frames>` renders frames, `tape/src/build.py <out> tape` packs them into `tape/r/*.webp` sprites and generates `tape/layout.css` (never edit it by hand). Moving parts are sprite strips driven by `--f` from a spring in `tape.js`. The owner approved the straight-down camera; an off-axis lens shift looked "weird" to them.
- The owner's full commercial tracks must NOT be committed or published (they only get a local copy with them); the repo keeps the demo song. This rendered version is not published to `main` until the owner asks.
- The LED ticker font is a hand-made 5x7 bitmap in `tape/tape.js`; characters missing from it show as blanks.
- Music plays through a plain `<audio>` on purpose (no WebAudio routing), so it keeps playing on a locked phone.
- Bump `?v=` on css/js/songs.js when they change.
