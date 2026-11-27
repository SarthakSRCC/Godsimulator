import type {
  CitySnapshot,
  HistoricalEventSnapshot,
  MetricSnapshot,
  OverlayId,
  ResidentSnapshot,
  ScenarioId,
  SimulationSpeed,
  WorldSnapshot
} from "../../shared/contracts";

export interface FixtureClock {
  readonly tick: number;
  readonly paused: boolean;
  readonly speed: SimulationSpeed;
  readonly overlay: OverlayId;
  readonly ridgeRaisedAtTick?: number;
  readonly presentationSequence: number;
  readonly wallClockMilliseconds: number;
}

const valleyResidents = [
  ["resident-vale-mara", "Mara Vale", 0.28, 0.61, 34, "household-vale", 18],
  ["resident-vale-ilo", "Ilo Vale", 0.34, 0.66, 13, "household-vale", 0],
  ["resident-ash-anwen", "Anwen Ash", 0.67, 0.44, 42, "household-ash", 21],
  ["resident-reed-tomas", "Tomas Reed", 0.58, 0.72, 29, "household-reed", 16]
] as const;

const reelsResidents = [
  ["resident-lumen-aya", "Aya Lumen", "city-reels", 0.22, 0.36, 27, "household-lumen", 32],
  ["resident-pike-noel", "Noel Pike", "city-reels", 0.36, 0.69, 31, "household-pike", 29],
  ["resident-orbit-em", "Em Orbit", "city-games", 0.64, 0.43, 24, "household-orbit", 27],
  ["resident-kite-sorin", "Sorin Kite", "city-games", 0.82, 0.65, 35, "household-kite", 34]
] as const;

const fixed = (value: number): number => Math.round(value * 10) / 10;

function buildValleyResidents(tick: number, ridgeRaised: boolean): readonly ResidentSnapshot[] {
  const activities = ridgeRaised
    ? ["reinforcing the western terrace", "carrying water uphill", "checking rain gauges", "counting grain sacks"]
    : ["tending barley", "gathering pigment", "repairing an irrigation gate", "milling grain"];

  return valleyResidents.map(([id, name, x, y, age, household, income], index) => ({
    id,
    name,
    position: { x, y },
    age,
    household,
    activity: activities[(index + Math.floor(tick / 3)) % activities.length] ?? activities[0]!,
    yesterdayIncome: income + ((tick + index) % 3),
    todayChoices: ["work", index % 2 === 0 ? "care" : "trade", "rest"],
    reason: ridgeRaised
      ? "Water access and lower expected harvest make ridge work the best feasible use of this hour."
      : "Nearby work, household food needs, and current skill make this the strongest feasible choice."
  }));
}

function buildModernResidents(tick: number): readonly ResidentSnapshot[] {
  return reelsResidents.map(([id, name, cityId, x, y, age, household, income], index) => {
    const reels = cityId === "city-reels";
    const active = (tick + index) % 4;
    const activity = reels
      ? ["editing a short clip", "working a retail shift", "watching the ranked feed", "walking with friends"][active]
      : ["joining a co-op match", "working at a game studio", "cooking with friends", "testing a player-made map"][active];
    return {
      id,
      name,
      cityId,
      position: { x, y },
      age,
      household,
      activity: activity ?? "resting",
      yesterdayIncome: income + ((tick + index * 2) % 5),
      todayChoices: reels ? ["work", "watch feed", "create post"] : ["work", "play together", "create mod"],
      reason: reels
        ? "The ranked feed offered a low-cost activity aligned with current interests and available leisure."
        : "Friends were online at the same time, increasing the expected social value of a game session."
    };
  });
}

function valleyEvents(tick: number, ridgeRaisedAtTick?: number): readonly HistoricalEventSnapshot[] {
  const events: HistoricalEventSnapshot[] = [
    {
      id: "event-valley-first-harvest",
      tick: 0,
      title: "First barley harvest stored",
      summary: "Vale and Reed households moved 38 baskets into the communal granary.",
      subjects: ["resident-vale-mara", "resident-reed-tomas"],
      contributingEventIds: [],
      position: { x: 0.46, y: 0.68 },
      tone: "people"
    }
  ];
  if (tick >= 4) {
    events.push({
      id: "event-valley-dry-east-field",
      tick: 4,
      title: "East field moisture fell",
      summary: "Soil moisture dropped 7% after three clear days.",
      subjects: ["resident-ash-anwen"],
      contributingEventIds: [],
      position: { x: 0.72, y: 0.42 },
      tone: "world"
    });
  }
  if (ridgeRaisedAtTick !== undefined) {
    events.push({
      id: `event-ridge-${ridgeRaisedAtTick}`,
      tick: ridgeRaisedAtTick,
      title: "Western ridge raised",
      summary: "A new ridge redirected moist air and opened a controlled comparison branch.",
      subjects: ["resident-vale-mara", "resident-ash-anwen"],
      contributingEventIds: ["event-valley-dry-east-field"],
      position: { x: 0.49, y: 0.38 },
      tone: "intervention"
    });
  }
  return events.sort((a, b) => b.tick - a.tick);
}

function modernEvents(tick: number): readonly HistoricalEventSnapshot[] {
  const events: HistoricalEventSnapshot[] = [
    {
      id: "event-modern-clone",
      tick: 0,
      title: "Paired cities cloned",
      summary: "Population, wealth, geography, institutions, and shock schedules are identical.",
      subjects: ["resident-lumen-aya", "resident-orbit-em"],
      contributingEventIds: [],
      position: { x: 0.5, y: 0.5 },
      tone: "world"
    }
  ];
  if (tick >= 3) {
    events.push({
      id: "event-modern-leisure-divergence",
      tick: 3,
      title: "Shared leisure diverged",
      summary: "Game City formed three recurring groups while Reels City produced nine new posts.",
      subjects: ["resident-pike-noel", "resident-orbit-em"],
      contributingEventIds: ["event-modern-clone"],
      position: { x: 0.54, y: 0.58 },
      tone: "people"
    });
  }
  if (tick >= 7) {
    events.push({
      id: "event-modern-income-divergence",
      tick: 7,
      title: "Creator income concentrated",
      summary: "The top Reels creator earned 41% of creator revenue; studio wages remained broader in Game City.",
      subjects: ["resident-lumen-aya", "resident-kite-sorin"],
      contributingEventIds: ["event-modern-leisure-divergence"],
      position: { x: 0.31, y: 0.38 },
      tone: "economy"
    });
  }
  return events.sort((a, b) => b.tick - a.tick);
}

function modernMetrics(tick: number, reels: boolean): readonly MetricSnapshot[] {
  const drift = Math.min(tick, 60);
  return [
    { id: "metric-income", label: "Median income", unit: "¤/day", value: fixed(31 + (reels ? drift * 0.08 : drift * 0.12)), perCapita: fixed(31 + (reels ? drift * 0.08 : drift * 0.12)) },
    { id: "metric-leisure", label: "Leisure", unit: "hr/day", value: fixed(reels ? 2.9 + drift * 0.025 : 2.8 + drift * 0.02), perCapita: fixed(reels ? 2.9 + drift * 0.025 : 2.8 + drift * 0.02) },
    { id: "metric-social", label: "Shared sessions", unit: "/day", value: Math.round(reels ? 18 + drift * 0.4 : 18 + drift * 1.15), perCapita: fixed(reels ? 0.018 + drift * 0.0004 : 0.018 + drift * 0.00115) },
    { id: "metric-concentration", label: "Top creator share", unit: "%", value: fixed(reels ? 24 + drift * 1.2 : 24 + drift * 0.45) }
  ];
}

function cities(tick: number): readonly CitySnapshot[] {
  return [
    { id: "city-reels", name: "Lumen City", treatment: "Ranked short-form reels", population: 1000, metrics: modernMetrics(tick, true) },
    { id: "city-games", name: "Orbit City", treatment: "Co-op and creator games", population: 1000, metrics: modernMetrics(tick, false) }
  ];
}

export function createFixtureSnapshot(scenarioId: ScenarioId, clock: FixtureClock): WorldSnapshot {
  const ridgeRaised = clock.ridgeRaisedAtTick !== undefined;
  if (scenarioId === "living-valley") {
    const rain = fixed(72 - (ridgeRaised ? Math.min(18, Math.max(0, clock.tick - clock.ridgeRaisedAtTick!)) * 0.8 : 0));
    const harvest = fixed(84 - (ridgeRaised ? Math.min(24, Math.max(0, clock.tick - clock.ridgeRaisedAtTick!)) * 0.9 : 0));
    return {
      source: "development-fixture",
      scenarioId,
      scenarioName: "Living Valley",
      seed: "valley-dev-1042",
      branchId: ridgeRaised ? "branch-ridge-raised" : "branch-common-save",
      tick: clock.tick,
      year: 74 + Math.floor(clock.tick / 4),
      paused: clock.paused,
      speed: clock.speed,
      overlay: clock.overlay,
      presentation: { sequence: clock.presentationSequence, wallClockMilliseconds: clock.wallClockMilliseconds },
      cameraMode: "automatic",
      saveAvailable: false,
      residents: buildValleyResidents(clock.tick, ridgeRaised),
      events: valleyEvents(clock.tick, clock.ridgeRaisedAtTick),
      metrics: [
        { id: "rainfall", label: "East rainfall", unit: "% baseline", value: rain },
        { id: "harvest", label: "Expected harvest", unit: "baskets", value: harvest },
        { id: "reserves", label: "Food reserves", unit: "days", value: fixed(47 - Math.max(0, clock.tick - 6) * (ridgeRaised ? 0.4 : 0.15)) }
      ],
      ridge: {
        raised: ridgeRaised,
        raisedAtTick: clock.ridgeRaisedAtTick,
        baseBranchId: "branch-common-save",
        interventionBranchId: "branch-ridge-raised",
        sites: [
          { id: "alder-ridge", name: "Alder ridge", settlementId: "settlement-alder", cellIds: [] },
          { id: "dunmere-ridge", name: "Dunmere ridge", settlementId: "settlement-dunmere", cellIds: [] }
        ],
        comparison: [
          { id: "rainfall", label: "East rainfall", unit: "% baseline", value: rain, baselineValue: 72 },
          { id: "harvest", label: "Expected harvest", unit: "baskets", value: harvest, baselineValue: 84 }
        ]
      }
    };
  }

  const citySnapshots = cities(clock.tick);
  return {
    source: "development-fixture",
    scenarioId,
    scenarioName: "Reels vs Games",
    seed: "paired-city-dev-2038",
    branchId: "branch-paired-cities",
    tick: clock.tick,
    year: 2038 + Math.floor(clock.tick / 12),
    paused: clock.paused,
    speed: clock.speed,
    overlay: clock.overlay,
    presentation: { sequence: clock.presentationSequence, wallClockMilliseconds: clock.wallClockMilliseconds },
    cameraMode: "automatic",
    saveAvailable: false,
    residents: buildModernResidents(clock.tick),
    events: modernEvents(clock.tick),
    metrics: citySnapshots.flatMap((city) => city.metrics),
    cities: citySnapshots
  };
}

