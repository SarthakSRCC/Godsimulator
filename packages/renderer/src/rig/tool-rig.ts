import type { Point } from "../types";

export interface ToolRigPose {
  readonly pivot: Point;
  readonly handA: Point;
  readonly handB: Point;
  readonly elbowA: Point;
  readonly elbowB: Point;
  readonly toolEnd: Point;
  readonly handleAngle: number;
  readonly impact: boolean;
}

const smoothstep = (value: number): number => value * value * (3 - 2 * value);

/** Both hands and the tool share one pivot; impact is held briefly at the work surface. */
export function solveToolPose(chest: Point, phase: number, scale: number, facing: -1 | 1): ToolRigPose {
  const strike = (Math.cos(phase) + 1) / 2;
  const handleAngle = (-1.15 + (0.45 + 1.15) * smoothstep(strike)) * facing;
  const pivot = { x: chest.x + facing * 5 * scale, y: chest.y + 6 * scale };
  const handA = { x: pivot.x + Math.sin(handleAngle) * 6 * scale, y: pivot.y - Math.cos(handleAngle) * 6 * scale };
  const handB = { x: pivot.x + Math.sin(handleAngle) * 12 * scale, y: pivot.y - Math.cos(handleAngle) * 12 * scale };
  const toolEnd = { x: pivot.x + Math.sin(handleAngle) * 29 * scale, y: pivot.y - Math.cos(handleAngle) * 29 * scale };
  const elbowA = { x: (chest.x + handA.x) * 0.5 - facing * 5, y: (chest.y + handA.y) * 0.5 + 4 };
  const elbowB = { x: (chest.x + handB.x) * 0.5 + facing * 4, y: (chest.y + handB.y) * 0.5 + 6 };
  return { pivot, handA, handB, elbowA, elbowB, toolEnd, handleAngle, impact: strike > 0.92 };
}
