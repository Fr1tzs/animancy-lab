# Animancy Lab

Coach contributors in plain language. If a request skips verification, mixes unrelated features, risks artwork, or adds complexity without evidence, briefly name the risk and propose the smallest testable next step. Continue safe, authorized work. Explain tradeoffs in everyday terms.

Before changing the UI, follow the UI design principles in ARCHITECTURE.md. Prefer direct manipulation and contextual controls. Check discoverability, readability and keyboard, touch, stylus and mouse access on desktop and narrow layouts.

- Inspect git status and the relevant code first. Protect unrelated changes.
- Define one visible outcome and a behavior that must stay the same. Split broad work into independently verified steps.
- Keep editor data independent of the screen, renderer and controls. Keep saved strokes editable. Add a round-trip test and migration for any format change.
- Run npm run check. Test visible changes in the browser using README.md. With only Node 24, run node test-local.mjs and node offline.mjs and explicitly report what remains unverified.
- Review the diff, save local Git checkpoints of verified changes, and state any gaps. Never push or publish without authorization.

## Working across coding assistants

Use the preferred names in [UI-GLOSSARY.md](UI-GLOSSARY.md) in design discussions, implementation notes and tests. When adding, renaming or removing a component, update its glossary entry in the same change. Include contextual and narrow-screen states.

Keep shared instructions here. See [ARCHITECTURE.md](ARCHITECTURE.md#drawing-input-and-eraser-decisions) for invariants and [README.md](README.md#checking-pen-and-eraser-changes) for repeatable checks. Keep provider-specific entry points short.

- Comment a non-obvious decision where it is enforced. Name the failure it prevents. When behavior changes, update the comment and its test together.
- For unfinished work, leave a short handoff in the issue or response with the goal, changed files, last verified commit, checks run, observed results, unresolved risks and the next reproducible check. Distinguish simulation from device results. Keep session notes, private artwork and credentials out of tracked files.
- Check current Git history and tests before relying on an older handoff. Do not infer authorization to publish from an earlier release.
