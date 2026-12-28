# Animancy Lab UI glossary

Use the **preferred name** in design notes, bug reports and development requests. Add the region if the name could be ambiguous. The last column is for finding the matching code. Labels omit trailing punctuation and may shorten on smaller screens.

> “In the **color toolbar**, enlarge the **active color swatch**. Keep the **palette icon button** and the **preset swatches** the same size.”

[Menus](#title-bar-and-menus) · [Colors](#color-toolbar) · [Color picker](#color-picker-dialog) · [Tool options](#tool-options-and-project-actions) · [Toolbox](#left-toolbox) · [3D Set](#3d-set) · [Canvas](#canvas-and-status-bar) · [Timeline](#animation-timeline) · [Onion skin](#onion-skin) · [Pen](#pen-and-touch-dialog) · [Files](#saving-and-recovery)

## Naming basics

| Term | How we use it |
| --- | --- |
| Component | Any identifiable piece of the interface, from one swatch to the timeline. |
| Control | An interactive component. A readout displays information. |
| Icon / button | The icon is the illustration. The button includes its label, border and whole clickable or tappable area, called the hit target. |
| Toolbar / panel | A toolbar groups related controls. A panel is a region devoted to a task, such as managing layers. |
| Menu / command | A menu lists actions. A command is one action. Use **File → Save project** for a menu path and **Save project button** for the toolbar control. |
| Context menu / dialog | A context menu offers choices beside the active tool. A dialog opens a separate task window over the editor. |
| Toggle / checkbox / dropdown | A toggle changes an on/off state. A checkbox shows a check mark. A dropdown chooses one item from a list. |
| Slider / track / thumb | A slider adjusts a value. The track is its path and the thumb is the part you drag. A meter displays a measurement. |
| Tooltip / hint | A tooltip appears on hover. A hint explains an action within the interface. |
| Divider / placeholder | A divider separates groups. A placeholder reserves space for a future control. |
| Selected / focused / disabled | Selected means active or chosen. Focused means ready for keyboard input. Disabled means currently unavailable. |

## Title bar and menus

Start in [index.html](index.html) and [menus.ts](src/menus.ts). The menu bar opens a list below each menu button. A shortcut label shows the keyboard equivalent and a separator divides groups.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Title bar | Rainbow logo and wordmark beside the color controls. Compact widths hide the wordmark. | `.titlebar` |
| App title | Animancy Lab Studios | `.titlebar strong` |
| Project name | Untitled or the loaded file name | `#documentName` |
| Project status message | Unsaved changes, save feedback or errors | `#status` |
| Menu bar | File, Edit, View, Animation and Colors | `#menus` |
| File menu | New project, Open project, Save project, Recover project, Export current frame as PNG | `#commands-File` |
| Edit menu | Undo, Redo, Copy selection, Delete selection, Paste, Deselect | `#commands-Edit` |
| View menu | Pen and touch, Zoom in, Zoom out, Reset view, Rotate view 15° | `#commands-View` |
| Rotate view command | Turn the view by 15° without changing the drawing | `#rotate` |
| Animation menu | Play / Stop, Toggle onion skin, Add frame, Duplicate frame, Delete frame, Add layer, Delete selected layer | `#commands-Animation` |
| Colors menu | Edit colors | `#commands-Colors` |
| Menu command, shortcut label and separator | Action row, key combination and dividing line | `#menus div button`, `kbd`, `hr` |

The **main toolbar** (`.toolbar`) sits above the menu bar. It contains the color toolbar, tool options and project actions.

## Color toolbar

See [colors.ts](src/colors.ts) and [colors.css](ui/colors.css).

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Color toolbar | Entire group at the left of the main toolbar | `#colors` |
| Palette icon button | Clickable painter’s palette that opens Edit colors | `#paletteIcon` |
| Active color swatch | Large circle showing the current brush color. Opens Edit colors. | `#palette .ink-current` |
| Color palette | 12 preset colors in two rows | `.ink-grid` |
| Preset swatch | One color button in the grid. Choosing it activates Brush. | `.ink-grid .ink-swatch` |
| Selected preset swatch | Marked preset matching the active color. A custom color may have no match. | `.ink-grid [aria-pressed=true]` |

## Color picker dialog

**Edit colors** is the title (`#inkTitle`) of the color picker dialog (`#colorDialog`). The palette icon button, active color swatch and Colors → Edit colors command all open this same dialog.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Color field and selection marker | Square for saturation and brightness and the marker showing the chosen point | `.ink-plane`, `.ink-plane i` |
| Hue slider | Vertical rainbow strip and draggable thumb | `.ink-hue input` |
| Hue, saturation and brightness fields | Three number inputs, in degrees and percentages | `.ink-values input` |
| Hex field | Six-digit color code | `.ink-hex` |
| Current color preview | Color in use before editing | `.ink-old` |
| New color preview | Proposed color awaiting confirmation | `.ink-new` |
| Saved colors | Custom swatches kept in this browser. Select one to preview it. | `.ink-saved` |
| Save color / Remove | Store the New color or remove its saved swatch. These changes survive Cancel. | `#saveColor`, `#removeColor` |
| Recent colors row and recent swatches | Up to ten colors from this session, visible once available | `.ink-recent`, `.ink-recent .ink-swatch` |
| OK button / Cancel button | Apply the proposed color or discard the dialog edits | `.ink-actions button` |

## Tool options and project actions

See [main.ts](src/main.ts) and [workspace.css](ui/workspace.css). The **tool options** area (`.tool-options`) changes with the selected tool.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Size slider and size readout | Base size in pixels, remembered separately for Round, Ink, Marker and Pixel eraser | `#size`, `#px` |
| Opacity slider and opacity readout | Strength in percent, remembered separately for Round, Ink, Marker and Pixel eraser | `#opacity`, `#pct` |
| Paint Bucket settings | Replace Size and Opacity while Bucket is selected. On compact screens the toggles sit below Tolerance. | `#bucketOptions` |
| Tolerance slider and readout | How closely connected pixels must match the tapped color and opacity | `#tolerance`, `#toleranceValue` |
| Close gaps toggle | Bridge openings up to about four canvas pixels | `#gaps` |
| All visible toggle | Use visible layers as boundaries while painting on the active layer | `#visible` |
| Under ink toggle | Place fill behind existing marks on the active layer | `#under` |
| Selection toolbar | Contextual group shown with Select | `#selectionTools` |
| Selection mode buttons | Rectangle and Lasso share the top toolbar with the mask controls, which wrap on compact screens. The highlighted mode is remembered in this browser. | `#rectangle`, `#lasso` |
| Selection mask controls | Add and Subtract toggle how the next outline combines with the current one. Invert swaps inside and outside. | `#addArea`, `#subtractArea`, `#invertArea` |
| Selection actions | Transform, Copy, Paste, Delete and Deselect appear when relevant beside the menus, wrapping on phones. Deselect stays available when painting. | `#selectionActions` |
| Transform controls | Flip H, Flip V, Done and Cancel replace the shape controls during a preview. | `#flipX`, `#flipY`, `#applyArea`, `#cancelArea` |
| Transform handles | Square corners resize proportionally. The round handle rotates the artwork. | `#region [data-handle]` |
| Copy selection button | Copy the selected artwork on the active layer | `#copyArt` |
| Paste button | Place copied artwork on the active layer | `#pasteArt` |
| Deselect button | Clear the selection while keeping the artwork | `#clearBox` |
| Brush style | Round, Ink and Marker stroke icons beside Size and Opacity. Labels hide on narrow screens. The choice persists in this browser. | `#brushStyles` |
| Eraser mode buttons | Pixel and Object beside Size and Opacity when Eraser is selected. The highlighted mode is remembered in this browser. | `#erasers` |
| Pixel eraser mode | Erase parts of artwork, including pasted pixels | `#pixels` |
| Object eraser mode | Remove whole brush strokes on the active layer. One sweep is one undo. Size and Opacity are disabled. | `#objects` |
| Stabilizer shortcut | Wide-screen Brush control linked to Stroke stabilization in Pen and touch | `#brushSteady` |
| Project actions | Button group at the right of the main toolbar | `.project-actions` |
| Open project button | Document with green arrow. Opens the same file picker as File > Open project. | `#openFile` |
| Right toolbar | 3D tools above Undo and Redo | `.history-rail`, `#stageTabs` |
| Undo button / Redo button | Reverse or reapply an edit on the right toolbar | `#undo`, `#redo` |
| Save project button | Blue disk at the top right | `#save` |

## Left toolbox

The **toolbox grip** (`.tool-dock .panel-grip`) is the pale blue arrow tab straddling the right edge. Drag left to collapse or right to restore. Both grips remain visible on narrow screens and support tapping, clicking, Enter and Space.

See [toolbox.ts](src/toolbox.ts). The **left toolbox** (`aside`) contains the two-column **tool grid** (`#toolGrid`).

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Paint Bucket tool | Bucket (G) fills a connected area in the active color | `#bucket` |
| Brush tool | Draw a stroke in the active color | `#brush` |
| Eraser tool | Activate the last eraser mode and show its buttons in the main toolbar | `#erase` |
| Select tool | Create or move a rectangular or freehand selection | `#select` |
| Pan tool | Drag the view without moving the artwork | `#pan` |
| Zoom out button / Zoom in button | Minus and plus at the end of the timeline toolbar | `#less`, `#more` |
| Zoom slider | Zoom from 25% to 1000%. Compact widths keep the minus and plus buttons. | `#zoomRange` |
| Fit button | Toolbar percentage on wider screens. Reset zoom, pan and rotation. Same action as View → Reset view. | `#fit` |

## Canvas and status bar

See [canvas.css](ui/canvas.css) and [main.ts](src/main.ts).

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Workspace frame | Recessed border around the drawing area | `.workspace` |
| Viewport | Visible window onto the artwork, including the gray surround | `#desk` |
| Canvas | White drawing surface. Its edges define the exported frame. | `#paper` |
| Brush cursor / eraser cursor | Tip outline (round or angled) or fine-tip crosshairs for Brush and Pixel eraser | `#tip`, `#tip.fine` |
| Tool cursor | Crosshair for selecting or object erasing, move cursor over a selection, grab cursor for panning | `#paper` cursor |
| Selection marquee | Dashed outline (marching ants) around the active mask. Motion stops with reduced motion enabled. Lasso closes the freehand path on release. | `#region` |
| Move preview | Temporary artwork position while dragging the selection | `previewMove` in [render.ts](src/render.ts) |
| Status bar | Hidden in the studio layout, along with the four readouts below. | `.statusbar` |
| Tool hint | Current tool instructions or contextual feedback | `#hint` |
| Pointer coordinates | Current canvas position in pixels | `#coordinates` |
| Canvas dimensions | Current project size in pixels | `#resolution` |
| Zoom readout | Current zoom percentage | `#zoomStatus` |

Use **stroke** for one continuous mark and **selection** for the area enclosed by a rectangle, lasso or combined outline. A long press with finger drawing enabled can sample color with Brush. Call this the **color sampling gesture**.

## Animation timeline

The **timeline grip** (`.time-dock .panel-grip`) is centered above the timeline. Drag down to collapse the timeline and layers together or up to restore them. The arrow on each grip points toward the next action.

See [timeline.ts](src/timeline.ts) and [timeline.css](ui/timeline.css). The **animation timeline** (`#timeline`) includes the layers panel, timeline toolbar and filmstrip.

A **frame** is one timeline entry. A **layer** is a drawing level shared across frames. A **cel** is the artwork on one layer in one frame. A **tick** is one playback time step. At 12 FPS, a hold of 3 displays a frame for a quarter second.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Layers panel | Layers heading, controls and scrollable layer list | `.layer-heading`, `#layers` |
| Add layer button / Delete layer button | Plus and minus beside Layers. Deleting affects every frame. | `#addLayer`, `#removeLayer` |
| Layer row and layer name button | One row per layer. Select its name to make it active. | `#layers > div`, first button |
| Layer visibility toggle | Eye icon on a layer row | `#layers` last button per row |
| Timeline toolbar | Control strip above the drawings | `.strip` |
| Playback controls | Play and Onion skin group | `.transport` |
| Play / Stop button | Triangle changes to a square during playback | `#play` |
| Timing controls | FPS and Hold fields in the transport row | `.timing` |
| FPS field | Playback rate, 1–60 ticks per second | `#fps` |
| Hold field | Duration of the selected frame, 1–120 ticks | `#hold` |
| Frame counter | Current frame number and total frame count | `#position` |
| Frame order controls | Move frame left and Move frame right buttons reorder the current frame | `.frame-order`, `#left`, `#right` |
| Frame editing controls | Add, duplicate and delete icons | `.frame-edits` |
| Duplicate frame button | Copy the whole frame, including all layers | `#copy` |
| Delete frame button | Remove the current timeline entry | `#remove` |
| Add frame button | Plus inserts a blank drawing | `#blank` |
| Filmstrip | Horizontally scrollable row of frame buttons | `.filmstrip`, `#frames` |
| Frame button | Click or tap to select a frame. Hold and slide to scrub. | `#frames button` |
| Frame thumbnail | Small artwork preview inside a frame button | `#frames canvas` |
| Frame caption | Frame number and hold multiplier | `.frame-info` |
| Current frame highlight | Selected frame button. This highlight acts as the playhead during playback. | `#frames [aria-pressed=true]` |

## Onion skin

See [handles.ts](src/handles.ts) and [onion.ts](src/onion.ts). The range counts neighboring drawings, regardless of hold duration.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Onion skin toggle | Show or hide drawing guides | `#onion` |
| Onion skin rail | Overlay along the bottom of the filmstrip with the range controls | `.onion-rail` |
| Previous drawings handle | Purple draggable control and count for earlier drawings | `.onion-handle.before` |
| Next drawings handle | Coral draggable control and count for later drawings | `.onion-handle.after` |
| Onion skin range markers | Colored markings on included frame buttons | `[data-ghost]` |
| Onion skin guides | Faint earlier and later drawings on the canvas, hidden in playback and exports | `ghost` in [render.ts](src/render.ts) |

## Pen and touch dialog

Open **View → Pen and touch** (`#penOptions`). See [pen.ts](src/pen.ts) and [input.ts](src/input.ts).

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Pen and touch dialog | Settings window and title | `#penSettings`, `#penTitle` |
| Pen-only checkbox | Draw with pen only. One finger pans. | `#penOnly` |
| Pressure Sensitivity slider | Firm to Light. Adjusts how easily a pen reaches full width. | `#sensitivity` |
| Sensitivity readout | Slider setting from 0 to 100 | `#sensitivityValue` |
| Stroke stabilization dropdown | Off, Light, Normal or Strong | `#steady` |
| Pressure test pad | White area for a test stroke | `#penSample` |
| Pen tilt checkbox | Set Ink and Marker direction at pen contact | `#penTilt` |
| Tilt report | Horizontal and vertical pen angles on the test pad | `#tiltReport` |
| Pressure report | Input source, measured range and adjusted peak response | `#pressureReport` |
| Pressure meter | Bar showing the adjusted response | `#testPressure` |
| Gesture help | Text explaining pan, pinch, rotate, two-finger undo, three-finger redo and color sampling | `#penSettings form` |
| Done button | Close the dialog after adjusting preferences | `#penSettings button` |

## Saving and recovery

See [main.ts](src/main.ts) and [recovery.ts](src/recovery.ts). Use **save** for an editable file, **export** for a flattened image or animation and **recovery** for browser-local copies.

| Preferred name | What to look for | Code locator |
| --- | --- | --- |
| Open project command and file picker | File → Open project opens the device’s file chooser | `#open`, `#file` |
| Save project dialog | Format choices and title | `#saveMenu`, `#saveTitle` |
| Project summary | Dimensions, FPS and duration | `#summary` |
| Editable project button | Download a .animancy file with the timeline and layers | `#projectFile` |
| MP4 video button / Looping GIF button | Export the animation in the selected format | `#videoFile`, `#gifFile` |
| Export status message | Format guidance, rendering progress or error | `#exportInfo` |
| Cancel button | Close the save dialog or stop an active export | `#cancelSave` |
| New project command | Opens the New project dialog from File | `#newProject` |
| New project dialog | Canvas size selector, Cancel and Create. Same controls on narrow screens. | `#newCanvas`, `#canvasSize`, `#cancelNew`, `#createProject` |
| Export current frame as PNG command | File menu action for a single image | `#png` |
| Recover project command | File → Recover project | `#recover` |
| Recovery dialog | Recover project window and title | `#recovery`, `#recoveryTitle` |
| Recovery list and empty state | Available local revisions or a message when none exist | `#draftList` |
| Recovery revision button | Latest or Previous, with name, timestamp and drawing count | `#draftList` revision buttons |
| Remove recovery copies button | Remove these recovery copies, with confirmation | `#draftList` removal button |
| Continue without restoring button | Close the recovery dialog | `#recovery form button` |
| Recovery warning banner | Storage failure warning prompting an editable download | `#storageWarning` |
| Confirmation prompt / error alert | Browser messages for replacing work, deleting recovery copies, leaving with unsaved changes or failing to restore | `confirm`, `beforeunload`, `alert` |

## Keeping names consistent

Use the same name across desktop and tablet layouts, even when a label is shortened or hidden. If a control changes, update its row and any affected menu paths. Add a row for each new component, including those visible only in specific modes. Keep proposed tools in design notes until they ship.

## Drawing additions

| Preferred name | Action | Controls |
| --- | --- | --- |
| Blend | Pull pigment with a brush tip | #blend, #fxPreset, #fxStrength |
| Soft eraser | Feather an erased edge | #soft |
| Fill reference | Read another layer's boundaries | #referenceLayer |
| Eyedropper | Sample the drawing | #dropper |
| Text and Shapes | Set type, balloon, sides, paint or line width above the canvas | #text, #shapes, #artOptions |
| Stamp and Magic Stamp | Place static or animated designs | #stamp, #magicStamp |
| Warp, Line adjust and Cut | Visible with a selection | #reshapeOptions |
| Zoom tool | Magnify the view | #zoom |

At compact sizes the toolbox uses two icon columns. Choose a tool to see the action hint and its settings above the page.

## Studio controls

| Name | Where to find it |
| --- | --- |
| Tools & help | #help opens #studioHome with #findTool and favorite brushes |
| Brush mode and favorite | #inkMode and #favorite beside the brush presets |
| Named palette | #paletteList and #newPalette in Edit colors |
| Flip view and Drawing guides | #flipView and #guides under View |
| Layer settings | #editLayer or View → Layer settings opens #layerPanel with #clipBelow, #alphaLock and #layerBlend |
| Import Photoshop file | #importPsd under File |

Compact layouts group brush controls vertically and use the layers symbol in the timeline. Keyboard users can always reach search with F1 outside a dialog.

## Timing and output

| Name | Location |
| --- | --- |
| Timing and scene tabs | #timingMenu and #sceneTabs in the filmstrip heading |
| Frame tag, Split hold, Loop, Timeline zoom | #frameTag, #splitDrawing, #loopPlay, #stripZoom |
| Folder and layer lock | #folderName, #folderVisibility and #lockLayer in Layer settings |
| Camera and keys | #shotControls with #myView, #cameraView, #setKey, #autoKey and #motionCurve |
| Shift and trace | #traceControls offset onion skins in My View |
| Sound tracks | #audioPanel contains #soundRows, #importSound, #recordSound and #listenSound |
| PNG sequence and Transparent video | #sequenceFile and #transparentFile in Save project |

Small screens scroll scene tabs horizontally. Return to My View exits the camera preview even after closing the panel.

## 3D Set

The **right toolbar** opens the 3D tools. **Animation > 3D Set** and the **3D Set** timeline entry also open the panel. **Collapse** makes space. **Done** returns to flat editing.

| Preferred name | What it does | Code |
| --- | --- | --- |
| Objects | Show a prop. Drag it to move it or use the Turn, Size, Stretch and Depth handles. | `#stageObjects` |
| Pose | Show the mannequin. Drag its torso to move, its head to look around or empty space to orbit. | `#stageDoll` |
| Joint dots and Turn | Orange dots move wrists and ankles. Blue dots guide elbows and knees. Lines connect crowded dots to their joints. Turn rotates the body. | `#rigHandles`, `#rigLeaders` |
| Move / Depth | Drag across the screen or drag up to push away and down to pull closer. Shift-drag also moves in depth. Only shown while posing. | `#dragAcross`, `#dragDepth`, `#stageHint` |
| Frame doll | Center the doll in Pose or Camera. When focused, arrow keys orbit. Shift makes the steps smaller. | `#frameDoll` |
| Reset pose / Reset camera | Restore the starting doll pose or the original camera independently. | `#resetDoll`, `#resetCamera` |
| Camera | Drag anywhere in the view to orbit a visible doll. The look pad aims in place. The 2D camera has separate controls. | `#stageCamera`, `#stageFly` |
| Light | Set room color, lighting and shadows. | `#stageEnvironment` |
| Fine adjustments | Optional sliders for the selected prop or doll. | `#objectFine`, `#dollFine` |
| Draw on set | Return to drawing. The button changes to Pose in view, Orbit doll or Edit in view to resume editing. | `#stageDraw` |
| Drawing plane | Position all drawings and onion skins with Draw on, Depth and Snap. | `#stagePlane`, `#stageSnap` |
| Add key / Remove key | Record or remove the camera, prop and figure together on a drawing. | `#stageKey` |
| 3D output | Guide only excludes the room and models from export. Final includes them. | `#stageFinal` |

## Studio menu

**Studio** groups the extras in a single list, also indexed by **Tools & help**. The floating **Reference board** stays open for tracing. Its dock button changes sides. The other workspaces open one at a time and scroll on shorter screens.

| Name | Controls and purpose |
| --- | --- |
| Effects & line wobble | Layer preview, effect preset, strength, drawing range and Apply effect |
| Brush maker | Named preset, brush style, size, opacity, color, stroke preview, Replace stroke and Use brush |
| Reference board | Source list, video position and step controls, drawing count, opacity, Green screen, Threshold and Place for tracing |
| Sticker book | Grid of saved cutouts, save selection or layer artwork, place and remove |
| Soundboard | Listen, Add here, Save sound, Remove and Sound and recording |
| Storyboard | Drawing cards, notes, Earlier and Later, page controls, Add drawing, 50% artwork opacity and PNG export |
| GIF maker | First and last drawing, speed and export |
| Flipbook | Review page, scrubber, previous, next, play and Edit drawing |
| Process replay | Drawing preview, step slider, speed, Save GIF and Add as new scene |
