# Renderer verification record

Verified on 16 November 2026 (Asia/Calcutta) against the files in this package. Structural checks and visual judgments are reported separately.

## Delivery status

| Stage | Status | Evidence | Direct review |
| --- | --- | --- | --- |
| Art | Reviewed with defects | Four 1440×900 PNG captures in `evidence/screenshots/` | Region, settlement, close-up, and paired-city compositions were inspected at native size. Geography, depleted states, farms/workshops, city institutions, and work silhouettes are readable. |
| Rig | Reviewed with defects | `src/rig/character-rig.ts`, `tool-rig.ts`, `environment-rig.ts` | Hip–knee–foot, torso–neck–head, two-hand tool pivot, work stance, wind direction, and smoke/water pivots were inspected. Faces and hands remain simplified glyphs. |
| Motion | Motion-proved with defects | `omniworld-work-loop.webm` and `omniworld-environment-loop.webm` plus probe JSON | Both complete VP9 encodes were decoded and played through in Chromium. First/middle/final decoded work frames were inspected. Swing-foot lift and the separated planted work stance are present after correction. |
| Scene | Reviewed with defects | Standalone preview, screenshots, complete encoded samples, and `performance.json` | Clean capture mode, all three camera scales, synchronized comparison, ridge/depleted state, and environment motion were exercised. No audio was requested or supplied. |
| Performance | Measured; below product target | `evidence/performance.json` | The actual 50,000-resident regional scene at 1440×900 measured 34.8 FPS, 8.155 ms average renderer work, 13.9 ms p95, and 1,160 draw calls in Chromium 157 on AMD64 Family 23 Model 160. This is not extrapolated. |

## Encoded motion verification

- Work loop: VP9 WebM, 1280×720, 6.893 s, 2,329,929 bytes, 176 decoded frames observed during complete playback.
- Environment loop: VP9 WebM, 1280×720, 4.922 s, 1,923,806 bytes, 144 decoded frames observed during complete playback.
- Representative frames from the encoded work loop are stored beside the video. The initial frame, midpoint, and ending frame show no detached joints, missing tool head, exposed canvas edge, or reversed environmental direction.
- The recording harness waits for the `MediaRecorder` stop event, reconstructs the WebM blob, loads the encoded blob into a video element, plays it to `ended`, counts presented frames with `requestVideoFrameCallback`, and seeks the encoded result for inspection frames.

## Performance method

The reproducible scene is `createPerformanceFixture(50000)` and can be rerun with:

```powershell
npm --prefix packages/renderer run evidence
```

The browser runs the implemented Canvas 2D renderer for six seconds at 1440×900. Regional residents are aggregated into stable density cells; `visibleResidents` still records 50,000. `averageFrameMs` and `p95FrameMs` measure renderer work inside each animation callback. `fps` measures actual callback intervals. Recording is measured separately and is not active during the performance run.

## Commands and results

- `npm run typecheck` — pass.
- `npm run test` — pass, 3 tests.
- `npm run build` — pass; Vite preview bundle built.
- `npm run evidence` — pass; screenshots, two encoded samples, decoded-frame probes, and performance JSON produced.
- Animator `asset_delivery.py` — pass at art, rig, motion, and scene stages against `DELIVERY_CONTRACT.json`.
- Frontend premium static audit — strict pass, 0 findings.
- `designmd lint DESIGN.md` — 0 errors (11 non-blocking token-shape/orphan warnings recorded during package-scoped lint).

## Outstanding visual and technical defects

1. The 50,000-resident Canvas 2D scene is below the product plan’s 60 FPS target (34.8 measured FPS), even though p95 renderer work is 13.9 ms. A worker-backed WebGL2/WebGPU instancing path is still required for the product architecture target.
2. Character faces, hands, clothing, and body volume are deliberately simplified procedural glyphs. They are real rendered assets, not missing-file placeholders, but they do not yet meet final expressive character-art quality.
3. Buildings are distinct and labeled but remain schematic; the modern city lacks traffic, interiors, and richer street life.
4. The regional terrain uses deterministic procedural color cells rather than authored contour shading; elevation is readable mainly through the ridge silhouette.
5. The Canvas 2D fallback disables smoke only on machines reporting two or fewer logical cores. GPU-loss recovery is not applicable because no GPU backend exists yet.
No downloaded art, stock sprite, or silent missing-file placeholder is used. Development fixtures are explicitly isolated behind `@omniworld/renderer/development`.
