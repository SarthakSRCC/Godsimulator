# Living Valley benchmark

## Measured result

Measured 2026-11-16 at approximately 02:03 IST with:

```powershell
cd packages/sim
npm run benchmark
```

Reference hardware and runtime:

- AMD Ryzen 3 7320U with Radeon Graphics, 4 cores / 8 logical processors
- 7,778,824,192 bytes installed RAM (approximately 7.24 GiB)
- Windows 11 Home Single Language, 64-bit, build 10.0.26200
- Node.js v22.17.1, win32-x64

The benchmark ran 12 independently seeded worlds for 360 daily ticks each. Each world began with the package's actual 32 residents; the average ending population was 36. It measured every `step(world, { type: "advance-time", ticks: 1 })` call, including public-command overhead.

| Measured quantity | Result |
|---|---:|
| Total ticks | 4,320 |
| Chronicle events produced | 51,888 |
| Mean tick time | 0.1769 ms |
| p50 tick time | 0.1067 ms |
| p95 tick time | 0.3948 ms |
| p99 tick time | 1.2978 ms |
| Throughput | 5,652 ticks/s |
| Process RSS after benchmark | 115,068,928 bytes (109.7 MiB) |

This is a headless Living Valley measurement with 32–36 residents and complete in-memory chronicle retention. It does not include renderer, recording, worker messaging or GPU work.

## Product target (not measured here)

The product plan targets 50,000 active agents at 60 FPS with a 12 ms combined simulation-tick and render-work budget. This package has not tested that target: its object-array M1 model and 32-resident reference scene are intentionally much smaller. The measured numbers above must not be presented as evidence that the 50,000-agent target passes.
