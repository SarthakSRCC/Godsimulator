import type { LocationSnapshot, RendererSnapshot, ResidentSnapshot, TerrainCell } from "../types";

const terrain: readonly TerrainCell[] = Array.from({ length: 24 * 14 }, (_, index) => {
  const x = (index % 24) * 50 + 25;
  const y = Math.floor(index / 24) * 52 + 26;
  const ridgeDistance = Math.abs(y - (205 + Math.sin(x / 125) * 35));
  return {
    x,
    y,
    elevation: Math.max(0.1, 1 - ridgeDistance / 260),
    moisture: Math.max(0.1, 0.82 - x / 2200),
    cropHealth: 0.78,
    biome: ridgeDistance < 55 ? "rock" : y > 450 ? "field" : "meadow",
    ridge: ridgeDistance < 55
  };
});

const valleyLocations: readonly LocationSnapshot[] = [
  { id: "alder", name: "Alder Crossing", kind: "settlement", position: { x: 585, y: 430 } },
  { id: "vale-farm", name: "Vale Terrace Farm", kind: "farm", position: { x: 392, y: 455 } },
  { id: "reed-workshop", name: "Reed Workshop", kind: "workshop", position: { x: 635, y: 420 } },
  { id: "morrow-home", name: "Morrow House", kind: "home", position: { x: 550, y: 485 } },
  { id: "dunmere", name: "Dunmere", kind: "settlement", position: { x: 865, y: 300 } },
  { id: "east-farm", name: "East Channel Farm", kind: "farm", position: { x: 795, y: 480 } }
];

function valleyResidents(tick: number): readonly ResidentSnapshot[] {
  const phase = (tick % 240) / 240;
  return [
    { id: "mara", name: "Mara Vale", position: { x: 390, y: 430 }, facing: 1, activity: "farm", activityProgress: phase },
    { id: "tomas", name: "Tomas Reed", position: { x: 625, y: 459 }, facing: -1, activity: "hammer", activityProgress: phase + 0.32 },
    { id: "ilo", name: "Ilo Vale", position: { x: 500 + Math.sin(phase * Math.PI * 2) * 65, y: 510 }, facing: Math.cos(phase * Math.PI * 2) >= 0 ? 1 : -1, activity: "walk", activityProgress: phase },
    { id: "anwen", name: "Anwen Ash", position: { x: 804, y: 458 }, facing: -1, activity: "farm", activityProgress: phase + 0.65 },
    { id: "niko", name: "Niko Morrow", position: { x: 585 + Math.sin((phase + 0.4) * Math.PI * 2) * 90, y: 545 }, facing: Math.cos((phase + 0.4) * Math.PI * 2) >= 0 ? 1 : -1, activity: "walk", activityProgress: phase + 0.4 }
  ];
}

export function createValleyFixture(options: { tick?: number; depleted?: boolean; ridgeRaised?: boolean } = {}): RendererSnapshot {
  const tick = options.tick ?? 0;
  const depleted = options.depleted ?? tick > 160;
  const ridgeRaised = options.ridgeRaised ?? tick > 95;
  return {
    version: 1,
    id: "living-valley-reference",
    kind: "valley",
    tick,
    year: 74 + Math.floor(tick / 120),
    worldSize: { width: 1200, height: 720 },
    terrain,
    residents: valleyResidents(tick),
    locations: valleyLocations.map((location) => location.kind === "farm" ? { ...location, depleted } : location),
    conditions: {
      wind: { x: 0.74, y: -0.08 },
      waterLevel: depleted ? 0.24 : 0.8,
      waterFlow: depleted ? 0.28 : 0.92,
      cropHealth: depleted ? 0.26 : 0.82,
      smoke: 0.72,
      timeOfDay: 0.48 + Math.sin(tick / 600) * 0.08
    },
    ridge: {
      visible: true,
      raised: ridgeRaised,
      label: ridgeRaised ? "RAISED RIDGE · RAIN SHADOW" : "WESTERN RIDGE"
    }
  };
}

const comparisonLocations: readonly LocationSnapshot[] = [
  { id: "lumen-homes", name: "Lumen Homes", kind: "home", cityId: "lumen", position: { x: 260, y: 270 } },
  { id: "lumen-shops", name: "Market Shops", kind: "shop", cityId: "lumen", position: { x: 700, y: 270 } },
  { id: "lumen-creator", name: "Aya Creator Workspace", kind: "creator-workspace", cityId: "lumen", position: { x: 275, y: 535 } },
  { id: "orbit-homes", name: "Orbit Homes", kind: "home", cityId: "orbit", position: { x: 260, y: 270 } },
  { id: "orbit-shops", name: "Night Market", kind: "shop", cityId: "orbit", position: { x: 700, y: 270 } },
  { id: "orbit-studio", name: "Northstar Game Studio", kind: "game-studio", cityId: "orbit", position: { x: 275, y: 535 } }
];

function cityResidents(tick: number): readonly ResidentSnapshot[] {
  const phase = (tick % 240) / 240;
  const shared = [
    { x: 420 + Math.sin(phase * Math.PI * 2) * 100, y: 385, facing: Math.cos(phase * Math.PI * 2) >= 0 ? 1 as const : -1 as const },
    { x: 690, y: 420 + Math.sin((phase + 0.3) * Math.PI * 2) * 65, facing: 1 as const }
  ];
  return [
    { id: "aya", name: "Aya Lumen", cityId: "lumen", position: shared[0]!, facing: shared[0]!.facing, activity: "walk", activityProgress: phase },
    { id: "noel", name: "Noel Pike", cityId: "lumen", position: shared[1]!, facing: 1, activity: "walk", activityProgress: phase + 0.3 },
    { id: "em", name: "Em Orbit", cityId: "orbit", position: shared[0]!, facing: shared[0]!.facing, activity: "walk", activityProgress: phase },
    { id: "sorin", name: "Sorin Kite", cityId: "orbit", position: shared[1]!, facing: 1, activity: "walk", activityProgress: phase + 0.3 }
  ];
}

export function createComparisonFixture(tick = 0): RendererSnapshot {
  return {
    version: 1,
    id: "paired-city-reference",
    kind: "city-comparison",
    tick,
    year: 2038,
    worldSize: { width: 1200, height: 720 },
    terrain,
    residents: cityResidents(tick),
    locations: comparisonLocations,
    cities: [
      { id: "lumen", name: "Lumen City", treatment: "Ranked short-form reels", accent: "#e97999", population: 1000 },
      { id: "orbit", name: "Orbit City", treatment: "Co-op and creator games", accent: "#8e7fd6", population: 1000 }
    ],
    conditions: {
      wind: { x: 0.45, y: -0.08 },
      waterLevel: 0.72,
      waterFlow: 0.65,
      cropHealth: 0.8,
      smoke: 0.45,
      timeOfDay: 0.58
    }
  };
}

export function createPerformanceFixture(residentCount = 50000, tick = 0): RendererSnapshot {
  const residents: ResidentSnapshot[] = Array.from({ length: residentCount }, (_, index) => ({
    id: `resident-${index}`,
    name: `Resident ${index}`,
    position: { x: (index * 37) % 1200, y: 80 + ((index * 71) % 590) },
    facing: index % 2 === 0 ? 1 : -1,
    activity: "walk",
    activityProgress: (index % 60) / 60
  }));
  return { ...createValleyFixture({ tick }), id: "renderer-performance-50000", residents };
}
