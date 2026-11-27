import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import {
  createWorld,
  forkWorld,
  getSnapshot,
  loadWorld,
  PairedValley,
  getRidgeFootprint,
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
    { type: "advance-time", id: "observe-rain-shadow", ticks: 300 },
  ]);
  return world;
}

test("same seed and command sequence produces an identical save hash", () => {
  const left = runReference();
  const right = runReference();
  assert.equal(hash(left), hash(right));
});

test("paired no-action worlds stay byte-equal from a nonzero checkpoint at every play speed", () => {
  const source = createWorld("living-valley-1042");
  step(source, { type: "advance-time", ticks: 7 });
  const pair = new PairedValley();
  const checkpoint = pair.createCheckpoint(source);
  assert.equal(pair.confirm(checkpoint.save, checkpoint.id, "leave-unchanged"), true);
  for (const speed of [1, 2, 4, 4, 2, 1]) {
    pair.advance(speed);
    assert.equal(saveWorld(pair.state.control), saveWorld(pair.state.treatment));
    assert.equal(pair.state.control.tick, pair.state.treatment.tick);
  }
});

test("paired confirmation is idempotent and rejects stale or conflicting commits", () => {
  const source = createWorld("living-valley-1042");
  step(source, { type: "advance-time", ticks: 3 });
  const pair = new PairedValley();
  const checkpoint = pair.createCheckpoint(source);
  assert.equal(pair.confirm(checkpoint.save, checkpoint.id, "alder-ridge"), true);
  const committed = saveWorld(pair.state.treatment);
  assert.equal(pair.confirm(checkpoint.save, checkpoint.id, "alder-ridge"), false);
  assert.equal(saveWorld(pair.state.treatment), committed);
  assert.throws(() => pair.confirm(checkpoint.save, checkpoint.id, "dunmere-ridge"), /already active/);
  assert.throws(() => pair.confirm(checkpoint.save, `${checkpoint.id}-stale`, "alder-ridge"), /changed after this preview/);
});

test("retry and reload reproduce the same ridge history from exact checkpoint bytes", () => {
  const source = createWorld("living-valley-1042");
  step(source, { type: "advance-time", ticks: 11 });
  const pair = new PairedValley();
  const checkpoint = pair.createCheckpoint(source);
  pair.confirm(checkpoint.save, checkpoint.id, "dunmere-ridge");
  pair.advance(8);
  const first = saveWorld(pair.state.treatment);
  pair.retry("dunmere-ridge");
  pair.advance(8);
  assert.equal(saveWorld(pair.state.treatment), first);
  assert.equal(pair.state.control.tick, pair.state.treatment.tick);
});

test("ridge preview footprint is exactly the set altered by commit", () => {
  const world = createWorld("living-valley-1042");
  const before = new Map(world.terrain.map((cell) => [cell.id, cell.elevation]));
  const preview = getRidgeFootprint(world, "alder-ridge").sort();
  step(world, { type: "raise-ridge", siteId: "alder-ridge" });
  const altered = world.terrain.filter((cell) => cell.elevation !== before.get(cell.id)).map((cell) => cell.id).sort();
  assert.deepEqual(altered, preview);
});

test("one grain load has a source, owner, amount and destination and credits the store once", () => {
  const world = createWorld("living-valley-1042");
  step(world, { type: "advance-time", ticks: 1 });
  const job = world.deliveries[0];
  assert.ok(job?.sourceFarmId);
  assert.ok(job?.ownerResidentId);
  assert.ok(job?.destinationSettlementId);
  assert.ok(job?.amount > 0);
  assert.equal(job.phase, "pickup");
  const farm = world.farms.find((item) => item.id === job.sourceFarmId);
  const beforePickup = farm.fieldInventory;
  step(world, { type: "advance-time", ticks: 1 });
  assert.equal(job.phase, "carry");
  assert.equal(farm.fieldInventory, Number((beforePickup + farm.lastYield - job.amount).toFixed(6)));
  while (job.phase !== "delivered") step(world, { type: "advance-time", ticks: 1 });
  const deliveries = world.chronicle.filter((event) => event.type === "food-delivered" && event.summary.includes(job.id.split(":delivery:")[0] ? job.amount.toFixed(2) : ""));
  const matching = deliveries.filter((event) => event.affectedPeople.includes(job.ownerResidentId));
  assert.equal(matching.length, 1);
  const storeChange = matching[0].beforeAfter.find((change) => change.measure === "available food");
  assert.equal(Number((Number(storeChange.after) - Number(storeChange.before)).toFixed(6)), job.amount);
  assert.equal(world.accounting.food.discrepancy, 0);
});

test("saving halfway through a delivery resumes to the identical single unload", () => {
  const original = createWorld("living-valley-1042");
  step(original, { type: "advance-time", ticks: 4 });
  const active = original.deliveries.find((job) => job.phase === "carry");
  assert.ok(active);
  const restored = loadWorld(saveWorld(original));
  step(original, { type: "advance-time", ticks: 5 });
  step(restored, { type: "advance-time", ticks: 5 });
  assert.equal(saveWorld(restored), saveWorld(original));
  const unloads = original.chronicle.filter((event) => event.type === "food-delivered" && event.affectedPeople.includes(active.ownerResidentId));
  assert.equal(unloads.length, 1);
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
