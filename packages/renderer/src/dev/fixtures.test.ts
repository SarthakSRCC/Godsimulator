import { describe, expect, it } from "vitest";
import { createComparisonFixture, createPerformanceFixture, createValleyFixture } from "./fixtures";

describe("renderer development fixtures", () => {
  it("keeps depleted water and crop state visibly linked", () => {
    const snapshot = createValleyFixture({ tick: 200, depleted: true, ridgeRaised: true });
    expect(snapshot.conditions.waterLevel).toBeLessThan(0.35);
    expect(snapshot.conditions.cropHealth).toBeLessThan(0.38);
    expect(snapshot.ridge?.raised).toBe(true);
    expect(snapshot.locations.filter((location) => location.kind === "farm").every((location) => location.depleted)).toBe(true);
  });

  it("uses a paired city coordinate system for synchronized comparison", () => {
    const snapshot = createComparisonFixture(42);
    const aya = snapshot.residents.find((resident) => resident.id === "aya");
    const em = snapshot.residents.find((resident) => resident.id === "em");
    expect(aya?.position).toEqual(em?.position);
    expect(snapshot.cities).toHaveLength(2);
  });

  it("reproduces the requested 50,000-resident performance scene", () => {
    expect(createPerformanceFixture().residents).toHaveLength(50000);
  });
});
