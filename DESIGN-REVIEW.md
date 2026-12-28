# Studio design review

## Five perspectives

| Perspective | Recommendations and reasons |
| --- | --- |
| 1. First-time artist | Name tools where space allows so unfamiliar icons make sense. Show a short action hint when a tool is selected so beginners know what to do next. |
| 2. Animator | Keep shortcuts and direct dragging to reduce repeated taps. Preserve established timing when opening a file so existing work still plays as intended. |
| 3. Tablet designer | Put tools in two columns so the common choices fit at a usable size. Show only the active tool's settings to leave the canvas steady when changing tools. |
| 4. Artwork preservation | Keep sketches on a separate layer so erasing roughs leaves ink intact. Hide the sketch layer with its eye before exporting. Check reopened files for both saved visibility and artwork. |
| 5. Performance engineer | Keep costly maths separate from controls so it can move to another language. Reuse unchanged drawings and measure demanding cases to avoid slowing down ordinary pen strokes. |

## Where the proposals conflict

The first-time artist challenges the tablet designer's reliance on icons. The tablet designer points out that long labels can shrink the drawing area. Use short names and a concise action hint. Keep labels reachable on small screens. The animator wants fewer taps, but shortcuts alone exclude touch users. Provide buttons for the same actions.

The preservation reviewer challenges the engineer's reuse of drawings because an edit could leak into another frame. Share immutable content and test independent edits. Keeping every version indefinitely would exhaust tablet memory, so retain the history budget. The engineer's benchmarks cannot reveal how a real stylus feels. Track physical checks separately.

## Decisions

Use the supplied artwork, two drawing columns and contextual top controls. Keep 2D drawing as the starting point. Label the four 3D tools on the right so a beginner can find them immediately. Show the selected prop or doll on entry and let artists drag it in the canvas. Keep sliders under Fine adjustments. Choosing Brush returns to drawing. Check keyboard, touch, file preservation and frame timing at phase boundaries.

## Checks against the finished workspace

The novice and tablet reviews agreed that finding a tool should take one choice after opening its menu. Put less frequent tools under Studio, index them by name in Tools & help, and keep drawing controls above the page. The animator's preference for instant access wins for drawing, playback and onion skin. The tradeoff is an extra tap for brushes made in Studio. Presets can still be recalled without replacing existing artwork.

The preservation and performance reviews agreed on using immutable saved marks for replay. A video recording would preserve drawing pauses, but would add storage and work during pen input. Rebuilding the current drawing in layer order lets older projects replay too. The panel describes that order before the artist commits a scene. The hardware checklist remains open because simulated pointer events cannot establish drawing comfort.
