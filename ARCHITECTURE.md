# How the flipbook works

One TypeScript application owns one editable Project. The editor replaces affected arrays instead of modifying older snapshots. The selected frame and layer belong to the editing session. Camera-like view controls and onion skins never change saved coordinates.

## Responsibilities

- src/project.ts defines projects, immutable editing operations, the history cursor and the playback clock. A frame holds one cel per layer and a duration in ticks. A cel contains ordered ink and eraser strokes. Duplicate frames share unchanged data until edited.
- src/storage.ts accepts v1 strokes and v2 strokes plus rectangle edits. The first patch upgrades a project on write. src/selection.ts stores run-length encoded RGBA and undoable placement operations. A clear rectangle has no pixel runs.
- src/export.ts composites the visible frame onto white. src/gif.ts writes per-frame palettes and LZW blocks. src/mp4.ts encodes independent AVC samples and writes frame holds as MP4 sample durations. These paths use the artwork raster and never read the interactive cursor or selection overlay.
- src/render.ts draws masks for pressure-sensitive strokes, applies erasing inside a layer, composites layers and caches up to five full frames. Caches are disposable. Pressure and tilt are saved. Tilt does not yet change the brush.
- src/main.ts connects controls and pointer input to those operations. A complete stroke is one undo step. View transforms are inverted before storing samples. Playback follows elapsed time. Screen controls never enter exported artwork.
- index.html and style.css define the workspace. Keep browser imports and DOM code out of project and storage.

## Future boundary

A future 3D plane can display the transparent frame raster and map intersections into drawing coordinates. Keep the plane transform outside the stroke. First verify a single plane and pen alignment. Avoid adding a renderer, backend or second language until a measured need justifies it.

## Evidence behind the workflow

- [SWE-PolyBench](https://arxiv.org/abs/2504.08703) evaluates repository edits and reports difficulty with complex tasks. Its task distribution cannot establish the best language for a new art application. Use focused edits and regression tests.
- [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) found extra context often increased cost without reliable success gains. Keep instructions short and specific.
- [SWE-bench Multilingual](https://www.swebench.com/multilingual.html) covers different tasks in different repositories. Choose the language for the browser and type checks.
- [OpenAI engineering retrospective](https://openai.com/index/harness-engineering/) informed the module boundaries. It is practitioner experience, not a controlled trial.
