import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createWorld, saveWorld } from "../packages/sim/dist/index.js";
import { createSociety, DEFAULT_RULES, getPreset, stepSociety } from "../packages/modern/dist/src/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = join(root, "artifacts");
const saves = join(artifacts, "scenario-saves");
const sample = join(artifacts, "sample-recording", "reels-vs-games-ui-2038");
const sourceRecording = process.env.OMNIWORLD_SAMPLE_RECORDING;
const ffmpeg = join(root, "node_modules", "ffmpeg-static", "ffmpeg.exe");
const ffprobe = join(root, "packages", "creator", "node_modules", "ffprobe-static", "bin", "win32", "x64", "ffprobe.exe");

async function run(command, args) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolveRun({ stdout, stderr }) : reject(new Error(stderr || `${command} exited ${code}`)));
  });
}

async function probe(path) {
  const { stdout } = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height,avg_frame_rate", "-of", "json", path]);
  return JSON.parse(stdout);
}

await mkdir(saves, { recursive: true });
await writeFile(join(saves, "living-valley-original-1042.omniworld-save.json"), `${saveWorld(createWorld("living-valley-1042"))}\n`, "utf8");

const preset = getPreset("reels-vs-games", 2038, 60);
const common = createSociety(preset.seed);
const leftRules = { ...DEFAULT_RULES, ...preset.left.rules, externalShocks: structuredClone(preset.externalShocks ?? []) };
const rightRules = { ...DEFAULT_RULES, ...preset.right.rules, externalShocks: structuredClone(preset.externalShocks ?? []) };
let left = structuredClone(common);
let right = structuredClone(common);
for (let tick = 0; tick < preset.ticks; tick += 1) {
  left = stepSociety(left, leftRules);
  right = stepSociety(right, rightRules);
}
const pairedSave = {
  saveVersion: 1,
  engine: "@omniworld/modern-society",
  scenarioId: "reels-vs-games",
  seed: preset.seed,
  pairedCheckpoint: "paired-common-checkpoint",
  ticks: preset.ticks,
  left: { name: "Lumen", rules: leftRules, state: left },
  right: { name: "Orbit", rules: rightRules, state: right },
};
await writeFile(join(saves, "reels-vs-games-2038-tick-60.omniworld-paired-save.json"), `${JSON.stringify(pairedSave)}\n`, "utf8");

if (sourceRecording) {
  await mkdir(sample, { recursive: true });
  await cp(sourceRecording, sample, { recursive: true, force: true });
  const manifestPath = join(sample, "recording-session.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const frames = (await readFile(join(sample, "frame-index.ndjson"), "utf8")).split(/\r?\n/u).filter(Boolean).map(JSON.parse);
  const finalized = manifest.segments.filter((segment) => segment.status === "finalized");
  const finalizedOrdinals = new Set(finalized.map((segment) => segment.ordinal));
  const framesPerSegment = manifest.frameRate * manifest.segmentSeconds;
  for (const [index, bookmark] of manifest.bookmarks.entries()) {
    const nearest = frames.filter((frame) => finalizedOrdinals.has(frame.segmentOrdinal)).reduce((best, frame) => !best
      || Math.abs(frame.presentationTimestampMs - bookmark.presentationMilliseconds) < Math.abs(best.presentationTimestampMs - bookmark.presentationMilliseconds)
      ? frame : best, undefined);
    const precedingFrames = finalized.filter((segment) => segment.ordinal < nearest.segmentOrdinal).reduce((sum, segment) => sum + segment.frames, 0);
    bookmark.sourceFrame = nearest.frame;
    bookmark.mediaMilliseconds = (precedingFrames + nearest.frame - nearest.segmentOrdinal * framesPerSegment) / manifest.frameRate * 1000;
    const highlight = join(sample, `highlight-${String(index + 1).padStart(2, "0")}.mp4`);
    const start = Math.max(0, bookmark.mediaMilliseconds / 1000 - 0.6);
    await run(ffmpeg, ["-y", "-ss", start.toFixed(3), "-i", join(sample, "master.mp4"), "-t", "2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", highlight]);
    await run(ffmpeg, ["-v", "error", "-i", highlight, "-map", "0:v:0", "-f", "null", "-"]);
  }
  manifest.masterPath = "master.mp4";
  manifest.highlightPaths = manifest.bookmarks.map((_, index) => `highlight-${String(index + 1).padStart(2, "0")}.mp4`);
  manifest.segments = manifest.segments.map((segment) => ({ ...segment, path: join("segments", `segment-${String(segment.ordinal).padStart(3, "0")}.mp4`) }));
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await writeFile(join(sample, "chapters.txt"), `${manifest.bookmarks.map((bookmark) => `${(bookmark.mediaMilliseconds / 1000).toFixed(3)} ${bookmark.note} [event=${bookmark.eventId ?? "manual"} tick=${bookmark.tick} capture=${(bookmark.presentationMilliseconds / 1000).toFixed(3)}s]`).join("\n")}\n`, "utf8");
  const verification = {
    source: relative(root, sourceRecording),
    sessionId: manifest.sessionId,
    scenarioId: manifest.scenarioId,
    seed: 2038,
    recordedWallClockMs: new Date(manifest.stoppedAt).getTime() - new Date(manifest.createdAt).getTime(),
    droppedFramesObservedInUi: 39,
    master: await probe(join(sample, "master.mp4")),
    highlights: await Promise.all(manifest.highlightPaths.map((path) => probe(join(sample, path)))),
    bookmarks: manifest.bookmarks,
  };
  await writeFile(join(sample, "delivery-verification.json"), `${JSON.stringify(verification, null, 2)}\n`, "utf8");
}

console.log(`Integration artifacts finalized in ${artifacts}`);
