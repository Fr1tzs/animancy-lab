# How the flipbook works

One TypeScript application owns one editable Project. The editor replaces affected arrays instead of modifying older snapshots. The selected frame and layer belong to the editing session. Camera-like view controls and onion skins never change saved coordinates.

## Project geometry and saves

- Project dimensions travel with the document. Use canvasSizes in src/project.ts to validate supported sizes. Pass the current dimensions into mask, lift, transform, and selection helpers. The mask row stride is the canvas width. Outline vertices use one more column.
- Changing dimensions creates a new project. Reset cached surfaces and incompatible clipboard data. Never resample existing strokes on load.
- The browser adapter sends large editable saves to src/projectWorker.ts in batches through src/projectJobs.ts. Keep the codec shared with synchronous fallback and keep original buffers attached for undo. The standalone build embeds the worker. File reading, validation and draft recovery remain separate.

## Performance principle

Keep the application in strict TypeScript. Measure performance before optimizing, isolate expensive operations, and introduce native code only when a measurable bottleneck justifies the additional complexity.

Use [the repeatable benchmarks](PERFORMANCE.md) before and after a performance change. State the affected device, workload and metric. Try the smallest TypeScript change first. Keep file formats and UI behavior stable. If proposing native code, document the measured gain, maintenance cost and browser fallback.

## Responsibilities

- src/project.ts defines projects, immutable editing operations, the history cursor and the playback clock. A frame holds one cel per layer and a duration in ticks. A cel contains ordered ink and eraser strokes. Duplicate frames share unchanged data until edited.
- src/storage.ts reads v1 and v2 projects and writes v3 archives with shared drawings and operations. Internal formatVersion 1 or 2 describes editing features. The disk format is independent. src/selection.ts chooses compact runs or dense RGBA bytes. No payload means clear.
- src/recovery.ts schedules recovery snapshots and drives the recovery dialog. src/browserDrafts.ts stores two revisions per session in IndexedDB and updates shared assets in the same transaction.
- src/selection.ts closes the open lasso on release. src/mask.ts combines masks and traces contours for marching ants, including holes. Only the editor owns the active selection. A saved stroke can carry an optional clip in canvas coordinates. Missing clips mean unrestricted strokes in older projects. Apply the clip to live ink, replay and hit testing.
- src/lift.ts separates the active layer into stationary and floating operations on release. Move the original samples and clips together. Preserve the destination across repeated drags. Reverse traversal keeps previous cuts and erasing from damaging destination ink. Soft-erased pixels use a composited patch for appearance. src/transform.ts maps samples forward and samples mask pixels through the inverse transform. Drag previews use the cached image and never enter history.
- src/bucket.ts fills a four-connected region from artwork pixels. Read the active layer or visible composite without onion guides. Commit one cropped patch to the selected cel on release. Close gaps temporarily widens barriers by two pixels on each side. Under ink uses the optional patch flag `behind` for destination-over compositing. Missing flags retain the original source-over behavior. Background patches must leave strokes accessible to Object eraser.
- src/input.ts arbitrates gesture, pen and mouse input. src/pen.ts owns preferences. Keep sampled pressure in the project so changing a curve affects only future strokes.
- src/fileCommands.ts coordinates the existing Open, Save, PNG and animation commands, including cancellation. Only mark the same project snapshot as saved. The platform adapter owns dialogs for file selection and downloads.
- src/export.ts composites the visible frame onto white. src/gif.ts writes per-frame palettes and LZW blocks. src/mp4.ts encodes independent AVC samples and writes frame holds as MP4 sample durations. These paths use the artwork raster and never read the interactive cursor or selection overlay.
- src/render.ts draws masks for pressure-sensitive strokes, applies erasing inside a layer, composites layers and caches up to three full frames. Cached canvases are recycled. Copy pixels synchronously before yielding. Active ink, replay and onion masks must remain independent. Visible vector thumbnails use small masks. Playback refreshes the active thumbnail and defers remaining work until idle. Patch thumbnails use the native compositor. Share prepared stacks only for identical visible cel sequences. Keep onion pixels out of both stacks. Pressure and tilt are saved. Optional pen tilt converts the contact direction into a canvas-space nib once per stroke. A single fixed nib keeps preview, replay and object erasing consistent.
- src/main.ts connects controls and pointer input to those operations. A complete stroke is one undo step. View transforms are inverted before storing samples. Playback uses elapsed time and a binary search over cumulative holds. Replace the frames array when timing changes. Screen controls never enter exported artwork.
- index.html defines the workspace regions. Keep DOM code and browser imports out of project and storage.

## Platform boundary

Panel layout is a browser preference, independent of project files and undo. `src/panels.ts` captures the grip pointer and previews only the visible width or height. `ui/panels.css` keeps controls at their natural size inside a clipped window. ResizeObserver updates the canvas view without touching the artwork.

The editor selects its Platform implementation in the import at the top of src/main.ts. src/platform.ts contains types only. src/browser.ts supplies preferences, recovery storage, file selection, downloads and image or animation encoding. The browser implementation delegates to the existing canvas and codec modules. The shared archive code uses Blob for bytes and never opens files.

For a future Tauri build, select an implementation at that same import. Reuse the webview services that work and replace only the operations that need native access. Keep paths and permissions inside the adapter. Preserve the existing preference keys and database schema for web upgrades. A separate installation has its own storage, so transfer work using editable project files.

- Return false for cancelled saves and reject failed writes. Browser downloads can only report that a download was requested.
- Keep draft writes atomic and ordered. A recovery list requested immediately after a flush must include that write.
- Keep export independent of the interactive canvas. Preserve cancellation, frame holds, transparent PNG and white animation backgrounds.
- Add runtime modules to offline.mjs in dependency order. Run node scripts/platform-check.cjs after rebuilding the standalone editor.

## Studio artwork

The original PNG sheets supply the brush, eraser, bucket, arrow, hand, undo, redo, layer and four right toolbar 3D icons. The rainbow brand mark is a separate recreation. The small WebP strips in ui/sprites.css embed only the used cells at 112 pixels each. Use square icon boxes to preserve their aspect ratio. Keep the same assets available to the Vite and standalone builds. The toolbar and Pen and touch share one stabilization preference.

## UI design principles

**Increase capability through contextual controls, direct manipulation, and intelligent defaults before increasing the number of visible tools.**

Keep Animancy Lab usable on the first visit. Before adding a control, check whether the artist can act directly on the canvas or timeline, whether an existing control can do the job, and whether it needs to stay visible when its feature is inactive.

- Make actions discoverable through clear labels, recognizable artwork and visible feedback. Provide useful defaults so a first drawing needs no configuration.
- Prefer dragging the thing being edited. Place contextual controls near it. Avoid nested menus, radial menus and extra dialogs whenever a direct interaction works.
- Keep similar controls consistent in placement, appearance and behavior. Use two tool columns without placeholders, with short labels where space permits. See [the design review](DESIGN-REVIEW.md). Only working features get interactive controls.
- Preserve legibility and space. Aim for 64–80 px primary buttons, 40–48 px secondary buttons, at least 36 px hit targets, 16 px text and a 14 px text floor on desktop. Reflow or simplify crowded layouts before shrinking controls.
- Support mouse, pen, touch and keyboard. Pair color with direction, text or shape. Avoid requiring hover or precise pointing.
- Review changes at desktop and narrow widths. Check that a beginner can find the action, perform it and reverse it without instructions. Verify the drawing area stays steady and the guides never enter saved artwork.

Onion skin uses this approach. The existing toggle reveals handles on the timeline. The arrows indicate direction, the numbers show the available range, and color links thumbnails to the faint drawings on the canvas. No permanent toolbar counters are needed.

## Where to change the interface

The [UI terminology glossary](UI-GLOSSARY.md) maps the names used in design discussions to visible labels, selectors and source files. Keep it current when changing the interface.

| Change | Start here |
| --- | --- |
| Colors, fonts, raised and pressed borders | `style.css` defines shared CSS variables and base controls. |
| Workspace layout, button sizes and narrow screens | `ui/workspace.css` arranges the regions. `ui/canvas.css` keeps the drawing surface, cursor and selection aligned. |
| Tool order, labels and shortcuts | `src/toolbox.ts` builds the grid from one list. Add a tool only after its behavior works. |
| Icon art | Use `ui/sprites.css` for the supplied icon strips and `ui/art.css` for shared icon shapes. Keep legacy artwork separate. |
| Menu entries | `src/menus.ts` connects entries to the existing control IDs and reads their disabled state. Give each action one handler. |
| Brush styles | `src/toolbox.ts` remembers the preset. `src/main.ts` captures the tip on contact. `src/strokes.ts` defines brush widths and maps coordinates for rendering and object erasing. The optional stroke nib stores angle in radians and minor-to-major axis ratio. Older files omit it and keep their round tips. Preserve the nib when moving artwork and transform its angle when rotating or flipping. |
| Swatches and custom ink | `src/colors.ts` owns the current ink, dialog preview, saved swatches in platform preferences and session history. `ui/colors.css` sizes the palette to its container. Only confirmed ink reaches a new stroke. |
| Layers and timeline | `src/timeline.ts` keeps thumbnails and controls in sync. `ui/timeline.css` defines frame size, filmstrip and wrapping. Playback only moves the playhead. |
| Onion skin | `src/onion.ts` defines range and falloff. `src/handles.ts` handles input and markers. Rendering and the timeline use the same list of neighbors. Range belongs to the editing session. |

Keep drawing coordinates independent of the chrome. Place borders outside `#desk` so input, cursor and canvas use the same origin. If you add a module, include it in `offline.mjs` and check both builds. A visual change should leave existing projects and exported pixels intact.

## Illustration modules

Keep tool gestures disposable until release. The input dispatcher in main.ts routes gestures to artTools.ts, fxTools.ts or reshape.ts. Test geometry in artGeometry.ts, pixel kernels in fxMath.ts and sampling, fill references and zoom in sketch.ts independently of the browser. Caption patches carry optional editing metadata. New marks reuse the archive format.

On load, storage.ts strips the legacy sketch flag while preserving layer names, visibility and artwork. Use the same layer visibility rules for previews and rendered exports. Editable saves retain hidden art. Test an old file with both visible and hidden sketches.

## Drawing plane boundary

Keep the plane transform outside strokes. Project the transparent frame raster and map pointer intersections back into drawing coordinates. Verify pen alignment before changing either path. Add a renderer, backend or second language only when measurements justify it.

## Evidence behind the workflow

- [SWE-PolyBench](https://arxiv.org/abs/2504.08703) evaluates repository edits and reports difficulty with complex tasks. Its task distribution cannot establish the best language for a new art application. Use focused edits and regression tests.
- [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) found extra context often increased cost without reliable success gains. Keep instructions short and specific.
- [SWE-bench Multilingual](https://www.swebench.com/multilingual.html) covers different tasks in different repositories. Choose the language for the browser and type checks.
- [OpenAI engineering retrospective](https://openai.com/index/harness-engineering/) informed the module boundaries. It is practitioner experience, not a controlled trial.

## Drawing input and eraser decisions

| Change | Decision and failure to avoid | Regression check |
| --- | --- | --- |
| Pressure | `src/strokes.ts` reads pressure for the meter and brush. Only a nearby, recent stylus reading may replace zero or midpoint pen pressure. Finger force must never set stroke width. | Simulate a pressure ramp and check the actual painted widths in `scripts/ink-check.cjs`. |
| Stabilization | `src/main.ts` filters new samples in screen space before storing them. Replay saved points unchanged. Flush the final contact position once so the line reaches its endpoint. | Compare slow diagonals at different zooms and check the alternating-noise test. |
| Object eraser | `src/objects.ts` checks the original active cel in reverse paint order. The preview is disposable. Commit the filtered cel only when the drag completes. Cleared regions and opaque pixel erasing block hits. Copied brush strokes stay editable. Raster fills and older pixel patches have no stroke identity. | Check crossings, cancelled gestures, duplicated frames, undo and patch tests. Disable onion skin for pixel comparisons. |
| Frame reuse | `src/render.ts` can borrow a composite only with the same layer list and identical immutable cels in the same order. A hold affects timing only. | Run `scripts/playback-check.cjs` and independently edit a duplicate. |

Maintain one shared guide across assistants. See [OpenAI workflow guidance](https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex), [Copilot instruction support](https://docs.github.com/en/copilot/reference/custom-instructions-support) and [Claude Code memory](https://code.claude.com/docs/en/memory).

## Studio controls and composition

studio.ts indexes live menu and tool commands. guides.ts draws workspace-only guides separately and creates ordinary mirrored strokes. compositing.ts decides the order of masking and blending and protects transparency during artwork commits. Timeline edits bypass alphaEdit. Older files without compositing flags use normal paint. psd.ts decodes bounded source data before replacing a document. Test with scripts/studio-check.cjs, compositing-check.cjs, psd-check.cjs, guides-check.cjs and palettes-check.cjs.

## Animation editing

scenes.ts groups consecutive scene names. Unmarked drawings default to Scene 1. New project timing is independent of stored FPS. keyframes.ts interpolates optional camera keys at exposure boundaries. shot.ts applies them after compositing. audio.ts bounds the decoded clips, mixes them on the same clock and shares that mix with mp4.ts. outputs.ts packages transparent PNG frames. Archives retain optional metadata across saves and local drafts. Check scripts/scenes-check.cjs, shot-check.cjs, audio-check.cjs and outputs-check.cjs.

## Room projection

Stage data and interpolation live in stage.ts. Keep mesh validation separate from file selection. space.ts computes projection and its inverse from the same pose. viewport.ts isolates transient onions and preview buffers from full-quality shot output. room.ts and models.ts draw the geometry. Never bake the camera into saved strokes. The scene shares one drawing plane, so a change of placement also moves existing ink. Test an angled plane in both directions before changing projection.

The right toolbar opens stagePanel.ts. Objects and Pose reveal their subjects on entry. The viewport has one active gesture at a time. In Pose, a joint dot wins over a head or torso hit, and empty space orbits. In Camera, when the doll is visible, the whole viewport orbits. Drawing tools release these gestures. rigControls.ts spreads overlapping dots in screen pixels without changing the actual joints. Keep dots and guide lines outside the rendered room.

- rig.ts computes every preview from the pose at pointer-down. Move unprojects at the joint's camera depth. Depth follows the view axis even after an orbit. Render once per animation frame and commit a complete drag as one undo step.
- limbPose.ts solves a two-segment reach in world space for a wrist or ankle. An elbow or knee drag guides the bend toward the pointer. mannequin.ts shares exact bone lengths, body axes and joint positions between the handles and the mesh. Save headings relative to the body, elbow and knee bends relative to the upper segments, and each segment's inclination from the body's frontal plane. Missing inclinations use the previous fixed depth offsets. Omitted body and head rotations are neutral.
- stage.ts stores the actual camera position and angles. Orbit rotates the eye around the doll while preserving its framing. Only orbit keys use camera-local offsets for arc interpolation. Frame doll explicitly centers the pivot. space.ts supplies the camera basis to projection, picking and motion.
- models.ts caches the posed mesh separately from the projected tile so an orbit can reuse geometry. The tile uses a bounded depth buffer. room.ts clips oblique drawing planes before projection. Keep reduced preview detail out of the original drawing and full-quality export.

[Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters) provided a visual reference for proportions. All mannequin geometry is generated locally.

## Studio extras

Keep each operation in the module named for the feature. Its panel translates clicks, taps and local media into data. Pure modules such as references.ts, prism.ts and replay.ts accept explicit inputs and return results without a browser. Attach new commands once through menus.ts, main.ts and the standalone module list. Use platform methods for downloads. Add a local browser check alongside a small unit test.

Archive v3 keeps optional notes, brushes, sound cues and sticker references. An absent field means the older project has no such items. Sticker IDs share validated pixel assets with drawing operations. Store placed reference pixels only. Never serialize local media URLs or retain hidden recordings. A new scene uses explicit timing and keys. When extending artwork with a tool, use continueDrawing to avoid carrying notes and keys into the extension.

Preserve operation identity where possible. Effects transform copies and never mutate history. Replays share finished layers and cap intermediate operation lists. Previews and exports sample the 2D camera after the room. GIF range exports sample keys before trimming the timeline to avoid losing an off-screen key.
