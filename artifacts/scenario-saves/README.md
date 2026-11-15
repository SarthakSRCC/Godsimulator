# OmniWorld scenario saves

These are deterministic engine saves generated from the same production packages used by the desktop worker.

- `living-valley-original-1042.omniworld-save.json` is the checksum-protected `@omniworld/sim` save at tick 0. Resume it with `loadWorld(await readFile(path, "utf8"))`.
- `reels-vs-games-2038-tick-60.omniworld-paired-save.json` contains both complete `SocietyState` values, their differing rules, the common checkpoint ID, seed 2038, and tick 60. Resume either side with `stepSociety(save.left.state, save.left.rules)` or the corresponding right side.

The current desktop UI has an in-memory Living Valley save slot but does not yet expose file import. These files are usable by the production engines and integration tooling; player-facing import remains an open defect.
