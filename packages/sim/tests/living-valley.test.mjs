import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import {
  createWorld,
  forkWorld,
  getSnapshot,
  loadWorld,
  saveWorld,
  step,
} from "../dist/index.js";

const REFERENCE_SEED = "living-valley-reference";

function hash(world) {
  return createHash("sha256").update(saveWorld(world)).digest("hex");
}

function runReference() {
  const world = createWorld(REFERENCE_SEED);
  step(world, [
    { type: "raise-ridge", id: "raise-central-ridge", x: 60, height: 80 },
    { type: "advance-time", id: "observe-rain-shadow", ticks: 240 },
  ]);
  return world;
}

test("same seed and command sequence produces an identical save hash", () => {
  const left = runReference();
  const right = runReference();
  assert.equal(hash(left), hash(right));
});

test("save/load reproduces all later outcomes", () => {
  const original = createWorld(REFERENCE_SEED);
  step(original, { type: "advance-time", ticks: 45 });
  const restored = loadWorld(saveWorld(original));

  const commands = [
    { type: "raise-ridge", x: 60, height: 70 },
    { type: "advance-time", ticks: 190 },
  ];
  step(original, commands);
  step(restored, commands);
  assert.equal(hash(restored), hash(original));
});

test("fork is independent and leaves the parent byte-for-byte untouched", () => {
  const parent = createWorld(REFERENCE_SEED);
  step(parent, { type: "advance-time", ticks: 12 });
  const before = saveWorld(parent);
  const child = forkWorld(parent);
  step(child, [
    { type: "raise-ridge", x: 60, height: 90 },
    { type: "advance-time", ticks: 20 },
  ]);

  assert.equal(saveWorld(parent), before);
  assert.notEqual(hash(child), hash(parent));
  assert.notEqual(child.branchId, parent.branchId);
});

test("reference ridge lowers downwind rainfall and measured farm yield", () => {
  const common = createWorld(REFERENCE_SEED);
  const baseline = forkWorld(common);
  baseline.branchId = "baseline";
  const ridge = forkWorld(common);
  ridge.branchId = "ridge";
  step(ridge, { type: "raise-ridge", x: 60, height: 80 });
  step(baseline, { type: "advance-time", ticks: 240 });
  step(ridge, { type: "advance-time", ticks: 240 });

  const eastYield = (world) => world.farms
    .filter((farm) => farm.settlementId === "settlement-dunmere")
    .reduce((total, farm) => total + farm.cumulativeYield, 0);
  assert.ok(
    ridge.weather.settlementRainfall["settlement-dunmere"]
      < baseline.weather.settlementRainfall["settlement-dunmere"],
  );
  assert.ok(eastYield(ridge) < eastYield(baseline));

  const shortage = ridge.chronicle.find((event) => event.type === "food-shortage");
  assert.ok(shortage, "inventory depletion should eventually create a shortage");
  assert.ok(shortage.contributingEventIds.length > 0);
  const causes = new Map(ridge.chronicle.map((event) => [event.id, event]));
  assert.ok(shortage.contributingEventIds.every((id) => causes.has(id)));
});

test("food and population ledgers reconcile after births, trades, and transfers", () => {
  const world = runReference();
  assert.equal(world.accounting.food.discrepancy, 0);
  assert.equal(world.accounting.population.discrepancy, 0);
  assert.ok(world.accounting.food.produced > 0);
  assert.ok(world.accounting.food.consumed > 0);
  assert.equal(world.accounting.food.imported, world.accounting.food.exported);
  assert.equal(world.accounting.population.transfersIn, world.accounting.population.transfersOut);
  assert.ok(world.accounting.population.transfersIn > 0);

  const populationEvents = world.chronicle.filter((event) =>
    event.type === "birth" || event.type === "death" || event.type === "household-migrated");
  const reportedChanges = populationEvents.reduce((count, event) => count + event.affectedPeople.length, 0);
  assert.ok(reportedChanges > 0, "population changes must identify affected residents");
  assert.ok(populationEvents.some((event) => event.type === "household-migrated"));
});

test("snapshot is detached and contains renderer clocks, positions, and weather", () => {
  const world = createWorld(REFERENCE_SEED);
  const snapshot = getSnapshot(world);
  assert.deepEqual(snapshot.bounds, { width: 120, height: 70 });
  assert.equal(snapshot.tick, 0);
  assert.equal(snapshot.year, 0);
  assert.equal(snapshot.residents.length, 32);
  assert.equal(snapshot.activeWeather.windDirection, "east");
  snapshot.terrain[0].elevation = -999;
  assert.notEqual(world.terrain[0].elevation, -999);
});

test("external module advances on the same ticks without entering world saves", () => {
  const binding = {
    module: {
      id: "test-modern-society",
      advance({ tick }, state) {
        return { ticks: [...state.ticks, tick] };
      },
    },
    state: { ticks: [] },
  };
  const world = createWorld(REFERENCE_SEED);
  step(world, { type: "advance-time", ticks: 3 }, { extensions: [binding] });
  assert.deepEqual(binding.state.ticks, [1, 2, 3]);
  assert.doesNotMatch(saveWorld(world), /test-modern-society/);
});

test("save, load, and fork are also available as commands", () => {
  const world = createWorld(REFERENCE_SEED);
  const saved = step(world, { type: "save" }).commandResults[0];
  assert.equal(saved.type, "save");
  const loaded = step(world, { type: "load", save: saved.save }).world;
  const forked = step(loaded, { type: "fork", branchId: "inspection" }).commandResults[0];
  assert.equal(forked.type, "fork");
  assert.equal(forked.fork.branchId, "inspection");
});
