import type { EmpireWorld, RealmId } from "./empires.js";
import { neighbours, noise, seats } from "./empires.js";

export type Activity = "Explore" | "Forage" | "Rest" | "Learn";
export interface Citizen {
  id: number;
  realm: RealmId;
  name: string;
  parent: number | null;
  born: number;
  site: number;
  origin: number;
  hunger: number;
  energy: number;
  skill: number;
  curiosity: number;
  clan: number | null;
  language: number;
  dialect: number;
  activity: Activity;
  reason: string;
}
export interface Death {
  citizen: Citizen;
  tick: number;
  cause: string;
}
export interface Lives {
  living: Citizen[];
  deaths: Death[][];
  nextId: number;
  rulers: [number | null, number | null];
}
const given = [
  "Ari",
  "Vale",
  "Ren",
  "Eryn",
  "Mira",
  "Ruan",
  "Nia",
  "Sol",
  "Neri",
  "Lio",
  "Aven",
  "Tova",
];
function newborn(
  w: EmpireWorld,
  id: number,
  realm: RealmId,
  parent?: Citizen,
): Citizen {
  const founding = w.tick === 0,
    site = parent?.site ?? seats[realm];
  return {
    id,
    realm,
    name: given[Math.floor(noise(w.seed, id, 80) * given.length)] + " " + id,
    parent: parent?.id ?? null,
    born: founding ? -4 * (18 + Math.floor(noise(w.seed, id, 2) * 45)) : w.tick,
    site,
    origin: site,
    hunger: 0.25,
    energy: 0.8,
    skill: founding ? 0.25 : 0,
    curiosity: parent
      ? Math.min(
          1,
          Math.max(0, parent.curiosity + (noise(w.seed, id, 5) - 0.5) * 0.3),
        )
      : noise(w.seed, id, 5),
    clan: parent?.clan ?? null,
    language: parent?.language ?? realm + 1,
    dialect: parent?.dialect ?? realm + 1,
    activity: founding ? "Explore" : "Learn",
    reason: founding
      ? "Surveying the founding settlement"
      : "Learning from the household",
  };
}
export function foundLives(w: EmpireWorld): Lives {
  const lives: Lives = {
    living: [],
    deaths: [],
    nextId: 1,
    rulers: [null, null],
  };
  for (const realm of [0, 1] as const)
    for (let i = 0; i < w.realms[realm].people; i++) {
      const p = newborn(w, lives.nextId++, realm);
      if (!i) {
        p.born = -4 * (58 + Math.floor(noise(w.seed, p.id, 31) * 5));
        lives.rulers[realm] = p.id;
        p.name = w.realms[realm].ruler;
      }
      lives.living.push(p);
    }
  return lives;
}
function choose(
  w: EmpireWorld,
  p: Citizen,
  household: Map<number, Citizen>,
): Citizen {
  const r = w.realms[p.realm],
    options = neighbours(p.site).filter(
      (n) => w.districts[n]!.owner === p.realm,
    );
  let site = p.site,
    activity: Activity,
    reason: string;
  if (p.energy < 0.26) {
    activity = "Rest";
    reason = "Recovering energy after work";
  } else if (p.hunger > 0.45 || r.food < r.people * 0.44) {
    activity = "Forage";
    reason =
      p.hunger > 0.45 ? "Looking for a meal" : "Helping replenish low stores";
    for (const n of options)
      if (w.districts[n]!.fertility > w.districts[site]!.fertility) site = n;
  } else if (
    w.tick - p.born < 32 ||
    noise(w.seed, p.id, w.tick) > p.curiosity
  ) {
    activity = "Learn";
    reason = "Practising skills in the settlement";
    const mentor = p.parent === null ? undefined : household.get(p.parent);
    if (mentor && (mentor.site === site || options.includes(mentor.site))) {
      site = mentor.site;
      reason = "Learning alongside " + mentor.name;
    }
  } else {
    activity = "Explore";
    reason = "Curiosity drew this resident to a neighbouring district";
    site =
      options[Math.floor(noise(w.seed, p.id, w.tick + 13) * options.length)] ??
      site;
  }
  if (w.districts[site]!.owner !== p.realm)
    site = options[0] ?? w.districts.findIndex((d) => d.owner === p.realm);
  if (site < 0) site = p.site;
  return {
    ...p,
    site,
    origin: p.site,
    activity,
    reason,
    skill: Math.min(1, p.skill + (activity === "Learn" ? 0.018 : 0.004)),
    energy: Math.min(
      1,
      Math.max(
        0,
        p.energy +
          (activity === "Rest" ? 0.5 : activity === "Explore" ? -0.22 : -0.1),
      ),
    ),
    hunger: Math.min(
      1,
      Math.max(0, p.hunger + (activity === "Forage" ? -0.43 : 0.14)),
    ),
  };
}
export interface Losses {
  aging: number;
  shortage: number;
  incident: number;
  expedition: number;
}
export function advanceLives(w: EmpireWorld, losses: [Losses, Losses]): Lives {
  const prior = w.lives,
    living: Citizen[] = [],
    dead: Death[] = [],
    rulers: [number | null, number | null] = [...prior.rulers];
  let nextId = prior.nextId;
  for (const realm of [0, 1] as const) {
    const people = prior.living.filter((p) => p.realm === realm);
    const loss = losses[realm];
    // Oldest residents face natural mortality first. Hunger and location govern other risks.
    function remove(
      count: number,
      cause: string,
      score: (p: Citizen) => number,
    ) {
      if (!count) return;
      people.sort((a, b) => score(a) - score(b) || a.id - b.id);
      for (const citizen of people.splice(0, count))
        dead.push({ citizen, tick: w.tick, cause });
    }
    const distance = (a: number, b: number) =>
      Math.abs((a % 31) - (b % 31)) +
      Math.abs(Math.floor(a / 31) - Math.floor(b / 31));
    remove(loss.incident, w.rules.incident, (p) =>
      distance(p.site, w.incidentSite ?? seats[realm]),
    );
    remove(
      loss.aging,
      "Natural death",
      (p) => p.born + 4 * (60 + Math.floor(noise(w.seed, p.id, 162) * 25)),
    );
    remove(loss.shortage, "Food shortage", (p) => -p.hunger);
    remove(loss.expedition, "Expedition losses", (p) =>
      distance(p.site, w.expeditions?.[realm].site ?? seats[realm]),
    );
    const household = new Map(people.map((p) => [p.id, p]));
    const survivors = people.map((p) => choose(w, p, household)),
      adults = survivors.filter((p) => w.tick - p.born >= 64);
    while (survivors.length < w.realms[realm].people) {
      const parent = adults.length
        ? adults[Math.floor(noise(w.seed, nextId, 3) * adults.length)]
        : undefined;
      survivors.push(newborn(w, nextId++, realm, parent));
    }
    if (!survivors.some((p) => p.id === rulers[realm])) {
      const heir = survivors.reduce<Citizen | undefined>(
        (best, p) => (!best || p.born < best.born ? p : best),
        undefined,
      );
      rulers[realm] = heir?.id ?? null;
      if (heir) {
        const r = w.realms[realm],
          previous = r.ruler;
        r.ruler = heir.name;
        r.reign = 0;
        r.line = [...r.line, heir.name];
        w.history.unshift({
          id: ++w.sequence,
          year: 1 + Math.floor(w.tick / 4),
          kind: "Crown",
          district: heir.site,
          title: heir.name + " inherits " + w.rules.factions[realm].name,
          detail: "Succeeded " + previous + " after the ruler’s death.",
        });
      }
    }
    living.push(...survivors);
  }
  return {
    living,
    nextId,
    rulers,
    deaths: dead.length ? [...prior.deaths, dead] : prior.deaths,
  };
}
