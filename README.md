# Animancy Lab • Flipbook 0.1

See [GitHub Pages setup](PAGES.md) for automatic tests and deployment. Open the published site or run the offline build below and open Animancy.html. Make a few marks, choose + Frame, use the faint previous drawing to place your next one and press Play. Choose File → Save project → Editable project and confirm that the download finished before leaving. There is no autosave. File → Open project restores a saved animation. File → Export current frame as PNG saves visible artwork with transparency and excludes onion skins.

## Controls

- Pick any of the 24 swatches to start brushing. Click the palette or current color for Edit colors. Use the rainbow strip for hue, then drag across the square to change saturation and brightness. You can also type values or a six-digit hex code. Compare Current and New, then choose OK to apply. Cancel leaves the brush unchanged. The last ten distinct colors are available during this session.
- The white page is the exported frame. The gray surround is for viewing and panning. Blank toolbox slots reserve space for future tools.

- Select (M) draws a rectangle on the active layer. Drag inside it to move the artwork. Use Copy and Paste or Ctrl/Cmd+C and Ctrl/Cmd+V. Press Escape to deselect. Copies stay in this tab, so you can paste on another frame or layer. Same-frame pastes with a selection are offset for visibility. Paste after switching frames to preserve the original position.
- Save project offers an editable .animancy file, a silent MP4 and a looping GIF. Both animation formats include visible layers on white at 1920 × 1080. MP4 needs browser H.264 WebCodecs support. GIF timing rounds to hundredths of a second and colors are limited to 256 per drawing. Keep an editable project copy before closing the tab.
- Existing v1 files still open. Moving or pasting saves a project as v2. Selection edits are pixel patches, so the copied area keeps its appearance and transparency while the original stroke records remain in the project. Older app versions cannot open v2 files.

- Hover over the page with Brush or Eraser to see its full diameter. The ring tracks zoom and pen pressure while drawing. Fine tips get short crosshairs. The cursor never becomes part of a saved drawing.

- B chooses Brush, E chooses Eraser, H chooses Pan. Hold Space and drag to pan. Use the wheel to zoom. Click Fit or choose View → Reset view to reset zoom, pan and rotation.
- Left and right keys select frames. Arrow buttons move them. Duplicate makes an independently editable copy. Hold sets the number of playback ticks. At 12 FPS, a hold of 3 lasts a quarter second.
- Onion skin starts with one drawing on each side. Drag the purple handle left for earlier drawings or the coral handle right for later ones. Drag inward to zero to hide one direction. You can also Tab to a handle and use the arrow keys. Home sets zero and End selects the largest available range.
- The numbers count thumbnails, up to ten per side. A held drawing counts once. Distant drawings fade. Handles appear only where there are neighboring drawings. Your range follows the selected drawing, stops at the ends and returns when more drawings are available. Toggling Onion skin preserves the range in this session. Playback and exports hide the guides.
- Layer controls live below the canvas. Higher numbers draw above lower ones. Click the eye to toggle visibility. The minus button removes that layer from every frame.
- Ctrl/Cmd Z undoes. Add Shift to redo. Ctrl/Cmd S opens the save dialog. Ctrl/Cmd O opens a project.
- Prototype limits are 1920 × 1080, 24 layers, 1,000 drawings on the timeline, and 80 undo steps. Start with short loops. Larger files can exhaust memory before these limits. Test pen feel on your actual hardware.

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
6. For UI changes, check a desktop and a narrow screen. Pick a swatch, cancel a custom color, then confirm another and draw with it. Test keyboard shortcuts and menus. Check that empty slots never receive focus and no panel clips a working control.

Keep a working checkpoint. Review git diff and stage just the files for one verified feature. Keep private artwork out of Git.
