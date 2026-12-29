# Godot 4.8 timed audiovisual export, including PCM audio (optional)

This independent adapter extends the existing static and timed Godot outputs without changing either adapter or their save format. Browser global `UGEGodotTimedAudio` (load after GodotTimed); CommonJS `require('./src/godot-timed-audio.js')`.

- `neededMedia(project)` returns sorted referenced asset IDs.
- `preflight(project,{media})` reports errors and explicit playback limitations.
- `compile(project,{media})` returns an isolated native Godot project file map, with the existing visual stage and a fixed native `timed_audio_main.gd` subclass. Open its `project.godot` in Godot 4.8. No SDK, network, or automatic local file access.
- `buildGraph(project,{media})` returns the exact exported graph. `timeline(page,prior)` exposes the shared-sample stage helper.

Media is explicitly supplied as `{id,mime,bytes:Uint8Array|ArrayBuffer}`; the same existing approval, safe path, MIME, signature, image dimension, PCM layout, per-file and aggregate byte limits apply. PNG/JPEG/static WebP and 16-bit integer PCM WAV only. No additional codecs are silently substituted.

## Supported behavior

All authored cue commands, including immediate or delayed audio play/stop and linear audio gain, follow the shared 50ms grid and stable author ordering. At every audio-clock boundary native Godot executes that frame's audio commands and applies the exact sampled linear gains. Cue start/duration is limited to 30 seconds per page, on-grid; total 100,000 frames, 50,000 graph nodes, and 24 MiB JSON. Visual sampling, stage transforms, transitions, Core/events/RPG/interaction/tables and source-media revision identity follow the existing timed adapter. The generated revision prefix is `timed-audio1-`, distinct from static and visual-only saves.

BGM/ambience must loop; sfx/voice can loop or play once. An immediate or delayed non-loop cue uses a genuinely independent native PCM stream in LOOP_DISABLED mode (the same asset may simultaneously loop on another channel). Non-loop effects are page-local and stop on leaving the current page. A naturally completed transient is never automatically restarted. Logical authored audio samples preserve the shared sampler's asset/volume/loop metadata, even after a real transient's natural sample end; this logical metadata is not evidence that the native player is still playing. No polyphony within a channel; replay/replacement follows author command order.

Native audio is a real device-clock playback, not deterministic rendered audio. Wall-clock render stalls may cross several 50ms boundaries; loop/start/stop/gain state is processed in order, but older missed transient commands are suppressed rather than replayed late in a burst. No sample-exact seeks, synchronization to a music beat, or audio-position persistence.

## Forward, replay, save and rollback policy

- Fresh startup and genuine forward page entry fire that page's immediate one-shot cues once. Delayed transients fire only on their actual current audio-clock boundary.
- Early forward or explicit finish skips future transients, applies remaining loop commands and final sampled gains, and carries the prior final authored stage to next page. On leaving, stop current page's transients. Loop tracks retain their native playback position unless a cue changes/restarts them.
- Visual replay resets only the visual clock, preserving audio's high-water mark. Previously executed audio commands do not fire again. Future commands resume only when that visual playback catches up to the existing high-water mark.
- Rollback, load and restart recover the route and restart the current page visual timeline at frame zero. Logical loops at frame zero restart from track start; delayed loop commands/gains replay as the visual clock progresses. All current-page one-shot commands are suppressed during this recovery (including immediate, delayed, and restart of the first page). Genuine subsequent page entry enables its new transients. Ending restores no audio. This policy deliberately does not recreate historic sound effects.
- Save format stores the exact bounded route, not mid-frame or device time; old adapter saves are not compatible. Forged/incompatible routes retain the existing base player's rejection.

This is a separate explicit export target; existing Godot static and visual-only timed adapters retain their own behavior.

## Verification

```sh
node --test tests/godot-timed-audio.test.cjs
python tests/godot_timed_audio_native.py
```

Node compares every frame to the independent shared direction API including delayed starts, stop and gain tween, verifies exact Core route and revision sensitivity, and rejects unsupported one-shot channels, timing and bad media. The Python native harness generates a real standalone project with two-second synthetic silent PCM, executes Godot 4.8, and verifies immediate true non-loop playback, delayed loop/start/stop, independently looping and non-looping native streams from one asset, native sampled gain, actual timer and natural non-loop completion, finish/forward skip, visual-only replay, save/load and rollback/restart suppression. Passed locally using Godot 4.8.stable.official.
