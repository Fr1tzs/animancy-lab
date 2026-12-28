# Animancy Lab performance checks

Keep the editor in strict TypeScript. Measure before optimizing. Isolate the specific expensive operation and introduce native code only when a measured bottleneck justifies the additional complexity.

## Repeat the automated run

Use Node 24, desktop Chrome and the optional Playwright package. From the project root run these commands. The temporary Playwright installation leaves the manifest and lockfile unchanged.

```sh
npm ci
npm install --no-save --package-lock=false playwright@1.62.1
npm run benchmark
```

With Chrome and Playwright already available to Node, run `node offline.mjs` followed by `node scripts/performance.cjs`. Keep other workloads idle. The script launches headless Chrome, uses a fresh isolated browser context per trial, and writes one JSON object per line. Each final row reports the median of three trials for each metric. The middle trial reverses the order. Compare the same fixtures on the same machine before and after a change. Keep raw results for variance checks. Functional failures exit nonzero. Timing is advisory because browser scheduling and GPU acceleration vary.

The script instruments only an in-memory copy of the standalone build. No benchmark button, telemetry, test drawing or instrumentation is included on the published site.

## What the numbers mean

- Standard fixtures use 1920 by 1080. Dense720 and Dense540 scale the same coordinates and brush sizes to 1280 by 720 and 960 by 540. Fractional coordinates can increase JSON size. Each stroke has 12 points and 80% opacity. The light scene has 12 drawings with eight strokes each. The shared and unique scenes have 120 frames, four layers and 30 strokes per layer. Shared reuses the same four cels across all frames. Dense has 48 unique drawings with four layers of 180 strokes each.
- The last control disables thumbnail generation only in the benchmark copy of the dense scene. The editor still scrolls and updates the timeline. Collapsing the panel alone does not guarantee thumbnail work stops.
- Playback counts observed playhead changes during a two-second run at 24 fps, not physical display swaps. The frame budget is 41.7 ms. The gap metric is the 95th percentile between observed changes. A missed frame may cause the playhead to jump.
- Raster time measures synchronous calls across ten reverse frame requests. Repeated cel references can hit the cache. Cached paint measures submission for the same frame. Neither waits for the GPU to finish.
- Drawing uses three mouse strokes with 24 moves each, with onion skin enabled. Time starts at pointer event dispatch and ends when the last canvas draw call for that preview returns. Move p95 uses the earliest move in each rendered batch. Release measures the synchronous commit handler. These exclude input queues, digitizer lag, screen presentation and deferred recovery writes. Verify Apple Pencil latency on real hardware.
- Heap growth compares Chrome's used JavaScript heap after forced garbage collection before and after loading. Canvas MiB estimates four bytes per pixel for the drawing surface, composition buffers, cached and spare frames, and attached thumbnails. These separate measures do not capture peak process memory, GPU copies or actual resident memory.
- Encoding creates an editable project Blob. Decoding reads and validates it. Neither includes file picker time or disk I/O. Refresh excludes deferred thumbnails. The bucket test fills a transparent 1080p surface with and without Close gaps, excluding canvas readback and history.

## Posing and orbiting, December 28, 2026

Run `node offline.mjs` and then `node scripts/orbit-performance.cjs Animancy.html`. For comparison, pass the earlier standalone HTML as the first argument and the current HTML as the second. Run without other browser checks competing for time.

Chrome 159.0.8154.113 on Windows, software Canvas at 1920 by 1080. Three trials of 24 views moved the camera, doll and box over twelve ink strokes. The test supplies the same camera path directly to both renderers. The previous build (`ea75177`) could not reach all these angles through its controls and ignores the new limb depths. Times include canvas readback. They exclude pointer delivery, controls and display refresh.

| Drawing plane | Median drag, ms before / after | 95th percentile drag, ms before / after | Median release, ms before / after |
| --- | ---: | ---: | ---: |
| Camera | 11.8 / 4.5 | 13.6 / 6.5 | 25.2 / 8.3 |
| World | 19.1 / 13.0 | 21.6 / 16.5 | 65.0 / 40.6 |
| Object | 14.1 / 8.2 | 17.2 / 11.8 | 41.2 / 22.8 |

Camera-facing ink at the default depth takes a single draw. During drags, oblique ink uses a projection up to 960 pixels wide. At normal detail the released images matched export pixel for pixel in the three test views. The check also covers wall and floor cutaways and near-edge-on projections. World remains the most expensive. Its 16.5 ms tail leaves little room for other work in a 60 Hz refresh, and the restored shadows and fine projection on release can take more than two refreshes. These times do not predict frame rate on a particular device.

## Desktop drawing and 3D editing, December 28, 2026

Windows Chrome 159.0.8154.113. The standard run used the same seven fixtures before and after. The baseline is GitHub commit `e479a97`. Each value below is the median of three trials. Latency is in milliseconds. Higher is better for playhead changes per second only.

| Standard fixture | Before | After |
| --- | ---: | ---: |
| Light playback, changes/s | 23.93 | 23.92 |
| Shared playback, changes/s | 23.94 | 23.96 |
| Unique playback, changes/s | 23.92 | 23.95 |
| Dense 1080p playback, changes/s | 13.23 | 23.98 |
| Dense 720p playback, changes/s | 17.34 | 23.48 |
| Dense 540p playback, changes/s | 12.84 | 23.94 |
| Dense 1080p playback without thumbnails, changes/s | 14.54 | 23.97 |
| Dense 1080p playback gap p95 | 88.3 | 45.0 |
| Dense 1080p full-quality reverse raster | 19.2 | 21.5 |
| Dense 1080p first press | 20.0 | 20.1 |
| Dense 1080p move p95 | 0.5 | 0.5 |
| Dense 1080p release | 2.3 | 1.5 |
| Half-page fill | 28.7 | 5.5 |
| Half-page fill with Close gaps | 67.4 | 12.6 |

The thumbnail control exposed duplicate work. Drawing a cheaper preview alone took dense playback to 18.49 changes/s, while disabling thumbnail generation reached 23.96. Reusing the active preview for that thumbnail closed the gap. For dense frames, unstyled layers of uniform-pressure round lines can play as one path per stroke. Antialiasing may differ slightly around joins during playback. The regular raster cache never stores those preview pixels. The playback check compares exported pixels with an independent full render. Pressure-varying strokes, masks, patches and complex layers still use precise replay. The measured slowdown on uncached full renders deserves further profiling, especially on dense pen drawings.

### Targeted checks

Build each revision separately and keep copies of the standalone HTML files. Pass the earlier build first to `node scripts/fx-performance.cjs before.html Animancy.html`. It measures 24 movements per trial, three trials, 240 existing strokes, an 80 px tip and a forced pixel read after each preview.

| 1080p Chrome, median ms unless stated | Before | After |
| --- | ---: | ---: |
| Soft eraser first press | 70.8 | 14.3 |
| Soft eraser move | 26.2 | 16.7 |
| Soft eraser move p95 | 41.4 | 22.9 |
| Marker Blend first press | 47.3 | 22.7 |
| Marker Blend move | 37.8 | 17.7 |
| Marker Blend move p95 | 52.5 | 25.5 |
| Marker Blend release | 44.1 | 27.2 |

An isolated object eraser sweep of 60 moves over 1,000 strokes fell from 14.50 to 1.40 ms in Node 24. Randomized comparisons matched the previous implementation for 400 sweeps and 40,000 fills. In a separate Chrome comparison, full-page selection capture fell from 55.2 to 20.4 ms. These measure the individual operations and exclude input and display latency.

Run `node scripts/room-performance.cjs before.html Animancy.html` with two builds using the **same articulated model**. This comparison isolates preview changes after adding the new model. The older release used a different doll and lacked direct manipulation. The script tests 12 movements at 1080p and forces a readback. The default deterministic software canvas checks matching pixels at rest and export. Set `ROOM_DEFAULT_CANVAS=1` to run with the browser's normal graphics settings.

| 3D editing, median ms | Browser before | Browser after | Software before | Software after |
| --- | ---: | ---: | ---: | ---: |
| Pose and box, no ink | 32.2 | 29.2 | 53.6 | 8.9 |
| Camera-facing ink | 36.4 | 29.8 | 50.6 | 11.4 |
| Angled world plane | 39.4 | 31.9 | 110.8 | 48.9 |
| Live drawing | 29.5 | 28.4 | 44.3 | 9.2 |

Projected ink shadows return on release. Oblique texture mapping remains the slowest 3D operation. Browser readback can change the graphics backend. Treat these values as comparisons within a run. They do not predict device frame rates.

## Phase 2 measurements, December 27, 2026

Windows Chrome 159.0.8154.113, 1133 by 744 viewport, three trials per fixture per step. Each row includes all preceding changes. Read times in milliseconds. Playback and drawing use the dense 1080p scene. Bucket times use a uniform transparent 1080p surface. Canvas storage is sampled after playback, before pen contact. Encode times measure the synchronous codec for comparison across all builds.

| Stage | Changes/s | Gap p95 | Raster | First contact | Release | Encode | Canvas MiB | Fill | Fill with gaps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fresh baseline | 22.34 | 54.9 | 33.5 | 9.1 | 7.8 | 180.8 | 103.38 | 37.8 | 57 |
| 1. Thumbnail scheduling | 16.34 | 110 | 20.9 | 20.6 | 22.3 | 335.9 | 103.16 | 71.6 | 99.2 |
| 2. Stroke bounds and layer reuse | 21.82 | 82.8 | 8.7 | 8.9 | 9.5 | 206.7 | 103.05 | 54.5 | 67.6 |
| 3. Lazy buffers and smaller cache | 15.85 | 85.8 | 11.9 | 12 | 14.1 | 323.8 | 47.74 | 39.6 | 56.1 |
| 4. Stroke commit from clean stacks | 22.37 | 72.4 | 12.9 | 12.2 | 1.2 | 199 | 47.68 | 38.3 | 58.9 |
| 5. Background save | 18.36 | 79.8 | 9.9 | 10.9 | 1.3 | 123.7 | 47.74 | 43 | 62 |
| 6. Bucket runs and uniform fill | 21.22 | 64.2 | 9.7 | 10.7 | 1.5 | 111.5 | 47.68 | 1.6 | 1.1 |
| 7. Resolution presets | 22 | 68 | 9.1 | 12.2 | 1.3 | 96.6 | 47.74 | 1.1 | 1.1 |
| Follow-up bounded fill | 16.5 | 85.4 | 21.4 | 21.7 | 1.8 | 149.3 | 47.74 | 1.1 | 1.1 |

### Interpretation

- Machine load varied. Even the unchanged encoder ranged from 181 to 336 ms before step 5. Avoid attributing every difference between rows to code. The fresh baseline and step 7 measured 22.34 and 22.00 playhead changes/s. The control without thumbnail generation reached 23.34 in step 7. The standalone thumbnail change did not establish a reliable playback gain.
- A second comparison alternated the original and step 7 builds, reversing their order in the middle of three trials. Dense playback rose from 7.31 to 11.16 changes/s and p95 gaps fell from 449 to 135 ms. Reverse raster time fell from 58.3 to 25.8 ms. Release fell from 19.6 to 2.2 ms. First contact changed from 25.6 to 24.3 ms and move p95 stayed at 0.7 ms. Light playback held at 23.95 to 23.96. Dense playback still misses the 41.7 ms frame budget.
- Step 7 measured 47.74, 21.37 and 12.19 MiB of canvas storage at 1080p, 720p and 540p. Lower resolution reduced the pixel budget. It did not reliably speed up replay of 34,560 strokes. Actual peak GPU and process memory require device profiling.
- The alternating run measured 315.7 ms for the old synchronous codec. The new save returned a promise in 7.6 ms and completed in 173.2 ms. Dispatch excludes subsequent main-thread batches and does not measure total blocking time. Opening and validating remained synchronous after reading bytes (201.7 versus 214.7 ms overall). A large single operation can still stall cloning.
- The half-width fill fixture uses a one-pixel opaque vertical divider. The first alternating run showed a slowdown. After adding the transparent, zero-tolerance path, alternating the original and revised bucket functions in one Chrome page gave 39.4 to 24.6 ms without Close gaps and 76.6 to 64.6 ms with it (11 timed samples each after two warmups). A blank canvas is much faster. These tests exclude image readback, undo and repaint.
- Next, profile dense playback and the first uncached stroke on actual tablets. Test files with many pixel patches, which still use full-resolution thumbnail rendering. The resolution-switch onion fix was checked separately from the timed runs.

## Phase 1 baseline from December 27, 2026

Windows, headless Chrome 159.0.8154.113, Playwright 1.62.1, 1133 by 744 viewport. These synthetic tests set a comparison point for this environment. They do not predict iPad performance. The workload uses round strokes and no bitmap patches.

| Scene | Changes/s at 24 fps | Gap p95 ms | First contact ms | Move p95 ms | Release ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | 23.95 | 45.7 | 1.8 | 0.6 | 1.3 |
| Shared | 23.97 | 44.8 | 7.7 | 0.7 | 5.5 |
| Unique | 23.95 | 45.0 | 6.7 | 0.5 | 6.3 |
| Dense | 7.27 | 575.2 | 23.0 | 0.6 | 18.0 |
| Dense without thumbnail generation | 15.76 | 81.4 | 21.1 | 0.5 | 11.0 |

| Scene | Encode ms | Decode ms | File MiB | JS heap growth MiB | Canvas estimate MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | 1.7 | 3.0 | 0.08 | 0.16 | 103.38 |
| Shared | 2.0 | 4.0 | 0.10 | 0.18 | 71.74 |
| Unique | 158.2 | 101.3 | 11.33 | 9.75 | 103.38 |
| Dense | 326.4 | 215.1 | 27.18 | 23.12 | 103.38 |
| Dense without thumbnail generation | 360.4 | 227.2 | 27.18 | 23.10 | 102.83 |

## Phase 1 findings (historical)

1. **Timeline and rendering.** Dense playback varied from 6.38 to 7.97 changes/s in the three standard trials. The thumbnail control more than doubled the median but still missed 24. The timeline requests full-size rasters for 160 by 90 previews. Test deferring new thumbnail work during playback and restoring it on stop, then measure frame replay separately. Keep the active frame visible. Do not treat the control as a shipped speedup.
2. **Project files.** The unique and shared cases have the same visible stroke counts. Shared assets keep encoding inexpensive. Profile JSON serialization and validation before changing formats or adding a worker.
3. **Paint Bucket.** A full-surface fill took 75.1 ms, rising to 101.2 ms with Close gaps. Measure smaller bounded regions before generalizing.
4. **Stroke boundaries and memory.** Starting and committing dense strokes cost more than submitting ongoing moves. Profile layer preparation and thumbnail refresh at release. Each full-resolution RGBA surface accounts for about 7.91 MiB. Check actual device memory under pressure before increasing the five-frame cache.

The separate legacy smoke test in `scripts/benchmark.mjs` measured median refresh of 9 ms, preparation of 0.89 ms and cached paint submission of 0.02 ms at both 1440 by 900 and 1133 by 744. It does not exercise continuous playback.
