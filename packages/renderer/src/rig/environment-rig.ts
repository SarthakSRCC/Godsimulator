import type { Point } from "../types";

export function vegetationSway(time: number, wind: Readonly<Point>, reducedMotion: boolean): number {
  return reducedMotion ? 0 : Math.sin(time * 2.2) * (wind.x * 5 + wind.y * 2);
}

export function waterDashOffset(time: number, flow: number): number {
  return -(time * 24 * flow) % 38;
}

export function smokePosition(origin: Point, time: number, index: number, wind: Readonly<Point>): Point & { readonly radius: number; readonly opacity: number } {
  const age = ((time * 0.15 + index * 0.2) % 1 + 1) % 1;
  const drift = age * 45;
  return {
    x: origin.x + wind.x * drift + Math.sin(index * 4) * 3,
    y: origin.y - drift + wind.y * drift * 0.3,
    radius: 4 + age * 9,
    opacity: 1 - age
  };
}
