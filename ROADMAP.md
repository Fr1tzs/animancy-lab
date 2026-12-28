# Studio development board

This board tracks the December 27 protocol through Phase 5. See [FEATURES.md](FEATURES.md) for what works in the released app. A phase needs passing automated checks before work on the next begins. Record real hardware checks separately.

| Phase | Work | Acceptance check | State |
| --- | --- | --- | --- |
| 0 | Shared repository, builds, license inventory, viewport, pen input, layers, history and recovery | Draw with pressure, undo, redo, save, reopen and compare the drawing | Automated checks complete, hardware pending |
| 1 | Drawing tools, layers, fills, editable artwork, selection and animated stamps | Finish an illustration and verify undo, responsiveness and reopening | Automated checks complete |
| 2 | Context controls, palette, guides, project commands, PSD and compositing | Switch tools without losing settings | Automated checks complete |
| 3 | Scenes, timing, keys, camera, sound and output | Export a ten-second short with sound | Automated checks complete |
| 4 | Drawing plane, camera, lighting, object handles and articulated pose doll | Pose a character in the viewport, play and export the scene | Automated checks complete, tablet timing pending |
| 5 | Effects, references, sticker and sound libraries, boards, flipbook, brushes and replay | Check each extra with saving, undo and export | Automated checks complete, device checks pending |

## Engineering decisions

Keep the web interface, strict TypeScript and Canvas 2D. Put maths, pixel operations and document edits in small modules with explicit inputs and results. Keep DOM events, device access and browser storage outside these modules. Test their results with fixed examples so a future implementation in another language can run the same tests. Benchmark before replacing a module.

The GitHub Pages workflow installs the locked development dependencies and runs type checks, unit tests and a production build. The initial package lock contains 95 development entries (90 MIT, two Apache-2.0, two ISC and one BSD-3-Clause), with no third-party runtime packages. Recheck the inventory when changing dependencies. Keep source and license records for third-party assets. The supplied studio artwork is project material and this inventory does not grant redistribution rights.

## Hardware checks

- With a pressure-sensitive Pencil or USB pen, draw lightly then firmly in Pen and touch. Check the range changes and tilt reacts when leaning the pen. Verify a real stroke at two angles, undo, redo, save and reopen.
- Repeat in a rotated canvas, with a resting palm and with pen-only drawing enabled. Verify Round and mouse drawing keep their usual shape.
- Check portrait and landscape in Safari on iPad mini, 11-inch and 13-inch models. Verify tool access, grip dragging and responsiveness on a populated drawing. Browser simulation cannot establish hardware feel or palm rejection.

- On a physical tablet, record a short voice clip with microphone permission. Verify timing in preview and a downloaded MP4. Check local video import, seeking, tracing and Files downloads. Verify the alpha MOV in an editor that supports PNG video.
- From the right toolbar, drag an object, pose the doll and return to Brush. Draw on an angled World plane, then animate the doll and camera. Compare low and full detail playback, brush lag, shadows and alignment with the Pencil. Check room visibility in Guide only and Final exports.
- On a large real project, verify recovery after closing Safari, memory use while scrubbing, and that the largest available output completes. Keep an editable backup first.
