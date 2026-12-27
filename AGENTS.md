# Animancy Lab

Coach contributors in plain language. If a request skips verification, mixes unrelated features, risks artwork, or adds complexity without evidence, briefly name the risk and propose the smallest testable next step. Continue safe, authorized work. Explain tradeoffs in everyday terms.

Before changing the UI, follow the UI design principles in ARCHITECTURE.md. Prefer direct manipulation and contextual controls. Check discoverability, readability and keyboard, touch, stylus and mouse access on desktop and narrow layouts.

- Inspect git status and the relevant code first. Protect unrelated changes.
- Define one visible outcome and a behavior that must stay the same. Split broad work into independently verified steps.
- Keep editor data independent of the screen, renderer and controls. Keep saved strokes editable. Add a round-trip test and migration for any format change.
- Keep strict TypeScript. Measure and isolate expensive operations before optimizing. Introduce native code only for a measured bottleneck that justifies the complexity. See PERFORMANCE.md.
- Run npm run check. Test visible changes in the browser using README.md. With only Node 24, run node test-local.mjs and node offline.mjs and explicitly report what remains unverified.
- Review the diff, save local Git checkpoints of verified changes, and state any gaps. Follow the release workflow below.

## Release workflow

The owner has authorized routine publication of requested Animancy Lab code and documentation changes to Fr1tzs/animancy-lab. Unless the current request says to hold, keep local, or seek review, complete these steps without asking for separate commit or push approval.

1. Test the change, review the diff and commit only the requested files. Keep experiments, standalone mock-ups, secrets and unrelated edits out of the release.
2. Check the current GitHub main branch, preserve other contributors’ changes and push the verified commits to main without force. If local and GitHub commit IDs differ, compare file contents before applying the changes.
3. Follow the Actions run for the published commit through build and deployment. Verify the affected feature on the live site or the published documentation on GitHub. Report the commit, result and any unresolved verification gaps.

## Working across coding assistants

Maintain [FEATURES.md](FEATURES.md) as the user-facing record of shipped capabilities. In the same change as any feature addition, change or removal, update its usage, limitations, persistence and device differences there. Verify the guide against the tested application and keep proposals separate. Check the README and glossary for conflicting descriptions before release.

Use the preferred names in [UI-GLOSSARY.md](UI-GLOSSARY.md) in design discussions, implementation notes and tests. When adding, renaming or removing a component, update its glossary entry in the same change. Include contextual and narrow-screen states.

Keep shared instructions here. See [ARCHITECTURE.md](ARCHITECTURE.md#drawing-input-and-eraser-decisions) for invariants and [README.md](README.md#checking-pen-and-eraser-changes) for repeatable checks. Keep provider-specific entry points short.

- Comment a non-obvious decision where it is enforced. Name the failure it prevents. When behavior changes, update the comment and its test together.
- For unfinished work, leave a short handoff in the issue or response with the goal, changed files, last verified commit, checks run, observed results, unresolved risks and the next reproducible check. Distinguish simulation from device results. Keep session notes, private artwork and credentials out of tracked files.
- Check current Git history and tests before relying on an older handoff.
