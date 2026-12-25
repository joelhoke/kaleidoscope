# Kaleidoscope

Turn a wheel of colored glass, change the mirror angles, and watch a single piece repeat across the frame. Kaleidoscope is a browser-based playground for designing animated patterns and exporting seamless 12-second loops.

![Amber Bloom in the Kaleidoscope editor, with a cyan wave crossing a field of amber reflections and the glass chamber visible on the right](docs/editor.jpg)

## Run it locally

Use Node.js 22.18 or newer and a desktop browser with WebGL 2.

```sh
git clone https://github.com/joelhoke/kaleidoscope.git
cd kaleidoscope
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to produce a static site in `dist/`. Studies autosave in the current browser profile. Rendering and export run on your device.

## Make a study

Start with **Amber Bloom** for an outward color wave, **Event Horizon** for a contracting ring, or **Twin Pulse** for two neighboring patterns moving out of phase. Choose **+ → Start empty** to build a chamber from scratch.

1. **Turn the wheel.** Drag the artwork to rotate the glass. Two mirrors repeat a wedge around the center. Three mirrors repeat a triangle across the plane. The outlined region in **Object chamber** shows the source of the reflections.
2. **Arrange the glass.** Open **Edit** to move, add, or recolor individual beads, petals, prisms, shards, and rods. Scroll to zoom into the chamber and Shift-drag to pan.
3. **Explore variations.** Lock any settings or glass arrangement you want to keep, then choose **Reroll**. Enter a seed to reproduce unlocked settings. **Save as** stores a new study and restores the source to its saved version.
4. **Animate a change.** Scrub the timeline, click the diamond beside a control, then move to another time and adjust its value. The next keyframe is added automatically. The camera can be keyed the same way. Click a filled diamond to remove that keyframe.
5. **Inspect the depth.** Under **Motion & depth**, choose sculpted relief or volumetric shells and drag to orbit. Both modes use the same reflected field as the optical view.

## Compose multiple frames

Choose **Composition** to arrange any motion as a single frame, side-by-side pair, stack, triptych, 2 × 2, or 3 × 3. **Custom grid** supports one to six rows and columns, up to 36 frames.

**Background** colors the gaps between glass pieces in every frame. Keep **Spacing** at 0% for edge-to-edge artwork. Raising it adds gutters and an outer margin in the same color.

![Three different studies arranged in a triptych with spacing, frame sources, and phase controls visible](docs/composition.jpg)

Select a frame on the canvas or the numbered grid. Linked frames share the same glass, palette, camera, and keyframes. **Sync** sets all wave offsets to zero. **Stagger** distributes them around the cycle. Use **Phase offset** to adjust just the selected frame. For the Twin Pulse effect, use **Side by side**, **Stagger**, and the **Pulse** motion.

To edit a frame independently, click the unlink icon or choose a saved study under **Frame source**. The editor copies the study’s first pattern into the frame. An amber dot marks each independent frame. Changes stay in this composition, even if you later edit or delete the source study. Choose **Shared pattern** to link the frame again. Undo restores a replaced source or a larger layout.

Project JSON v2 includes every frame and its animation. Earlier projects open with their original single or Twin Pulse layout.

## Choose your colors

In **Optics**, click **Customize** beside **Palette** to copy the current preset. Click a swatch or enter a three- or six-digit hex code to set the shadow, base, and highlight for the glass and the traveling wave. Custom colors use neutral lighting. **Swap** exchanges the two columns.

Try another preset and choose **Custom** in the palette menu to recall your last colors in this study. Pieces you colored individually keep their own color until you choose **Auto** in the object chamber.

To animate the palette, click its diamond, move the playhead, then change a swatch. Each keyframe stores all six colors, which blend across the loop.

## Playback and export

| Key | Action |
| --- | --- |
| Space | Play or pause |
| ← / → | Step one frame, or switch studies in live view |
| Home / End | Jump to the start or end |
| R | Restore the front view |
| F / Esc | Enter or leave live view |

**Export** renders square 1080 × 1080 or landscape 1920 × 1080 loops at 30 or 60 fps. MP4 and WebM availability depends on the browser’s WebCodecs encoders. The ZIP option contains numbered lossless PNGs.

Choose **Export → Project** for a portable JSON backup, then use **Import project** in the study library to restore it in another browser.

## How it works

TypeScript and Three.js coordinate the WebGL 2 renderer. The [glass shader](src/glass.glsl) shades each piece in the chamber. The [mirror shader](src/mirrors.glsl) folds each viewing ray into the opening to sample that glass. The optional [depth surfaces](src/field.glsl) use the same sample to raise ridges or distribute light across nested layers.

The wheel, light waves, keyframes, and camera share a periodic clock. Export samples the scene at `frame / fps`, which gives 360 or 720 unique timestamps per loop and omits the duplicate endpoint. Mediabunny encodes video and fflate packages the PNG sequence.

## Tests

Run `npm test` for the geometry, project serialization, seeds, and animation checks. With Vite running and Chrome installed, run `QUICK=1 node tests/browser.mjs` for an editor smoke test. Omit `QUICK=1` to verify video encoding, PNG frames, and the loop boundary. The full run uses about 1 GB in `test-results/`.
