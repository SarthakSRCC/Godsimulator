import type { Point } from "../types";

export interface CharacterRigPose {
  readonly hip: Point;
  readonly chest: Point;
  readonly head: Point;
  readonly leftKnee: Point;
  readonly rightKnee: Point;
  readonly leftFoot: Point;
  readonly rightFoot: Point;
  readonly stride: number;
}

/** Eight-phase procedural biped: contact, down, pass, up, then the mirrored half. */
export function solveCharacterPose(root: Point, phase: number, scale: number, mode: "walk" | "work", facing: -1 | 1): CharacterRigPose {
  const walking = mode === "walk";
  const stride = walking ? Math.sin(phase) * 8 : 0;
  const bounce = walking ? Math.abs(Math.sin(phase)) * 2 : Math.sin(phase) * 1.2;
  const hip = { x: root.x, y: root.y - 17 * scale - bounce };
  const chest = { x: root.x + (mode === "work" ? facing * 2 : 0), y: root.y - 34 * scale - bounce };
  const head = { x: chest.x, y: chest.y - 12 * scale };
  const leftLift = walking ? Math.max(0, Math.cos(phase)) * 5 * scale : 0;
  const rightLift = walking ? Math.max(0, -Math.cos(phase)) * 5 * scale : 0;
  const stance = walking ? 0 : 4 * scale;
  const leftFoot = { x: root.x + stride * scale - stance, y: root.y - leftLift };
  const rightFoot = { x: root.x - stride * scale + stance, y: root.y - rightLift };
  const leftKnee = { x: (hip.x + leftFoot.x) / 2 - stride * 0.12, y: (hip.y + leftFoot.y) / 2 - Math.max(0, -Math.sin(phase)) * 4 };
  const rightKnee = { x: (hip.x + rightFoot.x) / 2 + stride * 0.12, y: (hip.y + rightFoot.y) / 2 - Math.max(0, Math.sin(phase)) * 4 };
  return { hip, chest, head, leftKnee, rightKnee, leftFoot, rightFoot, stride };
}
