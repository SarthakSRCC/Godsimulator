# OmniWorld standalone renderer

A standalone, read-only Canvas 2D world renderer for the Living Valley and synchronized Two Cities views. The package owns only presentation state: camera interpolation, scale-dependent drawing, picking, and environmental/character animation never feed back into simulation randomness.

## Standalone preview

From the repository root:

```powershell
npm --prefix packages/renderer run dev
```

Open `http://127.0.0.1:5173`. Recording clients can request a clean canvas with no preview controls:

```text
http://127.0.0.1:5173/?capture=1&scene=valley&scale=regional
http://127.0.0.1:5173/?capture=1&scene=compare&scale=regional
```

The fixture query surface is implemented by `src/dev/fixtures.ts` and is exported only through `@omniworld/renderer/development`. Production imports from `@omniworld/renderer` do not import fixture data.

## Embedding API

```ts
import { mountRenderer, type RendererSnapshot } from "@omniworld/renderer";

const renderer = mountRenderer(canvas);
renderer.render(snapshot satisfies Readonly<RendererSnapshot>);
renderer.setCamera({ type: "follow-person", personId: "resident-42", zoom: 3.4 });
const hit = renderer.pick({ x: pointer.clientX, y: pointer.clientY });

// At view teardown:
renderer.dispose();
```

`mountRenderer(canvas)` returns a `RendererController` with the required `render(snapshot)`, `setCamera(command)`, `pick(screenPoint)`, and `dispose()` methods. `getMetrics()` is an additive diagnostics method. `render` retains a read-only snapshot reference and does not mutate it.

### Adapter shape

Agent 1 should translate its simulation state at the boundary rather than importing renderer development fixtures:

```ts
interface WorldToRendererAdapter<SimulationSnapshot> {
  toRendererSnapshot(source: Readonly<SimulationSnapshot>): Readonly<RendererSnapshot>;
}

const frame = adapter.toRendererSnapshot(simulationSnapshot);
renderer.render(frame);
```

Stable IDs must be preserved for `residents`, `locations`, and cities. Positions use world-space pixels inside `worldSize`; both city halves use the same coordinate system so one camera transform remains synchronized. World conditions drive presentation directly: `wind` controls vegetation and smoke direction, `waterLevel` controls river width/exposed banks, `waterFlow` controls current speed, and `cropHealth` controls field density/color.

## Camera commands

- `overview`: fits the whole valley or each city half.
- `pan` / `zoom`: manual camera motion with exponential smoothing.
- `follow-person`: follows a stable resident ID.
- `focus-location`: focuses a stable location ID.
- `focus-point`: directs documentary shots to a world coordinate.
- `comparison`: keeps or releases the synchronized split-screen transform.

## Backend and fallback

The implemented backend is `CanvasRenderingContext2D` on the caller-owned HTML canvas. It uses procedural paths and primitives, device-pixel-ratio scaling capped at 2×, and regional resident density aggregation. It does not currently implement the product plan’s OffscreenCanvas/WebGPU/WebGL2 paths.

If a machine reports two or fewer logical cores, the renderer keeps the Canvas 2D scene and disables smoke particles (`canvas2d-reduced-atmospherics`). `prefers-reduced-motion` removes vegetation oscillation and makes camera changes immediate. If Canvas 2D itself is unavailable, mounting fails with an explicit error; there is no false static-image fallback.

## Verification

```powershell
npm --prefix packages/renderer run typecheck
npm --prefix packages/renderer run test
npm --prefix packages/renderer run build
npm --prefix packages/renderer run evidence
```

`evidence` launches the installed Chromium browser, captures four real screenshots, measures the 50,000-resident scene, records WebM samples through `canvas.captureStream()` + `MediaRecorder`, decodes the complete encodes, and stores representative decoded frames.

See [RESEARCH.md](./RESEARCH.md), [DESIGN.md](./DESIGN.md), and [VERIFICATION.md](./VERIFICATION.md).
