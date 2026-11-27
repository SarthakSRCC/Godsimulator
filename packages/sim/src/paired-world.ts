import { forkWorld, loadWorld, saveWorld, step } from "./world.js";
import type { RidgeSiteId, World } from "./types.js";

export type ValleyChoice = RidgeSiteId | "leave-unchanged";

export interface PairedWorldState {
  readonly checkpointId: string;
  readonly checkpoint: string;
  readonly choice: ValleyChoice;
  readonly committedAtTick: number;
  readonly control: World;
  readonly treatment: World;
}

function checkpointId(save: string): string {
  const parsed = JSON.parse(save) as { checksum?: string; world?: { tick?: number } };
  if (!parsed.checksum || !Number.isSafeInteger(parsed.world?.tick)) throw new Error("Invalid paired-world checkpoint");
  return `valley-${parsed.world!.tick}-${parsed.checksum.slice(0, 16)}`;
}

/**
 * Owns a control/treatment pair created from one serialized pre-choice world.
 * Every advance is transactional: neither branch is published unless both finish.
 */
export class PairedValley {
  private stateValue: PairedWorldState | undefined;

  get state(): PairedWorldState | undefined {
    return this.stateValue;
  }

  createCheckpoint(world: World): { id: string; save: string } {
    const save = saveWorld(world);
    return { id: checkpointId(save), save };
  }

  confirm(checkpoint: string, expectedCheckpointId: string, choice: ValleyChoice): boolean {
    const id = checkpointId(checkpoint);
    if (id !== expectedCheckpointId) throw new Error("The valley changed after this preview. Choose a site again.");
    if (this.stateValue) {
      if (this.stateValue.checkpointId === id && this.stateValue.choice === choice) return false;
      throw new Error("A valley choice is already active. Use Try another history first.");
    }
    const control = loadWorld(checkpoint);
    let treatment = loadWorld(checkpoint);
    if (choice !== "leave-unchanged") {
      treatment = forkWorld(treatment);
      treatment = step(treatment, { type: "raise-ridge", siteId: choice, id: `choice:${id}:${choice}` }).world;
    }
    this.stateValue = {
      checkpointId: id,
      checkpoint,
      choice,
      committedAtTick: control.tick,
      control,
      treatment,
    };
    return true;
  }

  advance(ticks: number): void {
    const pair = this.stateValue;
    if (!pair) throw new Error("No paired valley choice is active.");
    const controlBefore = saveWorld(pair.control);
    const treatmentBefore = saveWorld(pair.treatment);
    try {
      const control = step(loadWorld(controlBefore), { type: "advance-time", ticks }).world;
      const treatment = step(loadWorld(treatmentBefore), { type: "advance-time", ticks }).world;
      if (control.tick !== treatment.tick) throw new Error("Paired valley ticks diverged.");
      this.stateValue = { ...pair, control, treatment };
    } catch (error) {
      this.stateValue = { ...pair, control: loadWorld(controlBefore), treatment: loadWorld(treatmentBefore) };
      throw error;
    }
  }

  retry(choice: ValleyChoice): void {
    const pair = this.stateValue;
    if (!pair) throw new Error("No intervention checkpoint is available.");
    this.stateValue = undefined;
    this.confirm(pair.checkpoint, pair.checkpointId, choice);
  }

  clear(): void {
    this.stateValue = undefined;
  }
}
