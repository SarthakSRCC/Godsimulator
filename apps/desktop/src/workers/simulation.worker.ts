/// <reference lib="webworker" />
import { createWorld, getRidgeFootprint, getSnapshot, loadWorld, PairedValley, RIDGE_SITES, saveWorld, step, type RidgeSiteId, type ValleyChoice, type World } from "../../../../packages/sim/src/index";
import { createSociety, DEFAULT_RULES, getPreset, getSocietySnapshot, stepSociety, type SocietyRules, type SocietyState } from "../../../../packages/modern/src/index";
import type { CitySnapshot, HistoricalEventSnapshot, MetricSnapshot, OverlayId, ResidentSnapshot, RidgeChoiceId, ScenarioId, SimulationSpeed, WorkerCommand, WorkerMessage, WorldSnapshot } from "../shared/contracts";

const VALLEY_SEED = "living-valley-1042";
const MODERN_SEED = 2038;
let scenarioId: ScenarioId = "living-valley";
let paused = true;
let speed: SimulationSpeed = 1;
let overlay: OverlayId = "terrain";
let presentationSequence = 0;
let cameraMode: "automatic" | "manual" = "automatic";
let valley: World = createWorld(VALLEY_SEED);
let savedValley: string | undefined;
const pairedValley = new PairedValley();
let choiceCheckpoint: { id: string; save: string } | undefined;
let previewChoice: RidgeChoiceId | undefined;
let modernLeft: SocietyState;
let modernRight: SocietyState;
let modernLeftRules: SocietyRules;
let modernRightRules: SocietyRules;

function resetModern(): void {
  const preset = getPreset("reels-vs-games", MODERN_SEED, 0);
  const common = createSociety(MODERN_SEED);
  modernLeft = structuredClone(common); modernRight = structuredClone(common);
  modernLeftRules = { ...DEFAULT_RULES, ...preset.left.rules, externalShocks: structuredClone(preset.externalShocks ?? []) };
  modernRightRules = { ...DEFAULT_RULES, ...preset.right.rules, externalShocks: structuredClone(preset.externalShocks ?? []) };
}
resetModern();
const fixed = (value: number, digits = 1): number => Number(value.toFixed(digits));

function valleyMetrics(world: World): readonly MetricSnapshot[] {
  const snapshot = getSnapshot(world);
  return world.settlements.flatMap((settlement) => {
    const rainfall = snapshot.activeWeather.settlementRainfall[settlement.id] ?? snapshot.activeWeather.meanRainfall;
    const harvest = world.farms.filter((farm) => farm.settlementId === settlement.id).reduce((sum, farm) => sum + farm.lastYield, 0);
    return [
      { id: `${settlement.id}:rainfall`, label: `${settlement.name} rainfall`, unit: "mm/tick", value: fixed(rainfall, 2) },
      { id: `${settlement.id}:harvest`, label: `${settlement.name} daily harvest`, unit: "food/tick", value: fixed(harvest, 2) },
      { id: `${settlement.id}:food`, label: `${settlement.name} available food`, unit: "food", value: fixed(settlement.food, 2) },
    ];
  });
}

function valleySnapshot(): WorldSnapshot {
  const pair = pairedValley.state;
  const treatment = pair?.treatment ?? valley;
  const control = pair?.control ?? treatment;
  const snapshot = getSnapshot(treatment); const metrics = valleyMetrics(treatment); const controlMetrics = valleyMetrics(control);
  const residents: ResidentSnapshot[] = treatment.residents.filter((resident) => resident.alive).map((resident) => {
    const delivery = treatment.deliveries.find((job) => job.ownerResidentId === resident.id && job.phase !== "delivered");
    const destination = delivery && treatment.settlements.find((item) => item.id === delivery.destinationSettlementId);
    return ({
    id: resident.id, name: resident.name, position: { x: resident.position.x / treatment.bounds.width, y: resident.position.y / treatment.bounds.height },
    age: Math.floor(resident.ageDays / treatment.ticksPerYear), household: resident.householdId, activity: resident.activity, yesterdayIncome: 0,
    todayChoices: delivery ? [delivery.phase, `carry ${fixed(delivery.amount, 2)} food`, `to ${destination?.name ?? delivery.destinationSettlementId}`] : [resident.activity, "care", "rest"],
    reason: delivery ? `${resident.name} owns ${delivery.id}, carrying grain from ${delivery.sourceFarmId} to ${destination?.name ?? delivery.destinationSettlementId}.` : "The deterministic utility schedule selected this activity from local food, care and travel constraints."
  }); });
  const events: HistoricalEventSnapshot[] = treatment.chronicle.slice(-14).reverse().map((event) => ({
    id: event.id, tick: event.tick, title: event.type.split("-").map((part) => part[0]!.toUpperCase() + part.slice(1)).join(" "), summary: event.summary,
    subjects: event.affectedPeople, contributingEventIds: event.contributingEventIds,
    position: { x: event.location.x / treatment.bounds.width, y: event.location.y / treatment.bounds.height },
    tone: event.provenance === "player-command" ? "intervention" : event.type.includes("food") ? "economy" : "world"
  }));
  const comparison = metrics.map((metric) => ({ ...metric, baselineValue: controlMetrics.find((item) => item.id === metric.id)?.value ?? metric.value }));
  const sites = (Object.values(RIDGE_SITES) as typeof RIDGE_SITES[RidgeSiteId][]).map((site) => ({ id: site.id, name: site.name, settlementId: site.settlementId, cellIds: getRidgeFootprint(treatment, site.id) }));
  const farms = treatment.farms.map((farm) => { const cell = treatment.terrain.find((item) => item.id === farm.cellId)!; return { id: farm.id, cellId: farm.cellId, settlementId: farm.settlementId, x: cell.x, y: cell.y, moisture: farm.moisture, dailyHarvest: farm.lastYield, fieldInventory: farm.fieldInventory }; });
  const settlements = treatment.settlements.map((settlement) => ({ id: settlement.id, name: settlement.name, x: settlement.position.x, y: settlement.position.y,
    rainfall: snapshot.activeWeather.settlementRainfall[settlement.id] ?? snapshot.activeWeather.meanRainfall,
    dailyHarvest: treatment.farms.filter((farm) => farm.settlementId === settlement.id).reduce((sum, farm) => sum + farm.lastYield, 0), availableFood: settlement.food }));
  return { source: "production-adapter", scenarioId: "living-valley", scenarioName: "Living Valley", seed: treatment.seed, branchId: treatment.branchId,
    tick: treatment.tick, year: snapshot.year, paused, speed, overlay, presentation: { sequence: ++presentationSequence, wallClockMilliseconds: performance.now() },
    cameraMode, saveAvailable: savedValley !== undefined, residents, events, metrics,
    worldBounds: treatment.bounds, wind: snapshot.activeWeather.windVector,
    terrain: treatment.terrain.map((cell) => ({ id: cell.id, x: cell.x, y: cell.y, elevation: cell.elevation, rainfall: cell.rainfall, moisture: cell.soilMoisture, biome: cell.biome, ridge: cell.ridge })), farms, settlements,
    deliveries: treatment.deliveries.map((job) => { const owner = treatment.residents.find((item) => item.id === job.ownerResidentId)!; const destination = treatment.settlements.find((item) => item.id === job.destinationSettlementId)!; return { id: job.id, sourceFarmId: job.sourceFarmId, ownerResidentId: job.ownerResidentId, ownerName: owner.name, amount: job.amount, destinationSettlementId: job.destinationSettlementId, destinationName: destination.name, phase: job.phase, progress: job.progress, x: job.position.x, y: job.position.y }; }),
    ridge: { raised: pair?.choice !== undefined && pair.choice !== "leave-unchanged", raisedAtTick: pair?.committedAtTick, choice: pair?.choice, checkpointId: choiceCheckpoint?.id, previewChoice,
      baseBranchId: control.branchId, interventionBranchId: treatment.branchId, comparison, sites } };
}

function modernResidents(side: "left" | "right", state: SocietyState): ResidentSnapshot[] {
  return state.households.slice(0, 4).map((household, index) => {
    const left = side === "left"; const time = household.timeUse;
    const activity = Object.entries(time).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "rest";
    return { id: `${side}-${household.id}`, name: `${household.name} (${left ? "Lumen" : "Orbit"})`, cityId: left ? "city-reels" : "city-games",
      position: { x: (left ? 0.08 : 0.58) + index * 0.1, y: 0.28 + index * 0.14 }, age: 30 + index, household: household.id, activity,
      yesterdayIncome: fixed(household.wage, 2), todayChoices: [`work ${fixed(time.work, 1)}h`, `feed ${fixed(time.feed, 1)}h`, `games ${fixed(time.game, 1)}h`, `rest ${fixed(time.rest, 1)}h`],
      reason: left ? "Ranked short-form discovery has the larger treatment weight." : "Co-op games have the larger treatment weight and shared groups are available." };
  });
}

function city(id: string, name: string, treatment: string, state: SocietyState): CitySnapshot {
  const snapshot = getSocietySnapshot(state); const population = state.households.length; const total = snapshot.metrics.totalTimeUse;
  return { id, name, treatment, population, metrics: [
    { id: "work", label: "Work time", unit: "hr", value: fixed(total.work), perCapita: fixed(total.work / population) },
    { id: "feed", label: "Feed time", unit: "hr", value: fixed(total.feed), perCapita: fixed(total.feed / population) },
    { id: "game", label: "Game time", unit: "hr", value: fixed(total.game), perCapita: fixed(total.game / population) },
    { id: "wealth", label: "Median wealth", unit: "¤", value: fixed(snapshot.metrics.medianHouseholdWealth), perCapita: fixed(snapshot.metrics.medianHouseholdWealth) }
  ] };
}

function modernSnapshot(): WorldSnapshot {
  const left = getSocietySnapshot(modernLeft); const right = getSocietySnapshot(modernRight);
  const residents = [...modernResidents("left", modernLeft), ...modernResidents("right", modernRight)];
  const mapEvent = (side: "left" | "right", event: SocietyState["events"][number]): HistoricalEventSnapshot => ({
    id: `${side}-${event.id}`, tick: event.tick, title: `${side === "left" ? "Lumen" : "Orbit"}: ${event.type.split("-").join(" ")}`,
    summary: event.changes.map((change) => `${change.field}: ${change.before} → ${change.after}`).join("; ") || "Recorded society event.",
    subjects: event.subjects.map((subject) => `${side}-${subject.id}`), contributingEventIds: event.references.map((id) => `${side}-${id}`),
    position: { x: side === "left" ? 0.28 : 0.72, y: 0.5 }, tone: event.type.includes("income") || event.type.includes("purchase") ? "economy" : "people"
  });
  const events = [...left.events.slice(-7).map((event) => mapEvent("left", event)), ...right.events.slice(-7).map((event) => mapEvent("right", event))].sort((a, b) => b.tick - a.tick).slice(0, 12);
  if (events.length === 0) events.push({ id: "paired-checkpoint", tick: 0, title: "Paired cities cloned", summary: "Both treatments began from the same deterministic society state and shock schedule.", subjects: [residents[0]!.id, residents[4]!.id], contributingEventIds: [], position: { x: .5, y: .5 }, tone: "world" });
  const cities = [city("city-reels", "Lumen City", "Ranked short-form reels", modernLeft), city("city-games", "Orbit City", "Co-op and creator games", modernRight)];
  return { source: "production-adapter", scenarioId: "reels-vs-games", scenarioName: "Reels vs Games", seed: String(MODERN_SEED), branchId: "paired-common-checkpoint", tick: modernLeft.tick,
    year: 2038 + Math.floor(modernLeft.tick / 365), paused, speed, overlay, presentation: { sequence: ++presentationSequence, wallClockMilliseconds: performance.now() },
    cameraMode, saveAvailable: false, residents, events, metrics: cities.flatMap((item) => item.metrics), cities };
}

function emitSnapshot(): void { self.postMessage({ type: "snapshot", snapshot: scenarioId === "living-valley" ? valleySnapshot() : modernSnapshot() } satisfies WorkerMessage); }
function advance(ticks: number): void {
  if (scenarioId === "living-valley") {
    if (pairedValley.state) { pairedValley.advance(ticks); valley = pairedValley.state!.treatment; }
    else valley = step(valley, { type: "advance-time", ticks }).world;
  }
  else for (let index = 0; index < ticks; index += 1) { modernLeft = stepSociety(modernLeft, modernLeftRules); modernRight = stepSociety(modernRight, modernRightRules); }
}
setInterval(() => { if (!paused) { advance(speed); emitSnapshot(); } }, 500);

self.addEventListener("message", (event: MessageEvent<WorkerCommand>) => {
  try {
    switch (event.data.type) {
      case "configure": scenarioId = event.data.scenarioId; paused = true; speed = 1; overlay = scenarioId === "living-valley" ? "terrain" : "income"; cameraMode = "automatic"; savedValley = undefined; choiceCheckpoint = undefined; previewChoice = undefined; pairedValley.clear(); valley = createWorld(VALLEY_SEED); resetModern(); break;
      case "play": paused = false; break;
      case "pause": paused = true; break;
      case "step": paused = true; advance(1); break;
      case "speed": speed = event.data.speed; break;
      case "overlay": overlay = event.data.overlay; break;
      case "save-original": if (scenarioId !== "living-valley") throw new Error("Only Living Valley supports this save slot."); savedValley = saveWorld(valley); break;
      case "reload-original": if (!savedValley) throw new Error("Save the original valley first."); valley = loadWorld(savedValley); pairedValley.clear(); choiceCheckpoint = undefined; previewChoice = undefined; paused = true; break;
      case "preview-ridge": if (scenarioId !== "living-valley") throw new Error("Ridge choices are only valid in Living Valley."); if (pairedValley.state) throw new Error("Use Try another history before choosing a different site."); choiceCheckpoint ??= pairedValley.createCheckpoint(valley); previewChoice = event.data.choice; paused = true; break;
      case "cancel-ridge-preview": previewChoice = undefined; break;
      case "commit-ridge": if (scenarioId !== "living-valley") throw new Error("Ridge choices are only valid in Living Valley."); choiceCheckpoint ??= pairedValley.createCheckpoint(valley); pairedValley.confirm(choiceCheckpoint.save, event.data.checkpointId, event.data.choice as ValleyChoice); valley = pairedValley.state!.treatment; previewChoice = undefined; paused = true; break;
      case "try-another-history": { const pair = pairedValley.state; if (!pair) throw new Error("No intervention checkpoint is available."); valley = loadWorld(pair.checkpoint); choiceCheckpoint = { id: pair.checkpointId, save: pair.checkpoint }; pairedValley.clear(); previewChoice = undefined; paused = true; break; }
      case "camera": cameraMode = event.data.mode; break;
    }
    emitSnapshot();
  } catch (error) { self.postMessage({ type: "error", message: error instanceof Error ? error.message : "Simulation worker failed." } satisfies WorkerMessage); }
});
export {};
