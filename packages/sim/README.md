# `@omniworld/sim`

Headless, deterministic TypeScript implementation of OmniWorld's **Living Valley** experiment. It models a seeded valley with eastward wind, rainfall, soil moisture, four farms, two settlements, named households and food inventories. One fixed tick is one day; one simulation year is 360 ticks.

The inspectable reference chain is:

```text
ridge-raised → rainfall → soil-moisture → food-produced
             → food-consumed → food-shortage → food-traded / household-migrated
```

Every chronicle event has a stable branch-scoped ID, tick, location, affected resident IDs, before/after measurements, provenance and links to contributing event IDs. Food and population ledgers are recalculated after each tick and exposed in both the world and renderer snapshot.

## Install and verify

```powershell
cd packages/sim
npm install
npm test
npm run benchmark
```

This package has no root-workspace dependency and no runtime dependency.

## Public API

```ts
import {
  createWorld,
  forkWorld,
  getSnapshot,
  loadWorld,
  saveWorld,
  step,
  type ExtensionBinding,
  type TickExtension,
  type World,
  type WorldCommand,
  type WorldSnapshot,
} from "@omniworld/sim";
```

### `createWorld(seed: string | number): World`

Creates the tick-zero reference valley. Equal `String(seed)` values create byte-identical worlds. The returned `World` is mutable so a headless runner can retain it without copying every tick.

### `step(world, commands, options?): StepResult`

`commands` is one command or an ordered readonly array:

- `{ type: "raise-ridge", x, height, halfWidth? }` changes intersecting terrain immediately.
- `{ type: "advance-time", ticks }` runs exactly that many daily fixed ticks.
- `{ type: "save" }` returns a save string in its command result.
- `{ type: "load", save }` validates and returns the loaded world as `result.world`.
- `{ type: "fork", branchId? }` returns an independent child in its command result.

Every command accepts an optional stable `id`; omitted IDs are generated deterministically. `StepResult` is `{ world, commandResults }`. Ridge and time commands mutate the supplied world. Load changes only the returned active world. Fork never mutates its parent.

### `getSnapshot(world: World): WorldSnapshot`

Returns a detached renderer DTO containing bounds, complete terrain, settlement positions and populations, resident positions and activities, current weather, tick/year clocks, ledgers and chronicle length. See [`examples/snapshot.example.json`](./examples/snapshot.example.json) for a compact excerpt.

### `saveWorld(world: World): string`

Returns canonical JSON containing the complete world, pending deterministic counters and a SHA-256 integrity checksum. Save generation reconciles the ledgers first.

### `loadWorld(save: string): World`

Parses, version-checks, checksum-checks and deep-clones a save. Invalid, modified or unsupported saves throw.

### `forkWorld(world: World): World`

Returns a deep-cloned child with a deterministic child branch ID. The parent remains byte-for-byte unchanged.

## Example

```ts
const common = createWorld("living-valley-reference");
const baseline = forkWorld(common);
const intervention = forkWorld(common);

step(intervention, { type: "raise-ridge", x: 60, height: 80 });
step(baseline, { type: "advance-time", ticks: 240 });
step(intervention, { type: "advance-time", ticks: 240 });

const ridgeSnapshot = getSnapshot(intervention);
const saved = saveWorld(intervention);
const restored = loadWorld(saved);
```

The seed and command sequence above are the package's causal reference experiment. In the intervention branch the central ridge lies upwind of Dunmere, reducing measured rain, moisture and yield before inventory-driven shortage responses occur.

## Same-tick extension point

Modern-society code stays outside this package. Supply one or more external bindings to `step`; each module is invoked once after every completed valley tick with the tick number and detached snapshot. The binding owns its state. Extension state is deliberately absent from valley saves.

```ts
const modern: TickExtension<{ advanced: number }> = {
  id: "modern-society-v1",
  advance({ tick, snapshot }, state) {
    return { advanced: state.advanced + Number(snapshot.tick === tick) };
  },
};
const binding: ExtensionBinding<{ advanced: number }> = {
  module: modern,
  state: { advanced: 0 },
};

step(world, { type: "advance-time", ticks: 30 }, { extensions: [binding] });
```

## Scope and limitations

- This M1 package uses object arrays rather than the later 100,000-slot typed-array architecture. The benchmark is therefore a Living Valley reference measurement, not the 50,000-agent release target.
- Climate is a deliberately narrow rain-shadow model: eastward wind is fixed, moisture uses rainfall and evapotranspiration, and farms produce one aggregate food good.
- Trade is inventory-triggered and migration is household-level. There is no currency, route capacity, predation, disease, detailed kinship or genetics in this M1 slice.
- Chronicle history is complete and unbounded. Long-run storage compaction belongs to the later history subsystem.
- Determinism is guaranteed for the same package build and JavaScript numeric semantics; cross-engine/cross-version determinism is not yet claimed.
