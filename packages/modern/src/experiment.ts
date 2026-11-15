import { createSociety, DEFAULT_RULES, getSocietySnapshot, stepSociety } from "./society.js";
import type { PairedExperimentConfig, PairedExperimentResult, SocietyRules } from "./types.js";

function differingRules(left: SocietyRules, right: SocietyRules): Record<string, { left: unknown; right: unknown }> {
  const result: Record<string, { left: unknown; right: unknown }> = {};
  for (const key of Object.keys(left).sort() as (keyof SocietyRules)[]) {
    if (key === "externalShocks") continue;
    if (JSON.stringify(left[key]) !== JSON.stringify(right[key])) result[key] = { left: left[key], right: right[key] };
  }
  return result;
}

export function runPairedExperiment(config: PairedExperimentConfig): PairedExperimentResult {
  if (!Number.isInteger(config.ticks) || config.ticks < 0) throw new RangeError("ticks must be a non-negative integer");
  const shocks = structuredClone(config.externalShocks ?? []);
  const leftRules: SocietyRules = { ...DEFAULT_RULES, ...config.left.rules, externalShocks: structuredClone(shocks) };
  const rightRules: SocietyRules = { ...DEFAULT_RULES, ...config.right.rules, externalShocks: structuredClone(shocks) };
  const startingSociety = createSociety(config.seed);
  let leftState = structuredClone(startingSociety);
  let rightState = structuredClone(startingSociety);
  for (let tick = 0; tick < config.ticks; tick += 1) {
    leftState = stepSociety(leftState, leftRules);
    rightState = stepSociety(rightState, rightRules);
  }
  const leftSnapshot = getSocietySnapshot(leftState);
  const rightSnapshot = getSocietySnapshot(rightState);
  return {
    seed: config.seed,
    ticks: config.ticks,
    declaredRuleDifferences: differingRules(leftRules, rightRules),
    left: { name: config.left.name, rules: leftRules, snapshot: leftSnapshot },
    right: { name: config.right.name, rules: rightRules, snapshot: rightSnapshot },
    metricDelta: {
      medianHouseholdWealth: rightSnapshot.metrics.medianHouseholdWealth - leftSnapshot.metrics.medianHouseholdWealth,
      employmentRate: rightSnapshot.metrics.employmentRate - leftSnapshot.metrics.employmentRate,
      feedParticipation: rightSnapshot.metrics.participation.feed - leftSnapshot.metrics.participation.feed,
      gameParticipation: rightSnapshot.metrics.participation.games - leftSnapshot.metrics.participation.games,
    },
  };
}
