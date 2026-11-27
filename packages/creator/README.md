# OmniWorld creator pipeline

This package owns local recording, deterministic offline direction, recovery, and export. It does not require the desktop app or cloud credentials.

## API

`startSession(config)` returns a `CreatorSession` with the streaming methods `submitFrame(frame, tick)`, `submitEvent(event)`, `bookmark(label)`, `setManualCamera(active)`, and `stop()`. `exportSession(id)` exports a session started in the same process; pass `rootDirectory` as the second argument when reopening an existing session. The synthetic `FrameSubmission` is intentionally metadata-only: FFmpeg generates the numbered validation source while the submission stream records the authoritative presentation timestamp, simulation tick, and camera state without moving 6 MB of raw RGBA through JavaScript for every 1080p frame.

Defaults are 1920×1080 at 60 fps, 60-second MKV segments, two-second keyframes, and 12 Mbps H.264. Encoder discovery checks an explicit config path, `OMNIWORLD_FFMPEG_PATH` / `OMNIWORLD_FFPROBE_PATH`, package-local static binaries, then `PATH`.

## Commands

```powershell
npm install
npm test
npm run demo:quick
npm run demo
```

The full demo encodes 125 seconds at 1080p60, crosses the 60- and 120-second segment boundaries, submits visible and off-camera events, exercises manual takeover, exports media and extracts stills at 0.5, 60.1 and 120.1 seconds. The quick demo uses the same path at lower resolution and short boundaries. Output is written beneath `.demo-output/<session>/` and is ignored locally.

The demo is not a wall-clock endurance test. The normal gate uses a five-minute packaged recording plus fault injection. Longer burn-ins are optional diagnostics. Low-disk behavior, audio joins, GPU encoder fallback, and app-shutdown-during-export remain integration targets.
