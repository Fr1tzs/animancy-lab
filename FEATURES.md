# Animancy Lab features

This guide covers the shipped browser editor. Use the [UI glossary](UI-GLOSSARY.md) for exact control names and the [README](README.md) for shortcuts, testing and setup.

## Start and save

- **File → New project** starts a blank 1920 × 1080, 1280 × 720 or 960 × 540 project. Choose the resolution before drawing. Save the current project first to keep its contents.
- **Open project** loads an editable project from your device. The document button in the top toolbar and Ctrl/Cmd+O also open files.
- **Save project** opens the save dialog. Choose an editable .animancy file to keep layers, strokes and timing. A successful browser download request still requires checking the downloaded file.
- **Export** a transparent current frame through File → Export current frame as PNG. For the whole animation, use Save project and select looping GIF or MP4 with optional sound. Both render visible layers on white at project resolution. MP4 requires H.264 encoding in the browser and AAC encoding when audio is present. GIF reduces colors and rounds timing. Guides and onion skins stay out of exports.
- **Recover project** offers up to two local revisions per session. Recovery saves after a short pause or periodically during ongoing edits. Copies are tied to the browser and website, can be cleared and do not sync. Keep downloaded project files as backups.

> **Opening an older project?** Sketches now use ordinary layers and keep their saved visibility. Visible sketches will appear in rendered exports. Click the eye beside a sketch layer to hide it before exporting. The editable project keeps the artwork either way.

## Draw and color

| Tool | What you can do |
| --- | --- |
| Brush (B) | Choose Round for a circular tip, Ink for a fine angled nib or Marker for a broad translucent tip. Every style remembers its size and opacity separately. The cursor previews tip width. |
| Eraser (E) | Pixel eraser removes portions of marks with its own size and opacity. Object eraser removes editable strokes, leaving unrelated artwork in place. The selected mode is remembered. |
| Paint Bucket (G) | Fill connected pixels. Tolerance changes the color match. Close gaps bridges small breaks. All visible uses other visible layers as boundaries. Under ink places color behind marks. The selected layer receives the fill. |
| Select (M) | Choose Rectangle or Lasso. The last mode is remembered. Drag to move the selection. Whole strokes remain editable. |
| Pan (H) | Drag the view without changing the artwork. Holding Space and dragging also pans. |

Use the rainbow ring or current color to open **Edit colors**. Choose a hue, drag in the color field, or enter HSV values or a hex code. Compare the preview with the original and choose OK to apply. Save color and Remove manage browser-local favorites. Cancel keeps palette changes but leaves the drawing color unchanged. Recent colors keep up to ten session choices. With finger drawing enabled, hold a finger on artwork with Brush selected to sample its color.

### Illustration tools

- **Blend (U)** pulls pigment across the active layer. Choose Round, Ink or Marker, size and strength. **Soft** in Eraser feathers the edge and remembers its own size and opacity. Pressure changes the tip width.
- **Eyedropper (I)** samples the visible drawing and returns to Brush. Bucket can take boundaries from a particular named layer while filling the active layer.
- **Text (T)** lets you type one line, choose a font, size and optional balloon, then tap the page. Tap the caption again and choose Apply to revise it. Raster transformations can flatten captions into pixels. Available typefaces depend on the device.
- **Shapes (S)** draws a line, rectangle, ellipse or regular polygon with 3–16 sides. Drag to set its bounds. Choose outline, fill or both.
- **Stamp (D)** places a star, heart or flower. Capture uses the selection or active layer. Change size and rotation above the drawing.
- **Magic Stamp (A)** spins or pulses a stamp. Import a project or a sequence of PNG, WebP or JPEG images (up to 48 images, 32 MB combined, scaled to 384 px). Adjust speed and loop through the timeline. The source stays in this tab. Placed pixels are saved on each affected frame. Magic Stamp extends the timeline if needed.
- **Zoom (Z)** zooms in on tap. Shift-click zooms out. The + and - keys also work.

## Select and edit

- Add to, subtract from or invert a selection. The brush, erasers and bucket respect the outline. Use Deselect or Escape to release it.
- Copy and paste artwork across layers and frames within the same tab. Delete clears selected artwork. Undo and redo are available on the right toolbar, in Edit and by keyboard.
- **Cut** (Ctrl/Cmd+X) copies and clears a selection. **Warp** pulls a local patch inside the outline. **Line adjust** bends just the editable line under your pointer. Tap the active option again to move normally.
- Transform moves, rotates, flips and proportionally scales selected artwork. Drag the corners to resize or the round handle to rotate. Done commits one edit. Cancel discards the preview. Artwork beyond the canvas is cropped when applied.

## Animate

- Add a blank frame with **+**, duplicate a drawing, reorder it with the arrows or delete it. Select thumbnails or use the left and right arrow keys. On touchscreens swipe the filmstrip to scroll or hold and slide to scrub.
- **FPS** controls playback ticks per second. **Hold** sets the active drawing's duration in ticks. At 12 FPS a hold of 3 lasts ¼ second. Play starts playback and Stop ends it.
- **Onion skin** shows earlier drawings in purple and later ones in coral. Drag the corresponding filmstrip handles to see up to ten drawings in either direction. Held drawings count once. Turn guides off for a clean view.
- **Layers** apply across all frames. Select a row to draw on it, toggle its eye to hide or show it, or use + and − to add and remove layers. Removing a layer affects every frame. Higher numbers render above lower ones.

## Pen, touch and workspace

Use **View → Pen and touch** to test pen pressure, adjust Pressure Sensitivity, set stroke stabilization and enable pen-only drawing. Pressure requires a compatible pen and browser. Pen-only mode lets one finger pan and helps prevent accidental marks. Wide layouts also show Stabilizer next to the brush settings.

Enable **Angle Ink and Marker using pen tilt** in Pen and touch to align the nib with your pen at the start of each stroke. Lean the pen in the test pad to check the sensor. Nearly upright pens, fingers and mice use the preset angle. Round stays circular. This choice stays in this browser. Saved strokes keep their original angle.

Pinch to zoom, twist to rotate the view, or move two fingers together to pan. Tap with two fingers to undo or three to redo. System gestures can interfere. The wheel and timeline zoom buttons also zoom. Wider layouts include a zoom slider. Select the toolbar zoom percentage or View → Reset view to restore the initial view.

Tap or drag the toolbox and timeline grips to collapse or restore those panels. Layout preferences stay in this browser. Project limits are 24 layers, 1,000 drawings and up to 80 history steps within a memory budget. Large projects may reach device limits sooner.

## Finding tools and setting up a drawing

- **Tools & help** (F1 or ?) is the home for search, shortcuts, action hints and favorite brushes. Type a tool name or an action and choose the result. Use Save project before replacing artwork.
- **Brush** has a stroke preview on its preset buttons. Normal draws over existing paint. Behind draws underneath. Each tip remembers its mode. The star saves one favorite per tip, including size, opacity, mode and stabilization, in this browser. Choose it in Tools & help.
- **Edit colors** supports named palettes and remembers the selected palette locally. The original saved colors remain in Favorites.
- **View** offers a horizontal flip and rotation of the workspace. Reset view restores normal orientation. Drawing guides provides a grid, one-point perspective and symmetry. Symmetry copies Brush strokes on release across the selected axes. Guides stay out of exports. These preferences are local.
- **Layers** opens settings for the selected layer. Multiply, Screen and Overlay change color interaction. Clip to layer below uses the immediate lower layer's opacity, including its visibility. Lock transparency recolors existing pixels while preserving their coverage. Unlock before erasing or moving. A stamp or caption preview may extend beyond the lock until release. These layer choices travel with the project.
- **File → Import Photoshop file** opens 8-bit RGB PSDs up to 64 MiB, 16 megapixels and 8,192 pixels per side. Simple raw and PackBits raster layers retain names and visibility with baked opacity. Complex documents need a compatible merged image and open flattened. Art is centered or reduced to fit a supported canvas. Save a separate editable Animancy copy.

## Timing, camera and sound

- New projects start at **24 FPS** with a hold of one tick. Opened projects retain their timing. Use Hold 2 for twos. **Timing** controls playback looping and filmstrip zoom independently of the canvas. Add a frame tag or split a hold of at least two ticks into two drawings with the same total time. New scene adds a blank drawing at the end. Tap scene tabs to jump to each first drawing. Play previews from the current drawing through the timeline. Arrow keys flip between drawings.
- Open **Layers** to lock a layer or give several layers the same folder name. Hide or show a folder together. The flat list retains its drawing order. Undo restores layer and timing edits.
- **Animation → Camera and keys** shows the shot frame in My View. Add key or enable Auto-key, then adjust position, rotation and zoom. The curve shapes acceleration and deceleration to the next key in that scene. Camera changes are sampled on each drawing, including its hold. Use Shot Camera to check playback framing. Return to My View to draw. Shift and trace offsets the onion overlay only.
- **Animation → Sound and recording** imports local audio or records a voice after microphone permission. Each of up to four rows supports start time, volume and fades. Clips start at the selected drawing. The editor stores mono audio in the project. Allow up to 30 seconds and 12 MB per clip, and two minutes total timeline duration for mixing. Preview and MP4 share the mix. Browser codec and microphone availability vary.
- Save project also offers a transparent **PNG sequence** in a ZIP with one file per tick, or silent **QuickTime MOV** with a PNG track that retains alpha and exact holds. Both are capped at 256 MiB. ZIP allows 10,000 entries. Some players cannot display alpha. GIF is silent. Scene tags, camera keys and audio are saved with the editable project. Loop and filmstrip zoom are browser preferences.

## Drawing in a room

Choose **Pose** on the right toolbar to show the mannequin. Try reaching toward the camera, then drag empty space to see the pose from the side.

1. **Move** a wrist or ankle by dragging an orange dot. The arm or leg bends to reach it. Drag a blue dot to guide an elbow or knee. Drag the torso to move the whole doll.
2. Choose **Depth** and drag a dot or the torso up to push it away from you, down to pull it closer. Choose **Move** again to drag across the screen. With a keyboard, hold **Shift** while starting a drag for temporary depth control.
3. Drag **Turn** above the head to rotate the body. Drag the head itself to look left, right, up or down.
4. Drag empty space to **orbit** all the way around the doll. Drag vertically to look from above or below, up to 80 degrees either way. **Frame doll** centers it from the current angle. With that button focused, arrow keys orbit in 10-degree steps, or 1 degree with **Shift**.

These gestures work with a pointer, including a mouse or pen. When two dots overlap, short lines show their actual joints. The doll has fixed limb lengths. Fingers and the spine have no individual controls. **Reset pose** restores the doll's starting position, limbs and gaze. **Reset camera** restores the original view. Each drag is one undo step.

- **Objects** adds a box if the room has no prop. Drag the prop to move it. Drag **Turn** to rotate, **Size** to resize, **Stretch** to change its height or **Depth** to move it closer or farther away. **Reset object** restores the starting position, rotation and proportions. **Fine adjustments** provides optional sliders for both Objects and Pose.
- Choose **Model** to switch between a box, a pyramid and one imported OBJ. To import, confirm your rights and choose a geometry-only file up to 2 MiB with at most 4,096 vertices and 4,096 faces. The project saves the geometry, name and license choice. Check any credit requirements.
- Choose **Camera** on the right with the doll visible to orbit by dragging anywhere in the view. Drag the look pad to aim the camera in place. Focus the look pad to move with WASD and Q/E, or use the position and angle sliders on touch screens. The whole drawing and its onion skins share one invisible plane. Camera faces you by default, World stays in the room and Object follows the prop. Depth moves the plane and Snap rounds depth to quarter units. Object placement keeps the paper flat.
- **Light** changes the room color, brightness and drawing shadows. Choose **Guide only** to export projected artwork by itself or **Final** to include the room and visible models. The editable file keeps the set either way. Drawings appear in front of the set. Overlapping models can show imperfect depth ordering.
- Choose **Add key**, advance to another drawing and adjust the pose or camera. Keys group the camera, figure and prop, with adjustable easing within a scene. Keyed orbits follow the shorter arc. For a full turn, add intermediate keys less than 180 degrees apart. Editable projects retain poses, camera positions and keys. Older poses open with their original bends. Play previews the result. **Low detail** simplifies previews on slower devices. While dragging, some details and projected ink shadows temporarily drop out. They return on release. Export always uses full detail.

Choose **Brush** on the left or **Draw on set** to draw over the model. Use Brush or Pixel eraser in the room. **Collapse** frees space. **Done** returns to flat editing. Reopen the set from the right toolbar, **Animation > 3D Set** or the **3D Set** timeline entry. Undo can restore a removed set.

## Studio extras

Open **Studio** or search **Tools & help** by name. Edits use the usual Undo and Redo controls. Save an editable project to keep the changes. Previewing or exporting a copy leaves the drawing unchanged.

| Tool | How to use it | What stays in the project |
| --- | --- | --- |
| Effects & line wobble | Preview Prism, Warm film, Grayscale or Line wobble, choose strength and apply to one drawing or the whole active layer. | Apply changes the art directly. Wobble bends editable strokes. Holds stay still. Undo removes the edit. There is no separate effects stack. |
| Brush maker | Pick Round, Ink or Marker, adjust size, opacity and color and save a named preset. Use brush draws new marks. Preview a numbered stroke and choose Replace stroke to change existing ink. | Up to 24 presets. Replacing keeps the path, pressure and clipping. Erasers and pasted pixels cannot be swapped. |
| Reference board | Add up to 12 local images or videos. Dock the board to either side. Pause a video, choose a starting frame and number of drawings. Adjust Opacity or Green screen and Threshold, then choose Place for tracing. | Placed stills become a locked lower layer. Draw above it and hide its eye before exporting clean ink. Source files remain in the tab only. Video sound is separate. One placement samples up to 24 drawings or 64 MiB at project timing, including holds. Browser video support varies. |
| Sticker book | Select part of the current layer, or leave the selection empty to save the layer artwork. Save, then tap a sticker to place a copy. Drag or transform it. | Up to 12 trimmed pixel cutouts totaling four megapixels. Removing a sticker leaves placed copies intact. |
| Soundboard | Listen to Click, Pop and Whoosh. Use Sound and recording to bring in a voice or local sound, then Save sound. Choose Add here on the drawing where it should start. | Four saved clips in addition to the built-in cues. Each placed sound uses a regular audio track and plays in MP4. Library removal leaves existing tracks intact. |
| Storyboard | Add, reorder or tap drawings to edit them. Type up to 180 characters of action or dialogue per drawing. | Notes follow drawings. Export up to six panels per PNG, with multiple pages in a ZIP. The default 50% artwork opacity leaves notes fully legible. Turn it off for full opacity. |
| GIF maker | Pick the first and last drawing and choose 25% to 200% speed. | The silent GIF uses the selected range and original camera poses. Export settings leave the source timing intact. |
| Flipbook | Swipe, tap either side, use arrow keys, scrub or play. Edit drawing returns to the selected page. | A silent review of existing drawings. Manual page turns skip repeated hold ticks. |
| Process replay | Play or scrub the current drawing at 2, 6 or 12 steps per second. Save a GIF or add a separate scene at the end. | Reconstructs visible marks from the bottom layer up in drawing order. It groups dense drawings into at most 120 steps and omits discarded edits and real-time pauses. Adding a scene keeps the source drawing and can be undone. |

Storyboard, GIF maker and replay follow layer visibility. A replay added as a scene uses the project's frame rate.
