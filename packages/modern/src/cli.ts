import { runPairedExperiment } from "./experiment.js";
import { getPreset, PRESET_NAMES, type PresetName } from "./presets.js";

const requested = process.argv[2] ?? "reels-vs-games";
if (!PRESET_NAMES.includes(requested as PresetName)) {
  console.error(`Unknown preset: ${requested}\nAvailable: ${PRESET_NAMES.join(", ")}`);
  process.exitCode = 1;
} else {
  const seed = Number(process.argv[3] ?? 1);
  const ticks = Number(process.argv[4] ?? 20);
  const result = runPairedExperiment(getPreset(requested as PresetName, seed, ticks));
  console.log(JSON.stringify({
    preset: requested,
    seed,
    ticks,
    differingRules: result.declaredRuleDifferences,
    left: { name: result.left.name, metrics: result.left.snapshot.metrics },
    right: { name: result.right.name, metrics: result.right.snapshot.metrics },
    delta: result.metricDelta,
  }, null, 2));
}
