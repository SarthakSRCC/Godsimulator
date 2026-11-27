export const traits = [
  "Ordinary",
  "Swift",
  "Slow",
  "Immortal",
  "Fierce",
  "Peaceful",
  "Scholar",
  "Lucky",
  "Charming",
  "Shunned",
  "Giant",
  "Tiny",
  "Strong",
  "Weak",
  "Unskilled",
] as const;
export type Trait = (typeof traits)[number];
export const climates = [
  "Temperate",
  "Snow",
  "Scorching",
  "Infernal",
  "Crystal",
] as const;
export const incidents = [
  "None",
  "Plague",
  "Colossus",
  "Invasion",
  "Awakened forest",
  "Monolith",
  "Blast",
  "Grey tide",
] as const;
export const governors = [
  "Traditional",
  "Evolving",
  "Steward",
  "Expansionist",
  "Player",
  "ChatGPT",
  "Claude",
  "Gemini",
  "Grok",
  "Groq",
] as const;
export const species = [
  "Human",
  "Elf",
  "Undead",
  "Ape",
  "Treant",
  "Visitor",
  "Colossus",
  "Machine",
  "Crab",
  "Fowl",
  "Rabbit",
  "Hound",
  "Cat",
  "Demon",
  "Frostling",
  "Druid",
] as const;
export type Species = (typeof species)[number];
export const bodies: Record<
  Species,
  { health: number; power: number; reach: number; colour: string }
> = {
  Human: { health: 12, power: 4, reach: 1, colour: "#edc293" },
  Elf: { health: 13, power: 4, reach: 2, colour: "#d4c59b" },
  Undead: { health: 16, power: 4, reach: 1, colour: "#d4ddd1" },
  Ape: { health: 32, power: 8, reach: 1, colour: "#8b7260" },
  Treant: { health: 38, power: 7, reach: 1, colour: "#5b854c" },
  Visitor: { health: 16, power: 6, reach: 3, colour: "#bc91cb" },
  Colossus: { health: 260, power: 31, reach: 2, colour: "#6c9e85" },
  Machine: { health: 245, power: 30, reach: 3, colour: "#a9b7c1" },
  Crab: { health: 310, power: 33, reach: 2, colour: "#c76646" },
  Fowl: { health: 6, power: 2, reach: 1, colour: "#e8d4a8" },
  Rabbit: { health: 7, power: 2, reach: 1, colour: "#c6ab95" },
  Hound: { health: 14, power: 5, reach: 1, colour: "#aa8164" },
  Cat: { health: 10, power: 4, reach: 1, colour: "#c79767" },
  Demon: { health: 24, power: 7, reach: 2, colour: "#ad6659" },
  Frostling: { health: 23, power: 7, reach: 2, colour: "#a4d3da" },
  Druid: { health: 17, power: 5, reach: 3, colour: "#9cb878" },
};
export type Governor = (typeof governors)[number];
export interface FactionRules {
  name: string;
  species: Species;
  trait: Trait;
  founders: number;
  supplies: number;
  diet: "Plant-based" | "Cannibal";
  governor: Governor;
}
export interface ExperimentRules {
  factions: [FactionRules, FactionRules];
  climate: (typeof climates)[number];
  incident: (typeof incidents)[number];
  expeditions: boolean;
  ageYears: number;
  incidentYear: number;
  frontierYear: number;
  intensity: number;
}
export function defaultRules(): ExperimentRules {
  const base = {
    species: "Human",
    trait: "Ordinary",
    founders: 38,
    supplies: 70,
    governor: "Traditional",
  } as const;
  return {
    expeditions: false,
    factions: [
      { ...base, name: "Aster Vale", diet: "Plant-based" },
      { ...base, name: "Ember Reach", diet: "Cannibal" },
    ],
    climate: "Temperate",
    incident: "None",
    ageYears: 0,
    incidentYear: 12,
    frontierYear: 0,
    intensity: 2,
  };
}

export interface Council {
  generation: number;
  policy: number;
  champion: number;
  best: number | null;
  initialPeople: number;
  initialStores: number;
  initialLand: number;
  lastScore: number;
}
// Trials span a whole seasonal cycle. Keep the highest-scoring allocation and
// try a bounded mutation for the next term. A change of ruler keeps the council's memory.
export function nextCouncil(
  previous: Council,
  people: number,
  stores: number,
  land: number,
  mutation: number,
): Council {
  const score =
    (people - previous.initialPeople) / Math.max(10, previous.initialPeople) +
    (0.35 * (stores - previous.initialStores)) /
      Math.max(20, previous.initialStores) +
    (0.3 * (land - previous.initialLand)) / Math.max(5, previous.initialLand);
  const improved = previous.best === null || score >= previous.best;
  const champion = improved ? previous.policy : previous.champion;
  return {
    generation: previous.generation + 1,
    policy: Math.min(1, Math.max(0, champion + (mutation - 0.5) * 0.55)),
    champion,
    best: improved ? score : previous.best,
    initialPeople: people,
    initialStores: stores,
    initialLand: land,
    lastScore: score,
  };
}

export function climateAt(
  rules: ExperimentRules,
  tick: number,
): ExperimentRules["climate"] {
  const age = rules.ageYears ? Math.floor(tick / (4 * rules.ageYears)) : 0;
  return climates[(climates.indexOf(rules.climate) + age) % climates.length]!;
}
