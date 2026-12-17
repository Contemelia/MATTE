# MATTE

A browser tool that frames photos into consistent Instagram posts. It's plain HTML, CSS and JavaScript (`index.html`, `skin.css`, `matte.js`, plus `sw.js` and `manifest.webmanifest` for the installable app) with no build step and no dependencies. Your photos are processed on your device and never uploaded.

## Deploy on GitHub Pages

Go to Settings → Pages → Source: *Deploy from a branch* → `main` / `root` → Save. It goes live at `https://contemelia.github.io/MATTE/`.

To run it locally, just open `index.html` in a browser.

## How it works

- **Profiles**: `@contemel.ia` and `@miscomplete.archive` come preset with different looks. Each profile keeps its own settings in `localStorage`. Use the **+** tab to add another profile.
- **Quick styles**: Signature (place, camera settings, logo and copyright pill), Gallery, Darkroom, Instant, Ambient blur, Photo tone, Full bleed, Index card, Film strip, Museum, Slide mount, Darkroom print, Vintage print, Scrapbook and Viewfinder. Applying a style changes the look of the active profile but keeps your handle, counter and export settings.
- **Frames**: floating card, toy camera (Holga/Lomo), postage stamp, museum label, keyline mat, gallery frame (black, white, oak, walnut, ash, gold or silver moulding, with mat, bevel and glass reflection), 35mm film strip (B&W, colour negative or slide stock, sprocket holes, edge print, frame numbers), darkroom print (filed carrier with a ragged edge and notch code), instant film (Polaroid 600 / Go, Instax Mini / Square / Wide, handwritten caption), slide mount, deckle-edge print (scalloped or torn, sepia), scrapbook (tape, photo corners or a pin) and viewfinder (brackets, grid, REC and exposure readout).
- **Rotation**: turn any frame a quarter at a time (the photo stays upright unless you turn it too) and rotate it to any angle. *Keep it inside the post* scales it so the corners stay on the canvas.
- **Settings panel**: search with *Find a setting*, and pick a view: *List* (every section), *Tabs* (Look, Info, Photos, Save) or *One* (one section open at a time). *Compact* puts labels beside their controls and hides the notes, and *Fold* closes every section.
- **Format**: 3:4 (1080×1440) is the default. It's the same shape as the profile grid, so the grid trims nothing. Landscape photos get fitted inside the frame instead of cropped. Switch to *Fill & crop* to fill the frame edge to edge.
- **Carousel & panoramas**: splits wide photos into 2–4 seamless slides, with an optional full-view slide first. You can override this per photo.
- **Layout**: the place, Text 1, camera settings, Text 2, palette, copyright pill and logo each take a slot: in the border or on the photo, top or bottom, left, centre or right. Blocks that share a slot stack neatly, and a crowded edge shrinks as a whole, so nothing ever overlaps.
- **Place**: the photo's `{place}` with a pin or dot marker.
- **Camera settings**: camera, lens, focal length, aperture, shutter and ISO in nine styles: one line, stacked, chips, with icons, labelled columns, spec card, film edge print, viewfinder readout and badge.
- **Copyright pill**: `© {year} {handle}` in nine styles: solid, outline, soft tint, frosted glass, split, stamp, tag, minimal and rule above.
- **Text 1 / Text 2**: templates built from tokens. A field with no data disappears along with its separator.

  `{camera} {lens} {focal} {aperture} {shutter} {iso} {exposure} {date} {time} {year} {title} {place} {handle} {film} {n} {total} {file} {make} {model} {focal35} {fnum}`
- **Per photo**: drag to reposition, scroll or pinch to zoom, double-click to reset. You can also rotate, set the split, and add a `{title}` and `{place}`.
- **Previews**: *Grid* shows the 3:4 profile grid in posting order, newest first. *Feed* shows the post the way it looks in the feed, with swipeable slides.
- **Export**: *Save this* gives one image, or a .zip if the photo is split. *Save all* gives a .zip of every photo. Files are numbered in queue order (`prefix_01`, `prefix_02-1`, `prefix_02-2`…). On phones, *Share* sends the slides straight to the share sheet, where you can pick Instagram.

## More

- **Colour**: film looks (Portra, Gold 200, Ektar, Cinestill, Expired, Tri-X, HP5) that fill in exposure, contrast, warmth, tint, saturation, fade and black & white, plus vignette and light leaks. Hold **Original** (or the `\` key) to compare with the untouched photo.
- **Collages and multi-photo posts**: pick a layout for a photo (diptych, triptych, grid of 4, contact sheet, or the collages: feature + 2, feature + 3, mosaic of 5, grids of 6 and 9, or 2, 3, 4, 5, 6 or 9 scattered prints) and it takes that photo plus the next ones in the queue as one post. Cells can have rounded corners, a border, a size, a turn and a drop shadow, all synced or each cell styled on its own (pick a cell, or click it in the preview; *Copy to all cells* spreads one look). Drag inside a cell to move that photo.
- **Palette strip**: the photo's dominant colours as swatches in the border, optionally with hex codes. The background can also use one of those colours.
- **Logo**: puts the Contemelia mark on posts, drawn from the vector paths in `Assets/contemelia.svg`. There are 9 versions: mark, outer arc, inner arc, outline, two-tone, disc, in a ring, mark + name and stacked. The size is in pixels at 1080 wide (same visual size, width or height), so the logo is identical on every post, ratio and platform. It is rendered at full resolution with room around it, so its edges are never clipped. By default it lines up with the other blocks; *Free position* places it anywhere. Options:
  - colour: auto light/dark, Contemelia grey, dark, white, black, from the photo or custom, plus a second colour for two-tone and disc
  - placement: position, measured from the post or photo edge, inset, rotation, opacity
  - 12 blend modes
  - effects: drop shadow, glow, outline, embossed, debossed, on a plate, cut out of a plate, frosted glass
- **Lock look**: freezes a post's style and crop so later profile changes leave it alone. **Apply crop to all** copies zoom, position and split to every other photo.
- **Caption writer**: a caption template with `{hashtags}`. The finished caption sits under the preview with a Copy button and gets copied when you Share.
- **Story**: a 1080×1920 version of the post with the lower third free for the post sticker (Story tab, or Story in the photo bar).
- **Grid planner**: drag tiles to reorder posts, and add screenshots of what's already posted to see the new posts above them.
- **Platforms**: Instagram, Threads (1080×1350) and Bluesky (1200×675, files kept under 950 KB).
- **Undo / redo**: Ctrl+Z and Ctrl+Shift+Z, or the arrows above the preview.
- **Saved queue**: photos, crops and titles are kept in the browser (IndexedDB) between visits. Turn it off under Profile ⋯.
- **Install as an app**: on Android/Chrome use Profile ⋯ → Install, on iPhone use Share → Add to Home Screen. Once installed it works offline, and on Android MATTE shows up in the share sheet so you can send photos straight from the gallery.

## Notes

- Settings are saved per browser. Use **Profile ⋯ → Export all profiles** to get a .json file, then **Import** it on your other device.
- HEIC only decodes in Safari. On other browsers, export to JPEG first.
- Exports are re-encoded, which strips GPS and all other metadata.
- EXIF is read from JPEGs. For scans and other files without EXIF, use `{film}`, `{title}` and `{place}`.
