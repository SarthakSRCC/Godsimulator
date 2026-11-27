import { neighbours, type EmpireWorld, type RealmId } from "./empires.js";
export const powerNames = [
  "Expand border",
  "Reduce border",
  "Assign king",
  "Whisper of peace",
  "Found clan",
  "Create language",
  "Copy language",
] as const;
export type Power = (typeof powerNames)[number];
export function castPower(
  world: EmpireWorld,
  power: Power,
  site: number,
  source: RealmId | null,
  citizenId?: number,
): EmpireWorld {
  const district = world.districts[site];
  if (!district) return world;
  let w = world,
    detail = "";
  if (power === "Expand border" || power === "Reduce border") {
    const owner = power === "Expand border" ? source : null;
    if (
      power === "Expand border" &&
      (source === null ||
        district.owner !== null ||
        !world.realms[source].people ||
        district.height <= 0)
    )
      return world;
    if (owner === district.owner) return world;
    const districts = world.districts.slice();
    districts[site] = { ...district, owner };
    w = { ...world, districts };
    detail =
      power === "Expand border"
        ? world.rules.factions[source!].name + " gains the selected district."
        : "The district is now unclaimed.";
  } else if (power === "Assign king") {
    if (district.owner === null) return world;
    const realm = district.owner,
      r = world.realms[realm];
    const nearby = [site, ...neighbours(site)];
    const candidate = world.lives.living.find(
      (p) =>
        p.realm === realm &&
        nearby.includes(p.site) &&
        (citizenId === undefined || p.id === citizenId),
    );
    if (!candidate || world.lives.rulers[realm] === candidate.id) return world;
    const rulers: [number | null, number | null] = [...world.lives.rulers];
    rulers[realm] = candidate.id;
    const realms: EmpireWorld["realms"] = [...world.realms];
    realms[realm] = {
      ...r,
      ruler: candidate.name,
      reign: 0,
      line: [...r.line, candidate.name],
    };
    w = { ...world, realms, lives: { ...world.lives, rulers } };
    detail =
      candidate.name +
      " replaces " +
      r.ruler +
      ". The former ruler remains a resident.";
  } else if (
    power === "Found clan" ||
    power === "Create language" ||
    power === "Copy language"
  ) {
    if (district.owner === null) return world;
    const people = world.lives.living.filter(
      (p) => p.site === site && p.realm === district.owner,
    );
    const target = people.find((p) => p.id === citizenId) ?? people[0];
    if (!target) return world;
    const language = world.sequence + 3;
    const living = world.lives.living.map((p) => {
      if (power === "Found clan")
        return p.id === target.id ? { ...p, clan: world.sequence + 1 } : p;
      if (!people.includes(p)) return p;
      return {
        ...p,
        language,
        dialect: power === "Copy language" ? target.dialect : language,
      };
    });
    detail =
      power === "Found clan"
        ? target.name + " founds a new clan. Descendants inherit the clan."
        : power === "Copy language"
          ? "Language " +
            target.language +
            " branches into language " +
            language +
            " in this settlement."
          : "Residents of this settlement begin language " + language + ".";
    w = { ...world, lives: { ...world.lives, living } };
  } else {
    if (
      source === null ||
      district.owner === null ||
      district.owner === source ||
      !world.realms[source].people ||
      !world.realms[district.owner].people ||
      world.peace
    )
      return world;
    w = { ...world, peace: true };
    detail =
      "The two realms end hostilities. Their existing borders and trade remain.";
  }
  return {
    ...w,
    sequence: w.sequence + 1,
    history: [
      {
        id: w.sequence + 1,
        kind: "Crown",
        year: 1 + Math.floor(w.tick / 4),
        district: site,
        title: power,
        detail,
      },
      ...w.history,
    ],
  };
}
