# OmniWorld playable integration verification

Verified 16 November 2026 on branch `codex/playable-integration`.

## Launch

From the repository root in PowerShell:

```powershell
& '.\apps\desktop\release\win-unpacked\OmniWorld.exe'
```

The launchable artifact is the unpacked Windows x64 build at `apps/desktop/release/win-unpacked/`. It is unsigned and uses the default Electron icon, but it launches without a development server or network connection.

## Integrated implementation

The integration history contains and was inspected against the five handoffs: desktop `1547e11`, simulation `fa4e6cd`, modern society `3b78037`, creator pipeline `8dc6a66`, and renderer `f9809fa`/`1168ef6`, plus recovered desktop handoff `6247553`. Production entry points instantiate `ProductionWorldAdapter`; the fixture adapter remains test/development-only. The worker imports the real simulation and modern society packages, the map delegates to `@omniworld/renderer`, and the Electron host captures, segments, indexes, exports, and verifies real application frames with bundled FFmpeg.

The simulation worker alone advances world ticks. For Reels vs Games it steps the left and right cloned `SocietyState` values in the same loop before publishing one snapshot. Recording uses wall-clock capture timestamps independently of world ticks. A packaged E2E test pauses the world during recording, confirms the tick remains unchanged while recording time advances, bookmarks during the pause, resumes, and verifies the bookmark maps to a surviving encoded frame. Chapters and clips use the encoded-frame mapping, while the manifest retains the original wall-clock presentation timestamp.

## UI workflow evidence

### Living Valley

- Seed: `living-valley-1042`.
- Saved the original at tick 0, forked to `main.fork-1`, raised the western ridge, and advanced to tick 26.
- Inspected rainfall and food through the UI. The observed east rainfall was 5.03 versus 5.86 mm/tick baseline; east harvest was 6.85 versus 0 food/tick baseline at the inspected moment. The tick-26 chronicle showed Dunmere production of 3.16/3.69 and consumption of 8.0.
- Reloading restored branch `main`, tick 0, and the original empty chronicle.

### Reels vs Games

- Seed: `2038`, common checkpoint `paired-common-checkpoint`.
- Inspected Asha Rao in Lumen and Asha Rao in Orbit. At tick 7, aggregate feed/game time was 535/40 hours in Lumen and 56/516 hours in Orbit.
- Opened real chronicle events, switched the camera to manual control, then returned it to automatic direction.
- Started Run & Record, crossed multiple two-second segment boundaries, selected and bookmarked `Lumen: post viewed` (`left-evt-000018-0101`, world tick 39), stopped, and exported.
- Session `rec-c17f5984-af4f-4969-a1bf-432628a90a79` ran for 35.828 seconds. The master and highlight were opened in Windows Media Player. The delivered copy was decoded again after the bookmark mapper fix: H.264, 1782×974, 5 fps; master 10.6 seconds/667,686 bytes; highlight 2.0 seconds/133,850 bytes. The bookmark's 20.407-second capture timestamp maps to source frame 34 and media time 6.8 seconds. The chapter carries the same event ID and world tick.

## Checks

- `@omniworld/sim`: 8/8 tests passed; 4,320-tick benchmark mean 0.181 ms/tick, p95 0.404 ms, 5,523.6 ticks/s, 114,782,208-byte RSS. This is a 32–36-resident headless benchmark, not the 50,000-agent gate.
- `@omniworld/modern-society`: 12/12 tests passed.
- `@omniworld/creator`: 5/5 tests passed, including boundary-spanning highlight playback and encoder termination recovery.
- `@omniworld/renderer`: typecheck, build, and 3/3 tests passed.
- Desktop: typecheck, production build, and 5/5 application tests passed.
- Desktop E2E: 4/4 passed. The first case smoke-tests the packaged executable; the remaining cases use Electron's test harness against the production bundle and cover both scenarios, named-resident inspection, chronicle selection, camera takeover/return, save/fork/reload, pause-safe recording, playable non-empty highlight, network-blocked offline launch, later-segment recovery after injected encoder failure, and recorder-host error presentation. The native packaged UI workflow described above was also run manually.
- Windows packaging: `electron-builder --dir --win --x64` passed after resolving the packaged FFmpeg path to `app.asar.unpacked`.

## Machine and measured performance

- HP Laptop 15-fc0xxx; AMD Ryzen 3 7320U, 4 cores/8 logical processors, 2.401 GHz reported maximum; AMD Radeon Graphics, 512 MiB adapter memory reported by Windows; 7,778,824,192 bytes physical RAM; Windows x64; Node 22.17.1.
- Renderer 50,000-resident regional fixture at 1440×900 in Chromium 157: 34.8 FPS, 8.155 ms average renderer work, 13.9 ms p95, 1,160 draw calls. The workload is measured, not extrapolated, but misses the 60 FPS product target.
- Native packaged creator run: 35.828 seconds wall time, 53 captured frames, 39 dropped frames reported in the UI, 6 finalized segments, 10.6-second encoded master.

## Defects by player impact

1. **High — recording loses temporal coverage under load.** On the measured laptop, capture produced only 53 frames over 35.828 seconds and reported 39 dropped frames. Frame/event mapping is now correct and invalid highlights are rejected, but the master covers 10.6 encoded seconds rather than real-time duration. Continuous creator recording is not release-quality on this machine.
2. **High — 50,000-agent performance gate is open.** The real fixture reached 34.8 FPS, below the 60 FPS target. A GPU-instanced renderer and a full simulation-plus-render-plus-record benchmark remain required.
3. **High — ten-hour endurance gate is open.** The longest verified packaged session here is 35.828 seconds. No ten-hour soak, storage exhaustion, memory-growth, thermal, or overnight recovery claim is made.
4. **Medium — saves are not player-importable.** The Living Valley UI save slot is in memory. The delivered engine saves are valid and resumable through package APIs, but the desktop has no file import/export affordance.
5. **Medium — distribution is unpacked and unsigned.** There is no installer, code-signing identity, custom application icon, or clean-machine install test.
6. **Medium — visual fidelity is schematic.** Residents, hands/faces, buildings, terrain shading, traffic, and interiors are procedural/simplified; the renderer verification record lists the visual defects.
7. **Low — scenario population copy conflicts with the implemented sample.** The start card advertises 2×1,000 residents while the current modern simulation exposes eight household representatives per city. This is misleading even though all displayed metrics come from the real package.

The 50,000-agent/60 FPS benchmark and ten-hour endurance gates remain explicitly open.
