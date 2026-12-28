# Animancy Lab • Foundation 0.2

See [GitHub Pages setup](PAGES.md) for automatic tests and deployment. Open the published site or run the offline build below and open Animancy.html. Make a few marks, choose + in the timeline, use the faint previous drawing to place your next one and press Play. Choose File → Save project → Editable project and confirm that the download finished before leaving. Local recovery copies are temporary. Download editable files regularly. File → Open project restores a saved animation. File → Export current frame as PNG saves visible artwork with transparency and excludes onion skins.

Track acceptance checks in the [development board](ROADMAP.md). See the [feature guide](FEATURES.md) for the current tools, controls, workflows and limitations. Use the [UI terminology glossary](UI-GLOSSARY.md) to name controls in mock-ups, feedback, bug reports and code reviews.

Try **Pose** on the right toolbar. Drag a dot to pose the mannequin. Choose **Depth** or hold **Shift** and drag up to push away or down to pull closer. Drag empty space to orbit. **Frame doll** centers the view. Choose **Brush** on the left to draw over it, then **Done** for flat editing. See [Drawing in a room](FEATURES.md#drawing-in-a-room) for objects, lighting, camera and animation.

**Older projects** keep sketches on ordinary layers with their saved visibility. Hide a sketch layer with its eye before exporting clean ink.

## Tablet controls and recovery

- Draw with a pen or one finger. Under View → Pen and touch, adjust Pressure Sensitivity using the test pad. Optionally enable pen tilt to orient Ink and Marker at contact. Pen-only mode turns a single finger into a pan tool. Mouse input stays available. Palm filtering is approximate, so enable pen-only mode if you see stray marks.
- Move two fingers together to pan, pinch to zoom or twist to rotate. Tap with two fingers to undo or three to redo. The zoom percentage resets the view. On compact screens use View > Reset view. System gestures may intercept taps, so the toolbar buttons remain available.
- With finger drawing enabled and Brush selected, hold on ink for about half a second to sample its color. Swipe the timeline to scroll or hold a thumbnail briefly and slide across drawings to scrub.
- File → Recover project shows up to two revisions per editing session in this browser. A prompt offers recovery when the newest draft has unsaved changes. Remove old copies there after saving a separate file.
- Completed edits queue a local save after 750 ms of inactivity or about five seconds of continuous editing. A sudden shutdown can lose recent changes. Private browsing, low storage, changing browsers or clearing site data can remove access. If a warning appears, download an editable copy immediately.
- The website still needs a connection to load. Recovery does not sync across devices.

## Illustration checks

After building the standalone editor, run the drawing, art, fx and reshape checks in scripts using Node and Chrome. Test a sketch with ink on a separate layer, a reference fill and a caption. Check undo, reopen and exports with the sketch layer visible and hidden.

## Controls

- Drag the arrow grip beside the toolbox left or the grip above the timeline down to collapse that panel. Drag back or tap the grip to restore it. A tap also collapses an open panel. Keyboard users can Tab to either grip and press Enter or Space. Each panel remembers its state in this browser.

- Pick any of the 12 swatches to start brushing or keep filling when Bucket is active. Click the palette or current color for Edit colors. Use the rainbow strip for hue, then drag across the square to change saturation and brightness. You can also type values or a six-digit hex code. Compare Current and New, then choose OK to apply. Cancel leaves the brush unchanged. The last ten distinct colors are available during this session.
- In Edit colors, choose **Save color** to keep the New swatch in this browser across projects. Tap a saved swatch and choose OK to use it or Remove to forget it. Cancel leaves the active ink unchanged and keeps your palette edits. Clearing site data removes these favorites.
- With Brush selected, choose **Round** for a circular tip, **Ink** for a fine angled nib, or **Marker** for a broad translucent tip at 40% of the opacity setting. With a mouse, change direction to see the thin and thick sides of the nib. With a pen, pressure also controls width on all three brushes. Separate marker strokes build up color. Size is a base setting. Ink uses 78% of that diameter and Marker uses 175% along its long edge. The top toolbar remembers each style's size and opacity and shows just the stroke icons on narrower screens.
- The white page is the exported frame. The blue-gray surround is for viewing and panning.

- Paint Bucket (G) fills a connected region with the active color. Tap once to fill and undo once to reverse. The top toolbar remembers these settings in this browser.
  - Tolerance starts at 12%. Lower it for a closer color match or raise it to include similar shades. At 100% the whole canvas matches.
  - Close gaps bridges small openings up to about four canvas pixels. Turn it off for very narrow spaces.
  - All visible uses every visible layer as a boundary and paints only on the selected layer. Draw outlines on Ink 2, then select Ink 1 and enable All visible to color underneath.
  - Under ink puts color behind existing marks on the selected layer. Turn it off to recolor opaque fills. Earlier builds may draw these fills on top, so reopen them in the updated editor.
- Choose Select (M) and drag a Rectangle or trace a Lasso. Release to close it. The browser remembers the last shape. Drag inside the dashed outline to move artwork on the active layer. Whole brush strokes stay editable with Object eraser.
- Tap Add or Subtract to adjust the outline, then tap the highlighted button again to return to moving. Invert swaps the selected and unselected areas. Delete clears selected artwork. Brush, both erasers and Paint Bucket stay inside the boundary until Deselect or Escape. Switching frames or layers, playback, undo and redo clear it.
- Transform shows corner handles for proportional resizing and a round handle for rotation. Drag to reposition. Flip H and Flip V mirror the artwork. Done applies one edit, Cancel or Escape discards the preview. Arrow keys nudge by one pixel (Shift moves ten), brackets rotate and plus/minus resize. Parts moved beyond the canvas are cropped on Done.
- Copy and Paste (Ctrl/Cmd+C and Ctrl/Cmd+V) work across frames and layers within this tab. Paste offsets a copy when an outline is active. Switch frames first to keep its position.
- File > New project offers 1920 x 1080 (default), 1280 x 720 and 960 x 540. Smaller projects reduce canvas memory. Save a copy first. Creating a project replaces the open drawing and clears undo history. Older versions only open 1080p files.
- Save project offers an editable .animancy file, an MP4 with optional audio and a looping GIF. Both animation formats include visible layers on white at the project resolution. MP4 needs browser H.264 WebCodecs support. GIF timing rounds to hundredths of a second and colors are limited to 256 per drawing. Keep an editable project copy before closing the tab.
- Existing v1 and v2 files still open. New saves use v3. Selection edits can include clipped strokes. Open these files in the updated editor so older builds do not show hidden portions of strokes. Older app versions cannot open v3 files, so keep the original files.

- Hover over the page with Brush or Eraser to see its full diameter. The ring tracks zoom and pen pressure while drawing. Fine tips get short crosshairs. The cursor never becomes part of a saved drawing.

- B chooses Brush, E chooses Eraser, H chooses Pan. Hold Space and drag to pan. Use the wheel to zoom. Click the zoom percentage or choose View → Reset view to reset zoom, pan and rotation.
- Left and right keys select frames. Arrow buttons move them. Duplicate makes an independently editable copy. Hold sets the number of playback ticks. At 12 FPS, a hold of 3 lasts a quarter second.
- Onion skin starts with one drawing on each side. Drag the purple handle left for earlier drawings or the coral handle right for later ones. Drag inward to zero to hide one direction. You can also Tab to a handle and use the arrow keys. Home sets zero and End selects the largest available range.
- The numbers count thumbnails, up to ten per side. A held drawing counts once. Distant drawings fade. Handles appear only where there are neighboring drawings. Your range follows the selected drawing, stops at the ends and returns when more drawings are available. Toggling Onion skin preserves the range in this session. Playback and exports hide the guides.
- Layer controls live below the canvas. Higher numbers draw above lower ones. Click the eye to toggle visibility. The minus button removes that layer from every frame.
- Ctrl/Cmd Z undoes. Add Shift to redo. Ctrl/Cmd S opens the save dialog. Ctrl/Cmd O opens a project.
- Prototype limits are up to 1920 × 1080, 24 layers, 1,000 drawings on the timeline, and up to 80 undo steps subject to an estimated 128 MiB history budget. Start with short loops. Larger files can exhaust memory before these limits. Test pen feel on your actual hardware.

## Develop

Read the [UI design principles](ARCHITECTURE.md#ui-design-principles) before changing controls.

Use Node 24 and run `npm ci` to install the exact versions in package-lock.json. Run `npm run dev` to start Vite. Run `npm run check` for strict TypeScript checks, Vitest and a Vite production build in dist. No external packages are loaded by the running editor.

See [the interface guide](ARCHITECTURE.md#where-to-change-the-interface) for which file to edit. Run `node offline.mjs` from the repository root to package scripts, styles and icons in Animancy.html. The packer expects single-line imports, named declarations, CSS imports in style.css and double-quoted PNG URLs. Update its list when adding modules. Run `node test-local.mjs` to run the same test cases using Node's runner. This fallback does not type-check or validate Vite.

The Pages upload package contains source files only. Keep personal projects and local backups outside the upload folder.

## Verify each change

1. Draw a dot and a curve. Duplicate the frame, erase on the copy and confirm the original survives.
2. Undo and redo. Add a layer, draw, remove the layer and undo. Zoom and rotate, then check the pen still lands under the pointer.
3. Play a loop with unequal holds. Confirm the exported PNG contains no ghosts.
4. Save a copy, reopen and compare frame order, pressure, layer visibility and holds. Try an invalid file and confirm the current drawing stays.
5. For speed changes compare the same short and long projects on the same device. Record first-stroke delay, playback cadence, memory and reopen time. Confirm pen response on hardware before making performance claims.
6. For UI changes, check a desktop and a narrow screen. Pick a swatch, cancel a custom color, then confirm another and draw with it. Test keyboard shortcuts and menus. Check that switching tools keeps the canvas steady and no panel clips a working control.

Keep a working checkpoint. Review git diff and stage just the files for one verified feature. Keep private artwork out of Git.

## Foundation performance and iPad checks

Run `npm run benchmark` with Chrome and Playwright for automated measurements of drawing latency, playback, memory, project files and fills. See [Performance benchmarks](PERFORMANCE.md) for setup, interpretation and baseline results. The older manual smoke test below measures a different workload.

Run `node offline.mjs` then `node scripts/benchmark.mjs` and open benchmark.html in a clean browser profile. Use the median of three fresh loads. The fixture builds 120 frames, with 160 strokes on the first frame. It measures synchronous refresh, average preparation across seven starts and cached paint submission. It counts thumbnail canvases after 300 ms. These times exclude file decoding, deferred thumbnail completion and display latency.

| Chrome viewport | Refresh before → after | Stroke preparation before → after | Thumbnail canvases before → after |
| --- | --- | --- | --- |
| 1440 × 900 | 101 → 8 ms | 12.79 → 0.83 ms | 120 → 13 |
| 1133 × 744 touch emulation | 72 → 8 ms | 17.60 → 0.93 ms | 120 → 11 |

After `node offline.mjs`, run `node scripts/bucket-check.cjs` for fills and layer isolation. Run `node scripts/lasso-check.cjs` to check both selection modes, persistence, moves and cross-frame paste. Run `node scripts/panels-check.cjs` for panel dragging, cancellation, touch, keyboard, rotation and persistence. Run `node scripts/selection-check.cjs` for repeated moves, editable strokes, partial cuts, selection masks and transforms. Run `node scripts/platform-check.cjs` with Chrome and Playwright to check editable project downloads and reopening, previous-revision recovery, PNG, GIF and MP4. The check uses a temporary browser profile and requires an AVC encoder.

Run the optional `node scripts/tablet-check.cjs` with Chrome and Playwright available to Node after building Animancy.html. It checks mini, 11-inch and 13-inch layouts in both orientations and shorter landscape windows. Test physical Safari separately on each size. Rotate while a drawing is open, test pressure with a compatible Pencil, rest a palm while drawing, scrub, play a detailed loop, background the app, recover and reopen a downloaded file. Record the device, OS, drawing complexity, display cadence and any missed strokes before claiming hardware performance.

## Checking pen and eraser changes

In View → Pen and touch, draw from light to firm in the test pad. The last pressure range remains visible. Move **Pressure Sensitivity** toward Light to reach full width with less pressure, or toward Firm for more control over thin lines. The middle setting (50) is linear. Try 75 for a lighter touch. The meter previews the adjusted response while the raw pressure range stays visible. This preference stays in your browser. A fixed reading means the app detected no variation during that stroke. Record the displayed source and range when reporting a problem. Try Off, Light, Normal and Strong stabilization on a slow diagonal. Normal is the default. Changes affect future strokes.

Set different Size and Opacity values for Round, Ink, Marker and Pixel eraser (E). Switch between them and reload the page. Each tool should restore its own values in this browser. The sliders are inactive while selecting or panning with the toolbox.

Select Eraser (E), then choose Pixel or Object beside Size and Opacity in the main toolbar. The editor remembers your choice on this browser. Object eraser removes entire brush strokes on the selected layer, so Size and Opacity are disabled in that mode. At a crossing, tap to remove the top stroke. One drag is one undo. Use Pixel eraser for fills, legacy pixel patches and blended edges left by soft erasing.

After `node offline.mjs`, run `node scripts/ink-check.cjs` and `node scripts/playback-check.cjs` with Playwright and Chrome available. The first compares pen readings, rendered widths, eraser modes and undo. The second simulates stylus force and counts playhead changes on a shared 120-frame project. Repeat pressure and palm tests on real hardware before claiming Pencil compatibility.

## Room checks

After building Animancy.html, run the room, plane, rig and stage-panel browser checks. Run `node scripts/orbit-check.cjs` with Node 24 and Playwright to test viewport drags, keyboard orbit, side-view picking, undo, project reopening and a return to drawing. See [performance checks](PERFORMANCE.md) for rendering benchmarks. Drag a prop and pose the doll. Orbit to the side and rear, try Move and Depth, and center the doll again. Verify undo, switch to Brush and confirm that drawing leaves the pose intact. Test an angled World drawing and a keyed run. Compare Final and Guide only exports and check that neither shows editing handles. On a physical tablet, compare both preview detail settings and confirm that the Pencil tip tracks the projected brush.

## Studio checks

After generating Animancy.html run the prism, references, boards and extras checks in scripts. They use local fixtures. Confirm that placed art and timing survive reopening, the storyboard PNG has translucent art and opaque labels, a silent replay can be inserted and undone, and a sound cue is included in MP4. Check [the hardware list](ROADMAP.md#hardware-checks) separately.
