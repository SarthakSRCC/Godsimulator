import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  exportSession,
  extractInspectionFrames,
  inspectEncodedVideo,
  startSession,
} from "../dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes("--quick");
const outputRoot = resolve(here, "..", ".demo-output");
await mkdir(outputRoot, { recursive: true });
const profile = quick
  ? { width: 640, height: 360, frameRate: 12, segmentSeconds: 2, syntheticDurationSeconds: 5.2, videoBitrate: "1M", keyframeSeconds: 1 }
  : { width: 1920, height: 1080, frameRate: 60, segmentSeconds: 60, syntheticDurationSeconds: 125, videoBitrate: "12M", keyframeSeconds: 2 };
const session = await startSession({
  rootDirectory: outputRoot,
  sessionId: `${quick ? "synthetic-quick" : "synthetic-1080p60-two-boundaries"}-${Date.now()}`,
  branch: "codex/creator-studio",
  seed: "creator-demo-2026",
  ...profile,
});
const totalFrames = Math.round(profile.syntheticDurationSeconds * profile.frameRate);
for (let frameNumber = 0; frameNumber < totalFrames; frameNumber += 1) {
  const pts = frameNumber * 1000 / profile.frameRate;
  await session.submitFrame({
    frameNumber,
    presentationTimestampMs: pts,
    camera: { mode: "world", visibleSubjectIds: pts < profile.segmentSeconds * 1000 ? ["resident-visible"] : [] },
  }, frameNumber * 10);
  if (frameNumber === Math.round(profile.frameRate * profile.segmentSeconds * 0.75)) await session.bookmark("Boundary-spanning highlight");
  if (frameNumber === Math.round(profile.frameRate * profile.segmentSeconds * 0.4)) {
    await session.submitEvent({
      id: "event-visible", tick: frameNumber * 10, type: "migration", title: "A household reaches the harbor",
      description: "The household completed a traced migration to the harbor.", significance: 82,
      subjects: ["resident-visible"], observedChanges: { settlement: "harbor" }, contributingEventIds: ["event-road-opened"],
    });
  }
  if (frameNumber === Math.round(profile.frameRate * profile.segmentSeconds * 1.4)) {
    await session.submitEvent({
      id: "event-off-camera", tick: frameNumber * 10, type: "flood", title: "The eastern bridge floods",
      description: "Water crossed the eastern bridge while the camera faced the capital.", significance: 95,
      subjects: ["bridge-east"], observedChanges: { passable: false }, replayReference: { checkpointId: "checkpoint-before-flood", tick: frameNumber * 10 - 1, integrityHash: "demo-replay-hash" },
    });
  }
  if (frameNumber === Math.round(profile.frameRate * profile.segmentSeconds * 1.7)) await session.setManualCamera(true);
  if (frameNumber === Math.round(profile.frameRate * profile.segmentSeconds * 1.9)) await session.setManualCamera(false);
}
const summary = await session.stop();
const exported = await exportSession(session.id);
const inspection = await inspectEncodedVideo(summary.health.encoder.ffmpegPath, summary.health.encoder.ffprobePath, exported.masterPath);
const inspectionTimes = quick ? [0.25, 2.05, 4.5] : [0.5, 60.1, 120.1];
const inspectionFrames = await extractInspectionFrames(summary.health.encoder.ffmpegPath, exported.masterPath, join(exported.exportDirectory, "inspection"), inspectionTimes);
const report = {
  profile,
  sessionId: session.id,
  storageEstimate: session.storageEstimate,
  health: summary.health,
  segments: summary.segments,
  recoveryGaps: summary.gaps,
  export: exported,
  inspection,
  inspectionFrames,
  longRunTargets: quick ? ["1080p60", "two 60-second boundaries", "ten-hour endurance remains unverified"] : ["ten-hour endurance remains unverified"],
};
const reportPath = join(exported.exportDirectory, "demo-report.json");
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ reportPath, ...report }, null, 2));
