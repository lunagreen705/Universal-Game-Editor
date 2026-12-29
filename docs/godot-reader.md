# Godot 4.8 native reader (optional export)

The Godot reader is a presentation-only wrapper over the existing `UGEGodotTimedAudio` export, not a replacement for it. Browser global `UGEGodotReader` (load after GodotTimedAudio), CommonJS `require('./src/godot-reader.js')`.

- `neededMedia(project)` and `preflight(project,{media})` delegate unchanged to the existing timed audiovisual adapter; same explicit approved media contract and limitations. Text-only projects use an empty media list.
- `compile(project,{media})` returns the native project file map; open `project.godot` in Godot 4.8. Adds only a fixed `reader_main.gd` child and changes generated scene entry script, README and revision prefix.
- `buildGraph(project,{media})` returns the exact same narrative, stage, frame and audio command graph as the timed-audio adapter, except the distinct `reader1-` revision namespace. Earlier export modes and saves remain untouched.

## Player controls

- **閱讀紀錄 (F2)** opens/closes a scrollable plain-text backlog of the current route's visible pages, including the currently displayed page. It records scene title, visible speaker and dialogue projection in route order. It does not expose raw variables, interaction states, unvisited choices or other branch text. Repeated visits to one page appear as distinct reads. Closing via Escape is also supported.
- Route rollback truncates the backlog; loading an exact route rebuilds it; restart resets it. Only the most recent 100 page visits and at most 24,000 rendered characters (including conservative separator allowance) are retained for display. A longer single visible page is truncated in the backlog with an ellipsis; the actual story text is not truncated. Text is plain Godot Label content, never BBCode or interpreted source.
- **A− / A+ / 預設字體** changes dialogue, speaker, choice and backlog reading font size. Font range 16–36 px, reset 20 px. Choice controls remain native focusable Buttons. Preference is session-only and independent of the narrative route.
- **N** manually advances a page or continue state only if its single empty-action edge is valid. It does not choose options, advance ended states, or advance while backlog is open. Keyboard shortcuts are ignored in editable text fields; repeated/modified shortcuts are ignored. To select a choice, explicitly focus its native button (e.g. Tab navigation) and press Enter/Space, or click it. Reader adds no auto-choice, auto-advance, or typewriter pacing.
- Backlog is an on-demand panel, not a modal gameplay pause. Existing timed visual/audio playback continues while reading history; opening/closing it and changing font do not call narrative or audio transitions. Existing explicit choice buttons, save/load/restart, table and interaction panels and timed playback controls remain available.

## Tests

```sh
node --test tests/godot-reader.test.cjs
python tests/godot_reader_native.py
```

The Node fixture compares every parent output file and exact graph (apart from revision/entry/readme), checks deterministic output and inherited invalid media refusal. The Python harness generates the real reader project and runs the actual Godot 4.8 engine. It sends native keyboard events through Godot input dispatch, checks F2/Escape/N, actual focus and explicit Enter choice, literal text, no automatic choice and no unvisited branch disclosure, font limits and native control styles, exact rollback/save/load/restart route backlog, 100-page cap, 24k-character truncation on a genuinely visited long page. Passed locally with Godot 4.8.stable.official. This remains an isolated optional export; not a claim of full UI design customization, persistent accessibility settings, localization, or a native editor.
