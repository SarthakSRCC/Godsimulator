import { performance } from "node:perf_hooks";
import process from "node:process";

import { createWorld, step } from "../dist/index.js";

const runs = 12;
const ticksPerRun = 360;
const tickTimings = [];
let chronicleEvents = 0;
let population = 0;

for (let run = 0; run < runs; run += 1) {
  const world = createWorld(`benchmark-${run}`);
  for (let tick = 0; tick < ticksPerRun; tick += 1) {
    const start = performance.now();
    step(world, { type: "advance-time", ticks: 1 });
    tickTimings.push(performance.now() - start);
  }
  chronicleEvents += world.chronicle.length;
  population += world.residents.filter((resident) => resident.alive).length;
}

tickTimings.sort((a, b) => a - b);
const percentile = (fraction) => tickTimings[Math.min(tickTimings.length - 1, Math.ceil(tickTimings.length * fraction) - 1)];
const totalTicks = runs * ticksPerRun;
const totalMs = tickTimings.reduce((sum, value) => sum + value, 0);

console.log(JSON.stringify({
  benchmark: "living-valley-fixed-tick",
  measuredAt: new Date().toISOString(),
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  runs,
  ticksPerRun,
  totalTicks,
  startingPopulationPerRun: 32,
  endingPopulationAverage: population / runs,
  chronicleEvents,
  tickTimeMs: {
    mean: totalMs / totalTicks,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99)
  },
  throughputTicksPerSecond: totalTicks / (totalMs / 1000),
  memoryRssBytes: process.memoryUsage().rss,
  note: "Measured headless simulation only; no renderer or recording workload."
}, null, 2));
