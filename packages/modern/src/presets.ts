import type { PairedExperimentConfig } from "./types.js";

export const PRESET_NAMES = [
  "reels-vs-games",
  "ranked-vs-chronological",
  "beauty-limited-supply",
  "stock-exchange-vs-savings",
] as const;

export type PresetName = (typeof PRESET_NAMES)[number];

export function getPreset(name: PresetName, seed = 1, ticks = 20): PairedExperimentConfig {
  const common = { seed, ticks };
  if (name === "reels-vs-games") {
    return {
      ...common,
      left: { name: "Reels", rules: { feedWeight: 3, gameWeight: 0.25 } },
      right: { name: "Games", rules: { feedWeight: 0.25, gameWeight: 3 } },
    };
  }
  if (name === "ranked-vs-chronological") {
    return {
      ...common,
      left: { name: "Ranked discovery", rules: { feedDiscovery: "ranked", feedWeight: 2 } },
      right: { name: "Chronological discovery", rules: { feedDiscovery: "chronological", feedWeight: 2 } },
    };
  }
  if (name === "beauty-limited-supply") {
    return {
      ...common,
      left: { name: "Responsive supply", rules: { beautyWeight: 3, retailerReorders: true } },
      right: { name: "Limited supply", rules: { beautyWeight: 3, retailerReorders: false } },
      externalShocks: [{ tick: 2, id: "shock-beauty-stock-01", type: "retailer-stock-loss", amount: 2 }],
    };
  }
  return {
    ...common,
    left: { name: "Stock exchange", rules: { enableStockMarket: true, enablePrimaryIssuance: true, savingsRate: 0.02 } },
    right: { name: "Savings", rules: { enableStockMarket: false, enablePrimaryIssuance: false, savingsRate: 0.25 } },
  };
}
