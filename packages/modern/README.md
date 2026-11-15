# OmniWorld modern society

A deterministic, headless TypeScript package for modern-society experiments. It has no runtime dependencies on the OmniWorld desktop or terrain engine. State and rules are plain structured-cloneable data; `stepSociety` returns a new state and leaves its input unchanged.

## Commands

```powershell
cd packages/modern
npm ci
npm test
npm run preset -- reels-vs-games 42 20
```

Preset names:

- `reels-vs-games`
- `ranked-vs-chronological`
- `beauty-limited-supply`
- `stock-exchange-vs-savings`

## API

```ts
import {
  createSociety,
  getPreset,
  getSocietySnapshot,
  runPairedExperiment,
  stepSociety,
} from "@omniworld/modern-society";

let society = createSociety(42);
society = stepSociety(society, { feedDiscovery: "chronological" });
console.log(getSocietySnapshot(society).metrics);

const comparison = runPairedExperiment(getPreset("reels-vs-games", 42, 30));
console.log(comparison.declaredRuleDifferences, comparison.metricDelta);
```

Direct transaction helpers are also exported for controlled scenarios and reconciliation tests: `purchaseProduct`, `issuePrimaryShares`, and `tradeSecondaryShares`.

## Model boundaries

- One tick represents a day-like allocation period, not a calendar date. Eight named households keep the package small and inspectable.
- Decisions are seeded utility-weighted choices, not predictions of real people. Outcomes describe this fictional model only; no preset is scripted to win.
- Work, leisure, feed, games, cosmetics supply, and equity cash flows are modeled. Credit, taxes, insolvency, order books, price discovery, returns/follows, player-created game content, and demographic change are outside this package version.
- Studio production costs and supplier procurement leave the modeled account boundary; household/company/retailer transfers are recorded in the ledger.
- External shocks are declared data applied identically to both paired branches. A rules change can alter later random consumption, so paired runs use common random initialization and shock schedules rather than forced per-action outcomes.
