import type { CameraShot, Director, DirectorContext, DirectorDecision, HistoricalEvent } from "./types.js";

export interface OfflineDirectorOptions {
  dramaThreshold?: number;
  shotHoldSeconds?: number;
  frameRate?: number;
}

export class OfflineDirector implements Director {
  readonly kind = "offline" as const;
  private readonly dramaThreshold: number;
  private readonly shotHoldMs: number;
  private manual = false;
  private manualSinceTick = 0;
  private lastEventType = "";
  private lastEventTick = Number.NEGATIVE_INFINITY;

  constructor(options: OfflineDirectorOptions = {}) {
    this.dramaThreshold = options.dramaThreshold ?? 75;
    this.shotHoldMs = (options.shotHoldSeconds ?? 4) * 1000;
  }

  setManualCamera(active: boolean, tick: number): void {
    this.manual = active;
    if (active) this.manualSinceTick = tick;
  }

  score(event: HistoricalEvent): number {
    const base = event.significance ?? 0;
    const subjectWeight = Math.min(12, event.subjects.length * 3);
    const causalWeight = Math.min(10, (event.contributingEventIds?.length ?? 0) * 2);
    const observedWeight = Math.min(8, Object.keys(event.observedChanges ?? {}).length * 2);
    const duplicatePenalty = event.type === this.lastEventType && event.tick - this.lastEventTick < 300 ? 20 : 0;
    return Math.max(0, Math.min(100, base + subjectWeight + causalWeight + observedWeight - duplicatePenalty));
  }

  consider(event: HistoricalEvent, context: DirectorContext): DirectorDecision {
    if (this.manual) return { score: 0, action: "manual", reason: `Manual camera active since tick ${this.manualSinceTick}`, needsReplay: false };
    const score = this.score(event);
    const heldForMs = context.currentShot ? context.presentationTimestampMs - context.currentShot.startPresentationTimestampMs : Number.POSITIVE_INFINITY;
    if (context.currentShot && heldForMs < this.shotHoldMs) return { score, action: "hold", eventId: event.id, reason: `Holding ${context.currentShot.id} for coherent action`, needsReplay: false };
    if (score < this.dramaThreshold) return { score, action: "ignore", eventId: event.id, reason: `Score ${score} below threshold ${this.dramaThreshold}`, needsReplay: false };
    this.lastEventType = event.type;
    this.lastEventTick = event.tick;
    const subjectId = [...event.subjects].sort()[0];
    const visible = subjectId !== undefined && context.visibleSubjectIds.includes(subjectId);
    if (subjectId && visible) return { score, action: "follow", eventId: event.id, subjectId, reason: `Highest stable subject ${subjectId} is visible`, needsReplay: false };
    return { score, action: "bookmark", eventId: event.id, ...(subjectId ? { subjectId } : {}), reason: "Significant event occurred outside the recorded view", needsReplay: true };
  }
}

export abstract class CloudDirectorAdapter implements Director {
  readonly kind = "cloud" as const;
  abstract setManualCamera(active: boolean, tick: number, ptsMs: number): void;
  abstract consider(event: HistoricalEvent, context: DirectorContext): DirectorDecision;
}

export function closeShot(shot: CameraShot, tick: number, ptsMs: number): CameraShot {
  return { ...shot, endTick: tick, endPresentationTimestampMs: ptsMs };
}
