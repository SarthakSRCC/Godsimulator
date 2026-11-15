# Desktop integration adapter contract

The desktop app currently loads deterministic sources from `src/renderer/adapters/developmentFixtures.ts`. Integration should replace the `FixtureWorldAdapter` factory, not UI components.

## World adapter input

`createWorldAdapter(scenarioId)` returns an adapter with:

- `start(onSnapshot, onError)` and `dispose()` lifecycle methods;
- integer-tick commands: `play`, `pause`, `step`, `setSpeed`, `setOverlay`, `raiseRidge`;
- read-only `WorldSnapshot` objects with stable string IDs for branches, residents, institutions, cities, events, and contributing event references;
- a `presentation` clock separate from `tick` and calendar `year`.

The adapter must preserve deterministic outcomes across rendering and recording changes. UI zoom, selection, and canvas work must never enter simulation randomness.

## Scenario-specific data

- `living-valley`: `ridge`, base/raised branch comparison metrics, rainfall/harvest/food overlays, and events linked to resident IDs.
- `reels-vs-games`: two synchronized `cities` derived from a common checkpoint, explicit treatment labels, comparable absolute/per-capita metrics, and identical external shock schedule identifiers.

## Recorder host input

The preload bridge accepts validated values only:

- `startRecording({ scenarioId, branchId, tick, worldYear })`
- `stopRecording()`
- `addBookmark({ tick, worldYear, eventId?, note })`
- `getRecordingState()`
- `openExportFolder()`

Production recorder integration should keep the bridge methods and replace the host implementation behind them. State must report encoder identity, achieved settings, dropped frames, elapsed recording milliseconds, output folder, and a truthful health enum. Recording timestamps must never be derived from simulation ticks.

## Development fixture removal

Delete `developmentFixtures.ts` and swap the factory in `App.tsx` when real adapters are available. The `data-source="development-fixture"` marker and visible `DEVELOPMENT FIXTURE` badges make accidental production use testable.

