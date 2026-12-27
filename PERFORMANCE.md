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

- Every drawing is 1920 by 1080. Each stroke has 12 points and 80% opacity. The light scene has 12 drawings with eight strokes each. The shared and unique scenes have 120 frames, four layers and 30 strokes per layer. Shared reuses the same four cels across all frames. Dense has 48 unique drawings with four layers of 180 strokes each.
- The last control disables thumbnail generation only in the benchmark copy of the dense scene. The editor still scrolls and updates the timeline. Collapsing the panel alone does not guarantee thumbnail work stops.
- Playback counts observed playhead changes during a two-second run at 24 fps, not physical display swaps. The frame budget is 41.7 ms. The gap metric is the 95th percentile between observed changes. A missed frame may cause the playhead to jump.
- Raster time measures synchronous calls across ten reverse frame requests. Repeated cel references can hit the cache. Cached paint measures submission for the same frame. Neither waits for the GPU to finish.
- Drawing uses three mouse strokes with 24 moves each, with onion skin enabled. Time starts at pointer event dispatch and ends when the last canvas draw call for that preview returns. Move p95 uses the earliest move in each rendered batch. Release measures the synchronous commit handler. These exclude input queues, digitizer lag, screen presentation and deferred recovery writes. Verify Apple Pencil latency on real hardware.
- Heap growth compares Chrome's used JavaScript heap after forced garbage collection before and after loading. Canvas MiB estimates four bytes per pixel for the drawing surface, composition buffers, cached and spare frames, and attached thumbnails. These separate measures do not capture peak process memory, GPU copies or actual resident memory.
- Encoding creates an editable project Blob. Decoding reads and validates it. Neither includes file picker time or disk I/O. Refresh excludes deferred thumbnails. The bucket test fills a transparent 1080p surface with and without Close gaps, excluding canvas readback and history.

## Baseline from December 27, 2026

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

## Where to investigate next

1. **Timeline and rendering.** Dense playback varied from 6.38 to 7.97 changes/s in the three standard trials. The thumbnail control more than doubled the median but still missed 24. The timeline requests full-size rasters for 160 by 90 previews. Test deferring new thumbnail work during playback and restoring it on stop, then measure frame replay separately. Keep the active frame visible. Do not treat the control as a shipped speedup.
2. **Project files.** The unique and shared cases have the same visible stroke counts. Shared assets keep encoding inexpensive. Profile JSON serialization and validation before changing formats or adding a worker.
3. **Paint Bucket.** A full-surface fill took 75.1 ms, rising to 101.2 ms with Close gaps. Measure smaller bounded regions before generalizing.
4. **Stroke boundaries and memory.** Starting and committing dense strokes cost more than submitting ongoing moves. Profile layer preparation and thumbnail refresh at release. Each full-resolution RGBA surface accounts for about 7.91 MiB. Check actual device memory under pressure before increasing the five-frame cache.

The separate legacy smoke test in `scripts/benchmark.mjs` measured median refresh of 9 ms, preparation of 0.89 ms and cached paint submission of 0.02 ms at both 1440 by 900 and 1133 by 744. It does not exercise continuous playback.
