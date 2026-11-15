import { canonicalStringify, sha256 } from "./canonical.js";
import { nextRandom, seedToUint32 } from "./random.js";
import type {
  AccountingState,
  ChronicleEvent,
  ChronicleEventType,
  CommandResult,
  ExtensionBinding,
  Farm,
  Household,
  MeasurementChange,
  Point,
  Resident,
  Settlement,
  StepOptions,
  StepResult,
  TerrainCell,
  WeatherState,
  World,
  WorldCommand,
  WorldSnapshot,
} from "./types.js";

const FORMAT_VERSION = 1 as const;
const BOUNDS = { width: 120, height: 70 } as const;
const TICKS_PER_YEAR = 360;
const DAILY_FOOD_PER_PERSON = 0.5;

const HOUSEHOLD_NAMES = [
  "Morrow", "Vale", "Reed", "Thorn", "Ash", "Fen", "Wren", "Pike",
] as const;
const GIVEN_NAMES = [
  "Anya", "Beren", "Cora", "Dain", "Eira", "Fenn", "Gita", "Hale",
  "Ilya", "Jora", "Kiran", "Luma", "Mira", "Niko", "Orla", "Pavel",
  "Rhea", "Soren", "Tala", "Venn", "Willa", "Yara", "Zev", "Arin",
] as const;

function round(value: number, digits = 6): number {
  const scale = 10 ** digits;
  const rounded = Math.round(value * scale) / scale;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function random(world: Pick<World, "randomState">): number {
  const next = nextRandom(world.randomState);
  world.randomState = next.state;
  return next.value;
}

function buildTerrain(randomState: { randomState: number }): TerrainCell[] {
  const terrain: TerrainCell[] = [];
  for (let y = 0; y < BOUNDS.height; y += 10) {
    for (let x = 0; x < BOUNDS.width; x += 10) {
      const edgeRise = Math.abs(y - 30) * 0.32 + Math.abs(x - 60) * 0.08;
      const noise = (random(randomState) - 0.5) * 7;
      const river = y === 30 || y === 40;
      const elevation = round(18 + edgeRise + noise - (river ? 8 : 0), 3);
      const baseRainfall = round(5.7 + (random(randomState) - 0.5) * 0.8, 3);
      const soilCapacity = round(90 + random(randomState) * 35, 3);
      const biome = river ? "river" : elevation > 38 ? "upland" : random(randomState) > 0.73 ? "woodland" : "grassland";
      terrain.push({
        id: `cell-${x}-${y}`,
        x,
        y,
        elevation,
        baseRainfall,
        rainfall: baseRainfall,
        soilCapacity,
        soilMoisture: round(0.66 + random(randomState) * 0.08),
        biome,
        ridge: false,
      });
    }
  }
  return terrain;
}

function makeSettlement(id: string, name: string, position: Point, food: number): Settlement {
  return {
    id,
    name,
    position,
    farmIds: [`farm-${id}-north`, `farm-${id}-south`],
    householdIds: [],
    food,
    shortageDays: 0,
    foodLedger: { initial: food, produced: 0, imported: 0, exported: 0, consumed: 0, lost: 0 },
    populationLedger: { initial: 0, births: 0, deaths: 0, transfersIn: 0, transfersOut: 0 },
  };
}

function createPopulation(world: World): void {
  let givenIndex = 0;
  for (let householdIndex = 0; householdIndex < HOUSEHOLD_NAMES.length; householdIndex += 1) {
    const settlement = world.settlements[householdIndex < 4 ? 0 : 1];
    if (!settlement) throw new Error("Missing reference settlement");
    const surname = HOUSEHOLD_NAMES[householdIndex] ?? `Household ${householdIndex}`;
    const householdId = `household-${surname.toLowerCase()}`;
    const household: Household = {
      id: householdId,
      name: `${surname} household`,
      settlementId: settlement.id,
      memberIds: [],
      foodShare: 0,
      migrationPressure: 0,
    };
    for (let memberIndex = 0; memberIndex < 4; memberIndex += 1) {
      const given = GIVEN_NAMES[givenIndex % GIVEN_NAMES.length] ?? "Resident";
      const id = `person-${String(givenIndex + 1).padStart(3, "0")}`;
      const resident: Resident = {
        id,
        name: `${given} ${surname}`,
        householdId,
        settlementId: settlement.id,
        position: {
          x: round(settlement.position.x + (random(world) - 0.5) * 3, 3),
          y: round(settlement.position.y + (random(world) - 0.5) * 3, 3),
        },
        ageDays: (18 + memberIndex * 9 + householdIndex) * TICKS_PER_YEAR,
        alive: true,
        activity: memberIndex < 2 ? "farm" : "care",
        skills: {
          farming: round(0.45 + random(world) * 0.5, 3),
          trading: round(0.3 + random(world) * 0.5, 3),
        },
      };
      household.memberIds.push(id);
      world.residents.push(resident);
      givenIndex += 1;
    }
    world.households.push(household);
    settlement.householdIds.push(householdId);
    settlement.populationLedger.initial += household.memberIds.length;
  }
}

function createFarms(world: World): Farm[] {
  return world.settlements.flatMap((settlement) => {
    const positions = [
      { suffix: "north", y: 20 },
      { suffix: "south", y: 40 },
    ];
    return positions.map(({ suffix, y }) => {
      const x = Math.round(settlement.position.x / 10) * 10;
      const cellId = `cell-${x}-${y}`;
      const cell = world.terrain.find((item) => item.id === cellId);
      if (!cell) throw new Error(`Missing farm cell ${cellId}`);
      return {
        id: `farm-${settlement.id}-${suffix}`,
        settlementId: settlement.id,
        cellId,
        area: 12,
        workers: 4,
        moisture: cell.soilMoisture,
        lastYield: 0,
        cumulativeYield: 0,
      };
    });
  });
}

/**
 * Create the deterministic Living Valley reference world.
 * @param seed Any string or number. Equal string representations create equal worlds.
 * @returns A mutable, serializable World at tick zero.
 */
export function createWorld(seed: string | number): World {
  const seedText = String(seed);
  const randomState = { randomState: seedToUint32(seedText) };
  const terrain = buildTerrain(randomState);
  const settlements = [
    makeSettlement("settlement-alder", "Alder", { x: 30, y: 30 }, 360),
    makeSettlement("settlement-dunmere", "Dunmere", { x: 90, y: 30 }, 360),
  ];
  const world: World = {
    formatVersion: FORMAT_VERSION,
    seed: seedText,
    branchId: "main",
    tick: 0,
    ticksPerYear: TICKS_PER_YEAR,
    bounds: { ...BOUNDS },
    terrain,
    settlements,
    farms: [],
    households: [],
    residents: [],
    weather: {
      windDirection: "east",
      windVector: { x: 1, y: 0 },
      season: 0,
      meanRainfall: 0,
      settlementRainfall: {},
    },
    chronicle: [],
    accounting: emptyAccounting(),
    eventSequence: 0,
    commandSequence: 0,
    branchSequence: 0,
    randomState: randomState.randomState,
    lastRainEventBySettlement: {},
    lastMoistureEventByFarm: {},
    lastProductionEventBySettlement: {},
    lastConsumptionEventBySettlement: {},
  };
  createPopulation(world);
  world.farms = createFarms(world);
  updateWeather(world, false);
  updateAccounting(world);
  return world;
}

function emptyAccounting(): AccountingState {
  return {
    food: { initial: 0, produced: 0, imported: 0, exported: 0, consumed: 0, lost: 0, current: 0, discrepancy: 0 },
    population: { initial: 0, births: 0, deaths: 0, transfersIn: 0, transfersOut: 0, current: 0, discrepancy: 0 },
  };
}

function nextEventId(world: World): string {
  world.eventSequence += 1;
  return `${world.branchId}:event:${String(world.eventSequence).padStart(8, "0")}`;
}

function recordEvent(
  world: World,
  type: ChronicleEventType,
  location: ChronicleEvent["location"],
  affectedPeople: string[],
  beforeAfter: MeasurementChange[],
  contributingEventIds: string[],
  provenance: ChronicleEvent["provenance"],
  summary: string,
): ChronicleEvent {
  const event: ChronicleEvent = {
    id: nextEventId(world),
    type,
    tick: world.tick,
    location,
    affectedPeople: [...affectedPeople].sort(),
    beforeAfter,
    contributingEventIds: [...new Set(contributingEventIds.filter(Boolean))].sort(),
    provenance,
    summary,
  };
  world.chronicle.push(event);
  return event;
}

function livingResidents(world: World, settlementId?: string): Resident[] {
  return world.residents.filter((resident) => resident.alive && (settlementId === undefined || resident.settlementId === settlementId));
}

function settlementPeople(world: World, settlementId: string): string[] {
  return livingResidents(world, settlementId).map((resident) => resident.id);
}

function updateWeather(world: World, emitEvents = true): void {
  const seasonAngle = (world.tick % TICKS_PER_YEAR) / TICKS_PER_YEAR * Math.PI * 2;
  const season = round(Math.sin(seasonAngle), 6);
  let totalRain = 0;
  for (const cell of world.terrain) {
    const westCells = world.terrain.filter((candidate) => candidate.y === cell.y && candidate.x < cell.x);
    const highestWest = westCells.reduce((highest, candidate) => Math.max(highest, candidate.elevation), cell.elevation);
    const barrier = Math.max(0, highestWest - cell.elevation - 8);
    const shadow = Math.min(3.8, barrier * 0.055);
    const upslope = Math.max(0, cell.elevation - 35) * 0.018;
    const rainfall = Math.max(0.4, cell.baseRainfall + season * 0.9 + upslope - shadow);
    cell.rainfall = round(rainfall);
    totalRain += cell.rainfall;
  }
  const settlementRainfall: Record<string, number> = {};
  for (const settlement of world.settlements) {
    const local = world.terrain.filter((cell) => Math.abs(cell.x - settlement.position.x) <= 10 && Math.abs(cell.y - settlement.position.y) <= 10);
    const rainfall = round(local.reduce((sum, cell) => sum + cell.rainfall, 0) / local.length);
    const before = world.weather.settlementRainfall[settlement.id] ?? rainfall;
    settlementRainfall[settlement.id] = rainfall;
    if (emitEvents) {
      const event = recordEvent(
        world,
        "rainfall",
        { ...settlement.position, settlementId: settlement.id },
        settlementPeople(world, settlement.id),
        [{ measure: "rainfall", unit: "mm/tick", before, after: rainfall }],
        latestRidgeEvents(world),
        "simulation",
        `${settlement.name} received ${rainfall.toFixed(2)} mm of rain.`,
      );
      world.lastRainEventBySettlement[settlement.id] = event.id;
    }
  }
  world.weather = {
    windDirection: "east",
    windVector: { x: 1, y: 0 },
    season,
    meanRainfall: round(totalRain / world.terrain.length),
    settlementRainfall,
  };
}

function latestRidgeEvents(world: World): string[] {
  const latest = [...world.chronicle].reverse().find((event) => event.type === "ridge-raised");
  if (!latest) return [];
  return world.chronicle
    .filter((event) => event.type === "ridge-raised" && event.tick === latest.tick)
    .map((event) => event.id);
}

function updateSoilAndProduce(world: World): void {
  for (const farm of world.farms) {
    const settlement = world.settlements.find((item) => item.id === farm.settlementId);
    const cell = world.terrain.find((item) => item.id === farm.cellId);
    if (!settlement || !cell) throw new Error(`Broken farm ${farm.id}`);
    const beforeMoisture = cell.soilMoisture;
    const evaporation = 4.9 + Math.max(0, world.weather.season) * 0.45;
    cell.soilMoisture = round(Math.max(0.08, Math.min(1, cell.soilMoisture + (cell.rainfall - evaporation) / cell.soilCapacity)));
    farm.moisture = cell.soilMoisture;
    const moistureEvent = recordEvent(
      world,
      "soil-moisture",
      { x: cell.x, y: cell.y, cellId: cell.id, settlementId: settlement.id },
      settlementPeople(world, settlement.id).slice(0, farm.workers),
      [{ measure: "soil moisture", unit: "fraction", before: beforeMoisture, after: cell.soilMoisture }],
      [world.lastRainEventBySettlement[settlement.id] ?? ""],
      "simulation",
      `${farm.id} soil moisture changed to ${cell.soilMoisture.toFixed(3)}.`,
    );
    world.lastMoistureEventByFarm[farm.id] = moistureEvent.id;

    const workerIds = settlementPeople(world, settlement.id).slice(0, farm.workers);
    for (const personId of workerIds) {
      const resident = world.residents.find((item) => item.id === personId);
      if (resident) resident.activity = "farm";
    }
    const skill = workerIds.reduce((sum, personId) => {
      const resident = world.residents.find((item) => item.id === personId);
      return sum + (resident?.skills.farming ?? 0.5);
    }, 0) / Math.max(1, workerIds.length);
    const produced = round(farm.area * 0.09 * farm.workers * (0.18 + cell.soilMoisture) * (0.75 + skill * 0.35));
    const beforeFood = settlement.food;
    farm.lastYield = produced;
    farm.cumulativeYield = round(farm.cumulativeYield + produced);
    settlement.food = round(settlement.food + produced);
    settlement.foodLedger.produced = round(settlement.foodLedger.produced + produced);
    const productionEvent = recordEvent(
      world,
      "food-produced",
      { x: cell.x, y: cell.y, cellId: cell.id, settlementId: settlement.id },
      workerIds,
      [
        { measure: "farm yield", unit: "food", before: 0, after: produced },
        { measure: "settlement food", unit: "food", before: beforeFood, after: settlement.food },
      ],
      [moistureEvent.id],
      "simulation",
      `${farm.id} produced ${produced.toFixed(2)} food from measured soil moisture.`,
    );
    world.lastProductionEventBySettlement[settlement.id] = productionEvent.id;
  }
}

function consume(world: World): void {
  for (const settlement of world.settlements) {
    const people = livingResidents(world, settlement.id);
    const required = round(people.length * DAILY_FOOD_PER_PERSON);
    const before = settlement.food;
    const consumed = round(Math.min(before, required));
    settlement.food = round(before - consumed);
    settlement.foodLedger.consumed = round(settlement.foodLedger.consumed + consumed);
    const shortfall = round(required - consumed);
    const inventoryAtRisk = settlement.food < required * 2;
    settlement.shortageDays = shortfall > 0 || inventoryAtRisk ? settlement.shortageDays + 1 : 0;
    for (const person of people) {
      if (person.activity !== "farm") person.activity = "consume";
    }
    const event = recordEvent(
      world,
      "food-consumed",
      { ...settlement.position, settlementId: settlement.id },
      people.map((person) => person.id),
      [
        { measure: "settlement food", unit: "food", before, after: settlement.food },
        { measure: "unmet food need", unit: "food", before: 0, after: shortfall },
      ],
      [world.lastProductionEventBySettlement[settlement.id] ?? ""],
      "simulation",
      `${settlement.name} consumed ${consumed.toFixed(2)} of ${required.toFixed(2)} required food.`,
    );
    world.lastConsumptionEventBySettlement[settlement.id] = event.id;
    if (shortfall > 0) {
      recordEvent(
        world,
        "food-shortage",
        { ...settlement.position, settlementId: settlement.id },
        people.map((person) => person.id),
        [{ measure: "unmet food need", unit: "food", before: 0, after: shortfall }],
        [event.id],
        "simulation",
        `${settlement.name}'s inventory could not meet resident food needs.`,
      );
    }
  }
}

function trade(world: World): void {
  const ranked = world.settlements
    .map((settlement) => ({ settlement, perPerson: settlement.food / Math.max(1, livingResidents(world, settlement.id).length) }))
    .sort((left, right) => left.perPerson - right.perPerson || left.settlement.id.localeCompare(right.settlement.id));
  const recipient = ranked[0];
  const donor = ranked.at(-1);
  if (!recipient || !donor || recipient.settlement.id === donor.settlement.id) return;
  if (recipient.perPerson >= 5 || donor.perPerson <= 14) return;
  const amount = round(Math.min(24, donor.settlement.food - livingResidents(world, donor.settlement.id).length * 12));
  if (amount <= 0) return;
  const recipientBefore = recipient.settlement.food;
  const donorBefore = donor.settlement.food;
  donor.settlement.food = round(donorBefore - amount);
  recipient.settlement.food = round(recipientBefore + amount);
  donor.settlement.foodLedger.exported = round(donor.settlement.foodLedger.exported + amount);
  recipient.settlement.foodLedger.imported = round(recipient.settlement.foodLedger.imported + amount);
  const traders = [
    ...livingResidents(world, donor.settlement.id).slice(0, 1),
    ...livingResidents(world, recipient.settlement.id).slice(0, 1),
  ];
  traders.forEach((person) => { person.activity = "trade"; });
  recordEvent(
    world,
    "food-traded",
    { x: round((donor.settlement.position.x + recipient.settlement.position.x) / 2), y: 30 },
    traders.map((person) => person.id),
    [
      { measure: `${donor.settlement.id} food`, unit: "food", before: donorBefore, after: donor.settlement.food },
      { measure: `${recipient.settlement.id} food`, unit: "food", before: recipientBefore, after: recipient.settlement.food },
    ],
    [
      world.lastConsumptionEventBySettlement[recipient.settlement.id] ?? "",
      world.lastProductionEventBySettlement[donor.settlement.id] ?? "",
    ],
    "simulation",
    `${donor.settlement.name} transferred ${amount.toFixed(2)} food to ${recipient.settlement.name}.`,
  );
}

function migrate(world: World): void {
  for (const origin of [...world.settlements].sort((a, b) => a.id.localeCompare(b.id))) {
    const originPopulation = livingResidents(world, origin.id).length;
    if (origin.shortageDays < 18 || originPopulation <= 4) continue;
    const destination = world.settlements
      .filter((candidate) => candidate.id !== origin.id)
      .sort((left, right) => (right.food / Math.max(1, livingResidents(world, right.id).length)) - (left.food / Math.max(1, livingResidents(world, left.id).length)) || left.id.localeCompare(right.id))[0];
    if (!destination) continue;
    const originOpportunity = origin.food / originPopulation;
    const destinationOpportunity = destination.food / Math.max(1, livingResidents(world, destination.id).length);
    if (destinationOpportunity < originOpportunity + 4) continue;
    const householdId = [...origin.householdIds].sort()[0];
    const household = world.households.find((item) => item.id === householdId);
    if (!household) continue;
    const movingPeople = household.memberIds
      .map((id) => world.residents.find((resident) => resident.id === id))
      .filter((resident): resident is Resident => resident?.alive === true);
    if (movingPeople.length === 0) continue;
    const beforeOriginPopulation = originPopulation;
    const beforeDestinationPopulation = livingResidents(world, destination.id).length;
    origin.householdIds = origin.householdIds.filter((id) => id !== household.id);
    destination.householdIds.push(household.id);
    destination.householdIds.sort();
    household.settlementId = destination.id;
    household.migrationPressure = origin.shortageDays;
    for (const person of movingPeople) {
      person.settlementId = destination.id;
      person.position = {
        x: round(destination.position.x + (Number(person.id.slice(-3)) % 3) - 1, 3),
        y: round(destination.position.y + (Number(person.id.slice(-3)) % 2) - 0.5, 3),
      };
      person.activity = "migrate";
    }
    origin.populationLedger.transfersOut += movingPeople.length;
    destination.populationLedger.transfersIn += movingPeople.length;
    recordEvent(
      world,
      "household-migrated",
      { ...destination.position, settlementId: destination.id },
      movingPeople.map((person) => person.id),
      [
        { measure: `${origin.id} population`, unit: "people", before: beforeOriginPopulation, after: beforeOriginPopulation - movingPeople.length },
        { measure: `${destination.id} population`, unit: "people", before: beforeDestinationPopulation, after: beforeDestinationPopulation + movingPeople.length },
      ],
      [
        world.lastConsumptionEventBySettlement[origin.id] ?? "",
        world.lastProductionEventBySettlement[destination.id] ?? "",
      ],
      "simulation",
      `${household.name} moved from ${origin.name} to ${destination.name} after sustained shortage.`,
    );
    origin.shortageDays = 0;
  }
}

function demographics(world: World): void {
  for (const resident of livingResidents(world)) resident.ageDays += 1;
  if (world.tick % 180 === 0) {
    for (const settlement of world.settlements) {
      const people = livingResidents(world, settlement.id);
      if (people.length === 0 || settlement.food / people.length < 10) continue;
      const household = world.households.find((item) => item.settlementId === settlement.id);
      if (!household) continue;
      const before = people.length;
      const id = `person-${String(world.residents.length + 1).padStart(3, "0")}`;
      const surname = household.name.replace(" household", "");
      const resident: Resident = {
        id,
        name: `Newborn ${surname}`,
        householdId: household.id,
        settlementId: settlement.id,
        position: { ...settlement.position },
        ageDays: 0,
        alive: true,
        activity: "care",
        skills: { farming: 0.1, trading: 0.1 },
      };
      world.residents.push(resident);
      household.memberIds.push(id);
      settlement.populationLedger.births += 1;
      recordEvent(
        world,
        "birth",
        { ...settlement.position, settlementId: settlement.id },
        [id],
        [{ measure: "settlement population", unit: "people", before, after: before + 1 }],
        [world.lastConsumptionEventBySettlement[settlement.id] ?? ""],
        "simulation",
        `${resident.name} was born in ${settlement.name}.`,
      );
    }
  }
  if (world.tick % 20 === 0) {
    for (const settlement of world.settlements) {
      if (settlement.shortageDays < 60) continue;
      const people = livingResidents(world, settlement.id).sort((left, right) => right.ageDays - left.ageDays || left.id.localeCompare(right.id));
      const resident = people[0];
      if (!resident || people.length <= 4) continue;
      resident.alive = false;
      resident.activity = "care";
      settlement.populationLedger.deaths += 1;
      recordEvent(
        world,
        "death",
        { ...settlement.position, settlementId: settlement.id },
        [resident.id],
        [{ measure: "settlement population", unit: "people", before: people.length, after: people.length - 1 }],
        [world.lastConsumptionEventBySettlement[settlement.id] ?? ""],
        "simulation",
        `${resident.name} died after prolonged food shortage.`,
      );
    }
  }
}

function updateAccounting(world: World): void {
  const food = world.settlements.reduce(
    (total, settlement) => {
      total.initial += settlement.foodLedger.initial;
      total.produced += settlement.foodLedger.produced;
      total.imported += settlement.foodLedger.imported;
      total.exported += settlement.foodLedger.exported;
      total.consumed += settlement.foodLedger.consumed;
      total.lost += settlement.foodLedger.lost;
      total.current += settlement.food;
      return total;
    },
    { initial: 0, produced: 0, imported: 0, exported: 0, consumed: 0, lost: 0, current: 0 },
  );
  const expectedFood = food.initial + food.produced + food.imported - food.exported - food.consumed - food.lost;
  const population = world.settlements.reduce(
    (total, settlement) => {
      total.initial += settlement.populationLedger.initial;
      total.births += settlement.populationLedger.births;
      total.deaths += settlement.populationLedger.deaths;
      total.transfersIn += settlement.populationLedger.transfersIn;
      total.transfersOut += settlement.populationLedger.transfersOut;
      return total;
    },
    { initial: 0, births: 0, deaths: 0, transfersIn: 0, transfersOut: 0 },
  );
  const currentPopulation = livingResidents(world).length;
  const expectedPopulation = population.initial + population.births + population.transfersIn - population.deaths - population.transfersOut;
  world.accounting = {
    food: { ...food, discrepancy: round(food.current - expectedFood) },
    population: { ...population, current: currentPopulation, discrepancy: currentPopulation - expectedPopulation },
  };
}

function advanceTick(world: World, extensions: ExtensionBinding<unknown>[]): void {
  const previousTick = world.tick;
  world.tick += 1;
  updateWeather(world);
  updateSoilAndProduce(world);
  consume(world);
  trade(world);
  migrate(world);
  demographics(world);
  updateAccounting(world);
  for (const binding of extensions) {
    binding.state = binding.module.advance({ tick: world.tick, previousTick, snapshot: getSnapshot(world) }, binding.state);
  }
}

function raiseRidge(world: World, command: Extract<WorldCommand, { type: "raise-ridge" }>): void {
  if (!Number.isFinite(command.x) || !Number.isFinite(command.height) || command.height <= 0) {
    throw new RangeError("Ridge x and positive height must be finite numbers");
  }
  const halfWidth = command.halfWidth ?? 4;
  const affected = world.terrain.filter((cell) => Math.abs(cell.x - command.x) <= halfWidth);
  if (affected.length === 0) throw new RangeError("Ridge does not intersect the world terrain grid");
  for (const cell of affected) {
    const before = cell.elevation;
    cell.elevation = round(cell.elevation + command.height, 3);
    cell.ridge = true;
    recordEvent(
      world,
      "ridge-raised",
      { x: cell.x, y: cell.y, cellId: cell.id },
      [],
      [{ measure: "elevation", unit: "world units", before, after: cell.elevation }],
      [],
      "player-command",
      `A ridge raised ${cell.id} by ${command.height.toFixed(2)} units.`,
    );
  }
  updateWeather(world, false);
}

function nextCommandId(world: World, supplied?: string): string {
  world.commandSequence += 1;
  return supplied ?? `${world.branchId}:command:${String(world.commandSequence).padStart(6, "0")}`;
}

/**
 * Apply commands in array order. Advance commands execute one fixed daily tick at a time.
 * The supplied world is mutated except that `load` replaces only the returned world and
 * `fork` returns a separate child in its command result.
 */
export function step(world: World, commands: WorldCommand | readonly WorldCommand[], options: StepOptions = {}): StepResult {
  let activeWorld = world;
  const commandResults: CommandResult[] = [];
  const extensions = (options.extensions ?? []) as unknown as ExtensionBinding<unknown>[];
  const commandList = (Array.isArray(commands) ? commands : [commands]) as readonly WorldCommand[];
  for (const command of commandList) {
    const commandId = nextCommandId(activeWorld, command.id);
    switch (command.type) {
      case "raise-ridge":
        raiseRidge(activeWorld, command);
        updateAccounting(activeWorld);
        commandResults.push({ commandId, type: command.type, tick: activeWorld.tick });
        break;
      case "advance-time":
        if (!Number.isSafeInteger(command.ticks) || command.ticks < 0) throw new RangeError("Advance ticks must be a non-negative safe integer");
        for (let index = 0; index < command.ticks; index += 1) advanceTick(activeWorld, extensions);
        commandResults.push({ commandId, type: command.type, tick: activeWorld.tick });
        break;
      case "save":
        commandResults.push({ commandId, type: command.type, tick: activeWorld.tick, save: saveWorld(activeWorld) });
        break;
      case "load":
        activeWorld = loadWorld(command.save);
        commandResults.push({ commandId, type: command.type, tick: activeWorld.tick });
        break;
      case "fork": {
        const child = forkWorld(activeWorld);
        if (command.branchId !== undefined) child.branchId = command.branchId;
        commandResults.push({ commandId, type: command.type, tick: activeWorld.tick, fork: child });
        break;
      }
      default: {
        const exhaustive: never = command;
        throw new Error(`Unknown command ${(exhaustive as WorldCommand).type}`);
      }
    }
  }
  return { world: activeWorld, commandResults };
}

/** Return a renderer-oriented deep copy. Mutating it cannot change the world. */
export function getSnapshot(world: World): WorldSnapshot {
  return {
    seed: world.seed,
    branchId: world.branchId,
    tick: world.tick,
    year: Math.floor(world.tick / world.ticksPerYear),
    dayOfYear: world.tick % world.ticksPerYear,
    bounds: clone(world.bounds),
    terrain: clone(world.terrain),
    settlements: world.settlements.map((settlement) => ({
      id: settlement.id,
      name: settlement.name,
      position: clone(settlement.position),
      food: settlement.food,
      shortageDays: settlement.shortageDays,
      population: livingResidents(world, settlement.id).length,
    })),
    residents: world.residents.map((resident) => ({
      id: resident.id,
      name: resident.name,
      householdId: resident.householdId,
      settlementId: resident.settlementId,
      x: resident.position.x,
      y: resident.position.y,
      activity: resident.activity,
      alive: resident.alive,
    })),
    activeWeather: clone(world.weather),
    accounting: clone(world.accounting),
    chronicleLength: world.chronicle.length,
  };
}

interface SaveEnvelope {
  saveVersion: 1;
  engine: "@omniworld/sim";
  checksum: string;
  world: World;
}

/** Serialize a world to canonical JSON with a SHA-256 integrity checksum. */
export function saveWorld(world: World): string {
  updateAccounting(world);
  const worldJson = canonicalStringify(world);
  const envelope: SaveEnvelope = {
    saveVersion: 1,
    engine: "@omniworld/sim",
    checksum: sha256(worldJson),
    world: clone(world),
  };
  return canonicalStringify(envelope);
}

/** Validate and restore a save created by saveWorld. */
export function loadWorld(save: string): World {
  let parsed: SaveEnvelope;
  try {
    parsed = JSON.parse(save) as SaveEnvelope;
  } catch (error) {
    throw new Error("Invalid Living Valley save JSON", { cause: error });
  }
  if (parsed.saveVersion !== 1 || parsed.engine !== "@omniworld/sim" || parsed.world?.formatVersion !== FORMAT_VERSION) {
    throw new Error("Unsupported Living Valley save version");
  }
  const expected = sha256(canonicalStringify(parsed.world));
  if (parsed.checksum !== expected) throw new Error("Living Valley save checksum mismatch");
  const world = clone(parsed.world);
  updateAccounting(world);
  return world;
}

/** Deep-clone a branch. The parent is never modified. */
export function forkWorld(world: World): World {
  const child = clone(world);
  child.branchId = `${world.branchId}.fork-${world.branchSequence + 1}`;
  child.branchSequence = 0;
  return child;
}
