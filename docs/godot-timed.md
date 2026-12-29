# Godot 4.8 timed visual export (optional adapter)

`src/godot-timed.js` is independent of the static Godot AV adapter; the static export retains its previous behavior. Browser global `UGEGodotTimed`, CommonJS `require('./src/godot-timed.js')`.

- `neededMedia(project)`: sorted referenced media IDs.
- `preflight(project, {media})`: validation errors and explicit limitations; media list is the same as static Godot AV (`{id,mime,bytes: Uint8Array|ArrayBuffer}`). No path reads or network by the adapter.
- `compile(project,{media})`: isolated native project file map (strings and Uint8Array bytes). Open `project.godot` in Godot 4.8. Export includes fixed `timed_main.gd`, a checked generated-copy stage-render hook in `av_main.gd`, unchanged base `main.gd` and `runtime.gd`, and an expanded `story.json`. No SDK bundled.
- `buildGraph(project,{media})`: same graph, decoded object for verification. `stageTimeline(page,prior)` is the sampler helper; input is the projected static stage state.

## Supported contract

Every visual frame is sampled using the exact shared `UGEDirection.portableRuntime()` at integer 50ms boundaries (20 Hz). Delayed sprite set/remove, linear existing-sprite position/scale/opacity, delayed camera pan/zoom, fade, flash and cut are supported with the same shared author semantics. Native stage has 16:9 layout, existing validated static image rendering, and a real color overlay drawn above sprites. Explicit page duration/cue time/duration above 30 seconds or off-grid are rejected; each timed page contains at most 601 sampled frames, and each graph at most 100,000 frames, 50,000 nodes and 24 MiB JSON. Static pages use one visual frame. The native wall-clock clock displays the latest elapsed frame and can skip intermediate samples if a render stall occurs; it is not frame-perfect capture or synchronized media playback.

Approved local PNG/JPEG/static WebP and immediate loop 16-bit PCM WAV follow the existing static AV adapter's exact byte limits, dimensions, approval, signature, PCM structure and native decode checks. Audio play/stop/gain at zero are supported, with logical loop state carried across pages. Delayed audio, audio gain tween, one-shot sound/voice and sample-exact audio seek are explicitly **not supported** and rejected. No additional codecs are silently substituted. Audio is independent of the visual replay/finish buttons: these replay or finish the visual clock only; they do not restart tracks.

The exact Core state graph (events, RPG, interaction projections, typed tables, dialogue variants) is rebuilt on the stripped narrative project then expanded by prior logical AV stage. Different incoming stages cannot be conflated even if their final stages match. Every next edge inherits the predecessor's **final** visual stage, whether the reader waits or advances early. Native page playback starts at zero on entering, and can be visually replayed or finished with explicit controls. Route save/load, rollback and restart restore exact logical Core+stage positions and restart the current page's visual timeline at zero. Mid-page wall-clock frame/index is deliberately not serialized; looping audio restores logical track/volume from track start. Graph revision includes source project and actual media bytes; incompatible/forged routes use the existing bounded base save validation. This is a separate export, not an in-place upgrade of a native static-export save.

Like the static adapter, the underlying graph is authored game data, not DRM. Table asset references are excluded. Native graph output has no visual-editor tools and no free RPG controls.

## Verification

```sh
node --test tests/godot-timed.test.cjs
python tests/godot_timed_native.py
```

The Node fixture verifies every exact 50ms sample against the independent public shared sampler, compares every route position to Core, checks export determinism/revision and explicit bad timing/media refusals. The Python harness generates an independent native project with authored movement/camera/fade/flash/delayed removal, synthetic 4×3 WebP and silent PCM WAV, runs the actual Godot 4.8 scene/player, and validates image decoding, native location/opacity, real overlay, actual delta-clock advancement, forward-before-completion carry, immediate native loop volume, rollback, route save/load replay and restart. Tested locally with Godot 4.8.stable.official.
