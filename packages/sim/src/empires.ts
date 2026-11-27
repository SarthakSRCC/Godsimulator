import {
  foundLives,
  advanceLives,
  type Lives,
  type Losses,
} from "./citizens.js";
import {
  bodies,
  defaultRules,
  climateAt,
  nextCouncil,
  type Council,
  type ExperimentRules,
} from "./experiment-rules.js";
export type RealmId = 0 | 1;
export type Diet = "Plant-based" | "Cannibal";
export const names = ["Aster Vale", "Ember Reach"] as const;
export const columns = 31;
export const rows = 17;
export const seats = [8 * columns + 7, 8 * columns + 23] as const;
export const seasons = ["Spring", "Summer", "Autumn", "Winter"] as const;

export function noise(seed: number, a: number, b: number): number {
  let n =
    Math.imul(seed ^ (a + 913), 0x45d9f3b) ^ Math.imul(b + 271, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export interface District {
  height: number;
  fertility: number;
  owner: RealmId | null;
}
export interface Realm {
  council: Council;
  diet: Diet;
  people: number;
  food: number;
  ruler: string;
  reign: number;
  line: string[];
}
export interface Entry {
  id: number;
  year: number;
  title: string;
  detail: string;
  district: number;
  kind: "Crown" | "Land" | "Contact" | "Climate";
}
export interface Expedition {
  site: number;
  origin: number;
  hp: number;
  headcount: number;
  firstClash: boolean;
}
export interface EmpireWorld {
  lives: Lives;
  peace: boolean;
  expeditions: [Expedition, Expedition] | null;
  rules: ExperimentRules;
  incidentSite: number | null;
  incidentAge: number;
  seed: number;
  tick: number;
  open: boolean;
  droughtUntil: number;
  districts: District[];
  realms: [Realm, Realm];
  history: Entry[];
  sequence: number;
  contact: boolean;
}

export function neighbours(i: number): number[] {
  const x = i % columns;
  return [
    i - columns,
    i + columns,
    x > 0 ? i - 1 : -1,
    x < columns - 1 ? i + 1 : -1,
  ].filter((n) => n >= 0 && n < columns * rows);
}

function crownName(seed: number, realm: RealmId, generation: number) {
  const names =
    realm === 0
      ? ["Iona", "Eryn", "Mira", "Aven", "Sola", "Lio"]
      : ["Ruan", "Vela", "Orin", "Neri", "Kael", "Tova"];
  return (
    names[Math.floor(noise(seed, realm, generation) * names.length)] +
    " · " +
    generation
  );
}
function log(
  w: EmpireWorld,
  kind: Entry["kind"],
  title: string,
  detail: string,
  district: number,
) {
  w.history.unshift({
    id: ++w.sequence,
    year: 1 + Math.floor(w.tick / 4),
    kind,
    title,
    detail,
    district,
  });
}
export function foundEmpires(
  seed: number,
  swapped = false,
  rules: ExperimentRules = defaultRules(),
): EmpireWorld {
  const districts: District[] = Array.from(
    { length: columns * rows },
    (_, i) => {
      const x = i % columns,
        y = Math.floor(i / columns);
      const lobe = Math.min(
        Math.hypot((x - 8) / 8.5, (y - 8) / 7.1),
        Math.hypot((x - 22) / 8.5, (y - 8) / 7.1),
      );
      const height =
        1 -
        lobe +
        0.12 * Math.sin(y * 0.9 + seed) +
        0.17 * (noise(seed, i, 9) - 0.5);
      return {
        height: y === 8 && x >= 7 && x <= 23 ? Math.max(0.2, height) : height,
        fertility: 0.45 + noise(seed, i, 3) * 0.55,
        owner: null,
      };
    },
  );
  function realm(id: RealmId): Realm {
    const faction = rules.factions[id];
    const ruler = crownName(seed, id, 1);
    for (const place of [seats[id], ...neighbours(seats[id])])
      districts[place]!.owner = id;
    return {
      diet: rules.factions[swapped ? (id === 0 ? 1 : 0) : id].diet,
      council: {
        generation: 1,
        policy:
          faction.governor === "Steward"
            ? 0.15
            : faction.governor === "Expansionist"
              ? 0.85
              : 0.5,
        champion: 0.5,
        best: null,
        initialPeople: faction.founders,
        initialStores: faction.supplies,
        initialLand: 5,
        lastScore: 0,
      },
      people: faction.founders,
      food: faction.supplies,
      ruler,
      reign: 0,
      line: [ruler],
    };
  }
  const w: EmpireWorld = {
    peace: false,
    lives: { living: [], deaths: [], nextId: 1, rulers: [null, null] },
    expeditions: null,
    rules,
    incidentSite: null,
    incidentAge: 0,
    seed,
    tick: 0,
    open: false,
    droughtUntil: 0,
    districts,
    realms: [realm(0), realm(1)],
    history: [],
    sequence: 0,
    contact: false,
  };
  for (const id of [0, 1] as const)
    log(
      w,
      "Crown",
      w.rules.factions[id].name + " is founded",
      w.realms[id].ruler +
        " takes the crown with " +
        w.realms[id].people +
        " settlers and " +
        w.realms[id].food +
        " food.",
      seats[id],
    );
  w.lives = foundLives(w);
  return w;
}
export function intervene(
  w: EmpireWorld,
  action: "frontier" | "drought",
): EmpireWorld {
  const next = { ...w, history: [...w.history] };
  if (action === "frontier") {
    next.open = !w.open;
    log(
      next,
      "Contact",
      next.open ? "The frontier opens" : "The frontier closes",
      next.open
        ? "Settlers may cross the central meridian. Neighbouring realms can exchange food or contest land."
        : "New claims stop at the meridian. Existing holdings remain.",
      8 * columns + 15,
    );
  } else {
    next.droughtUntil = w.tick + 4;
    log(
      next,
      "Climate",
      "A dry year begins",
      "Crop yields fall for the next four seasons.",
      seats[0],
    );
  }
  return next;
}
export function stepEmpires(world: EmpireWorld): EmpireWorld {
  const w: EmpireWorld = {
    ...world,
    tick: world.tick + 1,
    districts: world.districts.map((d) => ({ ...d })),
    realms: [{ ...world.realms[0] }, { ...world.realms[1] }],
    history: [...world.history],
  };
  if (
    w.rules.frontierYear &&
    w.tick === Math.max(1, (w.rules.frontierYear - 1) * 4) &&
    !w.open
  ) {
    w.open = true;
    log(
      w,
      "Contact",
      "The scheduled frontier opens",
      "Both realms may settle across the meridian.",
      8 * columns + 15,
    );
  }
  if (climateAt(w.rules, w.tick) !== climateAt(w.rules, world.tick))
    log(
      w,
      "Climate",
      "A new age begins",
      "The island enters its " +
        climateAt(w.rules, w.tick).toLowerCase() +
        " age. Its harvest changes with the terrain.",
      8 * columns + 15,
    );
  applyIncident(w);
  const losses: [Losses, Losses] = [0, 1].map((i) => ({
    aging: 0,
    shortage: 0,
    expedition: 0,
    incident: world.realms[i]!.people - w.realms[i]!.people,
  })) as [Losses, Losses];
  const gathered = [0, 0];
  for (const person of world.lives.living)
    if (person.activity === "Forage")
      gathered[person.realm]! +=
        (0.01 + 0.015 * person.skill) * w.districts[person.site]!.fertility;
  // Alternate initiative so neither capital always takes the first frontier claim.
  const order: RealmId[] = w.tick % 2 ? [0, 1] : [1, 0];
  for (const id of order) {
    const r = w.realms[id];
    if (!r.people) continue;
    const land = w.districts.flatMap((d, i) => (d.owner === id ? [i] : []));
    const faction = w.rules.factions[id],
      trait = faction.trait;
    if (
      faction.governor === "Evolving" &&
      w.tick > 1 &&
      (w.tick - 1) % 8 === 0
    ) {
      r.council = nextCouncil(
        r.council,
        r.people,
        r.food,
        land.length,
        noise(w.seed, w.tick, 90 + id),
      );
      log(
        w,
        "Crown",
        faction.name + " revises its council policy",
        "Generation " +
          r.council.generation +
          " allocates " +
          Math.round(r.council.policy * 100) +
          "% of discretionary effort to settlement after evaluating food, population and land.",
        seats[id],
      );
    }
    const forage =
      faction.governor === "Traditional" ? 1 : 1.24 - 0.45 * r.council.policy;
    const climateYield = {
      Temperate: 1,
      Snow: 0.73,
      Scorching: 0.67,
      Infernal: 0.55,
      Crystal: 1.12,
    }[climateAt(w.rules, w.tick)];
    const traitYield =
      trait === "Scholar"
        ? 1.3
        : trait === "Unskilled"
          ? 0.74
          : trait === "Lucky"
            ? 0.96 + noise(w.seed, w.tick, id) * 0.55
            : 1;
    const crops =
      climateYield *
      traitYield *
      forage *
      land.reduce((sum, i) => sum + w.districts[i]!.fertility, 0) *
      [2.4, 3.2, 4.4, 1.2][(w.tick - 1) % 4]! *
      (w.tick <= w.droughtUntil ? 0.45 : 1);
    const aging =
      trait === "Immortal"
        ? 0
        : Math.min(
            world.lives.living.filter(
              (p) =>
                p.realm === id &&
                w.tick - p.born >=
                  4 * (60 + Math.floor(noise(w.seed, p.id, 162) * 25)),
            ).length,
            r.people,
          );
    losses[id].aging = aging;
    r.people -= aging;
    const yieldFood = r.diet === "Cannibal" ? crops * 0.72 + aging * 3 : crops;
    const balance =
      r.food +
      yieldFood +
      gathered[id]! -
      r.people * (trait === "Giant" ? 0.53 : trait === "Tiny" ? 0.27 : 0.37);
    const lost = Math.min(r.people, Math.ceil(Math.max(0, -balance) / 1.5));
    r.food = Math.max(0, Math.min(land.length * 24, balance));
    losses[id].shortage = lost;
    r.people -= lost;
    if (lost)
      log(
        w,
        "Climate",
        w.rules.factions[id].name + " runs short of food",
        lost + " residents are lost after consumption exceeded stores.",
        seats[id],
      );
    if (
      r.people &&
      r.food > r.people * 0.5 &&
      world.lives.living.filter((p) => p.realm === id && w.tick - p.born >= 64)
        .length >
        losses[id].incident + aging + lost
    )
      r.people += Math.ceil(
        Math.min(r.people * 0.065, Math.max(0, land.length * 12 - r.people)),
      );
    if (!r.people) {
      for (const i of land) w.districts[i]!.owner = null;
      log(
        w,
        "Land",
        w.rules.factions[id].name + " is abandoned",
        "The last settlement emptied and its land became unclaimed.",
        seats[id],
      );
      continue;
    }
    const interval =
      trait === "Swift"
        ? 1
        : trait === "Slow"
          ? 4
          : faction.governor === "Traditional"
            ? 2
            : Math.max(1, Math.round(4 - 3 * r.council.policy));
    if (w.tick % interval === 0 && r.food >= 8) {
      const frontier = [...new Set(land.flatMap(neighbours))].filter(
        (i) =>
          w.districts[i]!.height > 0 &&
          w.districts[i]!.owner === null &&
          (w.open || (id === 0 ? i % columns < 15 : i % columns > 15)),
      );
      function score(i: number) {
        return (
          w.districts[i]!.fertility +
          noise(w.seed, i, w.tick) * 0.45 -
          Math.abs((i % columns) - 15) * 0.12
        );
      }
      const claim = frontier.sort((a, b) => score(b) - score(a))[0];
      if (claim !== undefined) {
        w.districts[claim]!.owner = id;
        r.food -= 8;
        log(
          w,
          "Land",
          w.rules.factions[id].name + " settles a district",
          "Eight food from the granary funded the settlement. Its soil adds to next season’s harvest.",
          claim,
        );
      }
    }
    r.reign++;
  }
  const border = w.districts.findIndex(
    (d, i) =>
      d.owner === 0 && neighbours(i).some((n) => w.districts[n]!.owner === 1),
  );
  if (w.open && border >= 0) {
    if (!w.contact) {
      w.contact = true;
      log(
        w,
        "Contact",
        "The two realms meet",
        "Their settled borders now touch. Food reserves shape relations each season.",
        border,
      );
    }
    if (w.tick % 4 === 0) {
      const donor: RealmId = w.realms[0].food > w.realms[1].food ? 0 : 1;
      const recipient: RealmId = donor === 0 ? 1 : 0;
      if (
        !w.peace &&
        w.rules.factions[recipient].trait !== "Peaceful" &&
        (w.rules.factions[recipient].trait === "Fierce" ||
          w.realms[recipient].food < w.realms[recipient].people * 0.3)
      ) {
        const contender = w.realms[recipient],
          defender = w.realms[donor];
        const force = (side: RealmId) => {
          const t = w.rules.factions[side].trait;
          return ["Giant", "Strong", "Fierce"].includes(t)
            ? 1.55
            : ["Tiny", "Weak", "Peaceful"].includes(t)
              ? 0.68
              : 1;
        };
        if (
          contender.people * force(recipient) >
          defender.people * force(donor) * 0.65
        ) {
          const target =
            donor === 0
              ? border
              : neighbours(border).find((i) => w.districts[i]!.owner === 1)!;
          if (target !== seats[donor]) {
            w.districts[target]!.owner = recipient;
            log(
              w,
              "Contact",
              w.rules.factions[recipient].name + " claims disputed land",
              "Low food reserves drove a border dispute. The district now feeds the expanding realm.",
              target,
            );
          }
        }
      } else {
        const transfer = Math.min(
          w.rules.factions[recipient].trait === "Charming"
            ? 20
            : w.rules.factions[recipient].trait === "Shunned"
              ? 5
              : 12,
          (w.realms[donor].food - w.realms[recipient].food) / 3,
        );
        if (transfer >= 1) {
          w.realms[donor].food -= transfer;
          w.realms[recipient].food += transfer;
          log(
            w,
            "Contact",
            "A caravan crosses the frontier",
            w.rules.factions[donor].name +
              " sends " +
              transfer.toFixed(1) +
              " food to " +
              w.rules.factions[recipient].name +
              ".",
            border,
          );
        }
      }
    }
  }
  if (w.rules.expeditions && w.open && !w.peace) {
    const before = w.realms.map((r) => r.people);
    advanceExpeditions(w);
    for (const id of [0, 1] as const)
      losses[id].expedition = before[id]! - w.realms[id].people;
  }
  w.lives = advanceLives(w, losses);
  return w;
}

function applyIncident(w: EmpireWorld): void {
  const kind = w.rules.incident;
  if (kind === "None") return;
  const age = w.tick - Math.max(1, (w.rules.incidentYear - 1) * 4);
  const duration = kind === "Blast" ? 1 : kind === "Monolith" ? 16 : 8;
  if (age < 0 || age >= duration) {
    w.incidentSite = null;
    return;
  }
  const start = seats[(w.seed % 2) as RealmId];
  const last = w.incidentSite ?? start;
  const candidates = [last, ...neighbours(last)].filter(
    (i) => w.districts[i]!.height > 0,
  );
  const occupied = candidates.filter((i) => w.districts[i]!.owner !== null);
  const path = occupied.length ? occupied : candidates;
  const site =
    kind === "Monolith" || !age
      ? start
      : path[Math.floor(noise(w.seed, w.tick, 27) * path.length)]!;
  w.incidentSite = site;
  w.incidentAge = age;
  if (!age)
    log(
      w,
      "Climate",
      kind + " arrives",
      "Scheduled in year " +
        w.rules.incidentYear +
        " at intensity " +
        w.rules.intensity +
        ".",
      site,
    );
  const radius =
    kind === "Blast"
      ? w.rules.intensity + 1
      : kind === "Grey tide"
        ? 1 + Math.floor(age / 3)
        : kind === "Plague"
          ? 2
          : 1;
  for (const id of [0, 1] as const) {
    const r = w.realms[id];
    if (!r.people) continue;
    const land = w.districts.flatMap((d, i) => (d.owner === id ? [i] : []));
    const affected = land.filter(
      (i) =>
        Math.abs((i % columns) - (site % columns)) +
          Math.abs(Math.floor(i / columns) - Math.floor(site / columns)) <=
        radius,
    );
    if (!affected.length) continue;
    if (kind === "Monolith") {
      for (const i of affected)
        w.districts[i]!.fertility = Math.min(
          1.6,
          w.districts[i]!.fertility + 0.025 * w.rules.intensity,
        );
      if (!age)
        log(
          w,
          "Land",
          "Soil changes near the monolith",
          "Nearby settled districts gain fertility each season.",
          site,
        );
      continue;
    }
    const exposed = (r.people * affected.length) / land.length;
    const multiplier =
      kind === "Blast"
        ? 0.35
        : kind === "Colossus"
          ? 0.2
          : kind === "Invasion"
            ? 0.14
            : kind === "Plague"
              ? 0.1
              : 0.08;
    const losses = Math.min(
      r.people,
      Math.ceil(exposed * multiplier * w.rules.intensity),
    );
    r.people -= losses;
    if (kind !== "Plague")
      for (const i of affected)
        w.districts[i]!.fertility = Math.max(
          0.12,
          w.districts[i]!.fertility - 0.06 * w.rules.intensity,
        );
    if (!r.people) for (const i of land) w.districts[i]!.owner = null;
    log(
      w,
      "Climate",
      w.rules.factions[id].name + " faces " + kind.toLowerCase(),
      affected.length + " districts affected; " + losses + " residents lost.",
      site,
    );
  }
}

const distance = (a: number, b: number) =>
  Math.abs((a % columns) - (b % columns)) +
  Math.abs(Math.floor(a / columns) - Math.floor(b / columns));
function toward(w: EmpireWorld, from: number, to: number): number {
  if (from === to) return from;
  const queue = [from];
  const first = new Map<number, number>([[from, from]]);
  for (let k = 0; k < queue.length; k++) {
    const current = queue[k]!;
    for (const n of neighbours(current)) {
      if (w.districts[n]!.height <= 0 || first.has(n)) continue;
      const next = current === from ? n : first.get(current)!;
      if (n === to) return next;
      first.set(n, next);
      queue.push(n);
    }
  }
  return from;
}
function advanceExpeditions(w: EmpireWorld): void {
  function mobilize(id: RealmId): Expedition {
    const count = Math.min(
      w.realms[id].people,
      Math.max(1, Math.ceil(w.rules.factions[id].founders * 0.3)),
    );
    return {
      site: seats[id],
      origin: seats[id],
      headcount: count,
      hp: count * bodies[w.rules.factions[id].species].health,
      firstClash: true,
    };
  }
  const parties: [Expedition, Expedition] = w.expeditions
    ? [{ ...w.expeditions[0] }, { ...w.expeditions[1] }]
    : [mobilize(0), mobilize(1)];
  if (!w.expeditions)
    log(
      w,
      "Contact",
      "The expeditions depart",
      "Both realms send a party across the island.",
      seats[0],
    );
  w.expeditions = parties;
  for (const id of [0, 1] as const) {
    const p = parties[id],
      r = w.realms[id];
    p.headcount = Math.min(p.headcount, r.people);
    p.hp = Math.min(
      p.hp,
      p.headcount * bodies[w.rules.factions[id].species].health,
    );
    p.origin = p.site;
  }
  if (parties.some((p) => p.hp <= 0)) return;
  for (const id of [0, 1] as const) {
    const enemy = parties[id === 0 ? 1 : 0],
      p = parties[id],
      f = w.rules.factions[id];
    const pace =
      f.trait === "Swift" ? 2 : f.trait === "Slow" && w.tick % 2 ? 0 : 1;
    for (
      let i = 0;
      i < pace && distance(p.site, enemy.site) > bodies[f.species].reach;
      i++
    )
      p.site = toward(w, p.site, enemy.site);
  }
  // Resolve both sides from the same pre-clash state.
  const damage = ([0, 1] as const).map((id) => {
    const p = parties[id],
      f = w.rules.factions[id],
      body = bodies[f.species];
    if (distance(parties[0].site, parties[1].site) > body.reach) return 0;
    const strength = ["Strong", "Giant", "Fierce"].includes(f.trait)
      ? 1.45
      : f.trait === "Weak"
        ? 0.65
        : 1;
    return Math.max(
      1,
      Math.round(
        body.power *
          Math.sqrt(p.headcount) *
          strength *
          (0.85 + 0.3 * noise(w.seed, w.tick, id)),
      ),
    );
  });
  if (!damage.some(Boolean)) return;
  if (parties[0].firstClash) {
    log(
      w,
      "Contact",
      "The expeditions meet",
      "Both parties engage within reach.",
      parties[0].site,
    );
    parties[0].firstClash = false;
  }
  for (const id of [0, 1] as const) {
    const p = parties[id],
      f = w.rules.factions[id],
      body = bodies[f.species],
      before = p.headcount;
    p.hp = Math.max(0, p.hp - damage[id === 0 ? 1 : 0]!);
    p.headcount = Math.ceil(p.hp / body.health);
    w.realms[id].people -= before - p.headcount;
    if (!w.realms[id].people)
      for (const d of w.districts) if (d.owner === id) d.owner = null;
    if (!p.hp)
      log(
        w,
        "Contact",
        f.name + " loses its expedition",
        "The last member fell in district " + (p.site + 1) + ".",
        p.site,
      );
  }
}
