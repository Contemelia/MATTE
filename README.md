# MATTE

A browser tool that frames photos into consistent Instagram posts. It's plain HTML, CSS and JavaScript (`index.html`, `skin.css`, `matte.js`) with no build step and no dependencies. Your photos are processed on your device and never uploaded.

## Deploy on GitHub Pages

Go to Settings → Pages → Source: *Deploy from a branch* → `main` / `root` → Save. It goes live at `https://contemelia.github.io/MATTE/`.

To run it locally, just open `index.html` in a browser.

## How it works

- **Profiles**: `@contemel.ia` and `@miscomplete.archive` come preset with different looks. Each profile keeps its own settings in `localStorage`. Use the **+** tab to add another profile.
- **Quick styles**: Gallery, Darkroom, Instant, Ambient blur, Photo tone, Full bleed, Index card, Film strip, Museum, Slide mount, Darkroom print, Vintage print, Scrapbook and Viewfinder. Applying a style changes the look of the active profile but keeps your handle, counter and export settings.
- **Frames**: floating card, keyline mat, gallery frame (black, white, oak, walnut, ash, gold or silver moulding, with mat, bevel and glass reflection), 35mm film strip (B&W, colour negative or slide stock, sprocket holes, edge print, frame numbers), darkroom print (filed carrier with a ragged edge and notch code), instant film (Polaroid 600 / Go, Instax Mini / Square / Wide, handwritten caption), slide mount, deckle-edge print (scalloped or torn, sepia), scrapbook (tape, photo corners or a pin) and viewfinder (brackets, grid, REC and exposure readout). Most frames can also be tilted.
- **Format**: 3:4 (1080×1440) is the default. It's the same shape as the profile grid, so the grid trims nothing. Landscape photos get fitted inside the frame instead of cropped. Switch to *Fill & crop* to fill the frame edge to edge.
- **Carousel & panoramas**: splits wide photos into 2–4 seamless slides, with an optional full-view slide first. You can override this per photo.
- **Text 1 / Text 2**: templates built from tokens. A field with no data disappears along with its separator.

  `{camera} {lens} {focal} {aperture} {shutter} {iso} {exposure} {date} {time} {year} {title} {place} {handle} {film} {n} {total} {file} {make} {model} {focal35} {fnum}`
- **Per photo**: drag to reposition, scroll or pinch to zoom, double-click to reset. You can also rotate, set the split, and add a `{title}` and `{place}`.
- **Previews**: *Grid* shows the 3:4 profile grid in posting order, newest first. *Feed* shows the post the way it looks in the feed, with swipeable slides.
- **Export**: *Save this* gives one image, or a .zip if the photo is split. *Save all* gives a .zip of every photo. Files are numbered in queue order (`prefix_01`, `prefix_02-1`, `prefix_02-2`…). On phones, *Share* sends the slides straight to the share sheet, where you can pick Instagram.

## Notes

- Settings are saved per browser. Use **Profile ⋯ → Export all profiles** to get a .json file, then **Import** it on your other device.
- HEIC only decodes in Safari. On other browsers, export to JPEG first.
- Exports are re-encoded, which strips GPS and all other metadata.
- EXIF is read from JPEGs. For scans and other files without EXIF, use `{film}`, `{title}` and `{place}`.
