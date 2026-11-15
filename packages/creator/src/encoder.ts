import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createRequire } from "node:module";
import { access, readdir, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { ensureDirectory } from "./fs-utils.js";
import { runProcess } from "./process-utils.js";
import type { EncoderDiscovery, RecorderConfig, SegmentRecord } from "./types.js";

const require = createRequire(import.meta.url);
const ffmpegStatic = require("ffmpeg-static") as string | null;
const ffprobeStatic = require("ffprobe-static") as { path: string };

function executableFromPath(name: string): string {
  return process.platform === "win32" ? `${name}.exe` : name;
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

async function resolveExecutable(explicit: string | undefined, environment: string | undefined, bundled: string | undefined, name: string): Promise<string> {
  for (const candidate of [explicit, environment, bundled]) {
    if (candidate && await exists(candidate)) return resolve(candidate);
  }
  const pathName = executableFromPath(name);
  const check = await runProcess(pathName, ["-version"]).catch(() => undefined);
  if (check?.code === 0) return pathName;
  throw new Error(`${name} was not found. Set ${name.toUpperCase()}_PATH or install package dependencies.`);
}

export async function discoverEncoder(config: Pick<RecorderConfig, "encoderPath" | "ffprobePath"> = {}): Promise<EncoderDiscovery> {
  const ffmpegPath = await resolveExecutable(config.encoderPath, process.env.OMNIWORLD_FFMPEG_PATH, ffmpegStatic ?? undefined, "ffmpeg");
  const ffprobePath = await resolveExecutable(config.ffprobePath, process.env.OMNIWORLD_FFPROBE_PATH, ffprobeStatic.path, "ffprobe");
  const [versionResult, encodersResult, filtersResult] = await Promise.all([
    runProcess(ffmpegPath, ["-version"]),
    runProcess(ffmpegPath, ["-hide_banner", "-encoders"]),
    runProcess(ffmpegPath, ["-hide_banner", "-filters"]),
  ]);
  if (versionResult.code !== 0 || encodersResult.code !== 0) throw new Error(`FFmpeg discovery failed: ${versionResult.stderr || encodersResult.stderr}`);
  if (!/\bdrawtext\b/u.test(filtersResult.stdout + filtersResult.stderr)) throw new Error("FFmpeg build lacks drawtext; visible frame stamps are required.");
  const availableVideoEncoders = encodersResult.stdout.split(/\r?\n/u)
    .filter((line) => /^\s*V/u.test(line))
    .map((line) => line.trim().split(/\s+/u)[1])
    .filter((value): value is string => Boolean(value));
  const selectedVideoEncoder = availableVideoEncoders.includes("libx264") ? "libx264" : availableVideoEncoders.includes("mpeg4") ? "mpeg4" : "";
  if (!selectedVideoEncoder) throw new Error("FFmpeg has neither libx264 nor mpeg4 video encoding support.");
  return {
    ffmpegPath,
    ffprobePath,
    version: versionResult.stdout.split(/\r?\n/u)[0] ?? "unknown",
    selectedVideoEncoder,
    availableVideoEncoders,
  };
}

export function estimateStorage(durationSeconds: number, videoBitrate: string, safetyFactor = 1.15): { recordingBytes: number; masterBytes: number; temporaryBytes: number; totalBytes: number } {
  const match = /^(\d+(?:\.\d+)?)([kKmMgG])?$/u.exec(videoBitrate);
  if (!match) throw new Error(`Unsupported bitrate: ${videoBitrate}`);
  const value = Number(match[1]);
  const suffix = match[2]?.toLowerCase();
  const multiplier = suffix === "g" ? 1_000_000_000 : suffix === "m" ? 1_000_000 : suffix === "k" ? 1_000 : 1;
  const recordingBytes = Math.ceil(value * multiplier / 8 * durationSeconds * safetyFactor);
  const masterBytes = recordingBytes;
  const temporaryBytes = Math.ceil(recordingBytes * 0.35);
  return { recordingBytes, masterBytes, temporaryBytes, totalBytes: recordingBytes + masterBytes + temporaryBytes };
}

export interface EncoderHandle {
  child: ChildProcessWithoutNullStreams;
  completion: Promise<{ code: number; stderr: string }>;
  requestStop(): void;
  terminate(): void;
}

export async function startSyntheticEncoder(config: Required<Pick<RecorderConfig, "width" | "height" | "frameRate" | "segmentSeconds" | "videoBitrate" | "keyframeSeconds">> & Pick<RecorderConfig, "syntheticDurationSeconds" | "realtime">, discovery: EncoderDiscovery, segmentDirectory: string): Promise<EncoderHandle> {
  await ensureDirectory(segmentDirectory);
  const drawText = "drawtext=text='OMNIWORLD  FRAME %{n}':x=(w-text_w)/2:y=(h-text_h)/2:fontsize=h/12:fontcolor=white:box=1:boxcolor=black@0.72:boxborderw=20";
  const source = `testsrc2=size=${config.width}x${config.height}:rate=${config.frameRate}`;
  const args = ["-hide_banner", "-loglevel", "warning"];
  if (config.realtime) args.push("-re");
  args.push("-f", "lavfi", "-i", source);
  if (config.syntheticDurationSeconds !== undefined) args.push("-t", config.syntheticDurationSeconds.toFixed(6));
  args.push(
    "-vf", drawText,
    "-an",
    "-c:v", discovery.selectedVideoEncoder,
    ...(discovery.selectedVideoEncoder === "libx264" ? ["-preset", "veryfast", "-pix_fmt", "yuv420p"] : ["-pix_fmt", "yuv420p"]),
    "-b:v", config.videoBitrate,
    "-g", String(Math.max(1, Math.round(config.frameRate * config.keyframeSeconds))),
    "-keyint_min", String(Math.max(1, Math.round(config.frameRate * config.keyframeSeconds))),
    "-sc_threshold", "0",
    "-force_key_frames", `expr:gte(t,n_forced*${config.keyframeSeconds})`,
    "-f", "segment",
    "-segment_time", String(config.segmentSeconds),
    "-reset_timestamps", "1",
    "-segment_format", "matroska",
    join(segmentDirectory, "segment-%05d.mkv"),
  );
  const child = spawn(discovery.ffmpegPath, args, { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => { stderr += chunk; });
  const completion = new Promise<{ code: number; stderr: string }>((resolveCompletion, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolveCompletion({ code: code ?? -1, stderr }));
  });
  return {
    child,
    completion,
    requestStop: () => { if (!child.killed && child.stdin.writable) child.stdin.write("q\n"); },
    terminate: () => { if (!child.killed) child.kill("SIGKILL"); },
  };
}

export async function probeMedia(ffprobePath: string, path: string): Promise<{ durationSeconds: number; width?: number; height?: number; frameRate?: number; sizeBytes: number }> {
  const result = await runProcess(ffprobePath, ["-v", "error", "-show_entries", "format=duration:stream=width,height,avg_frame_rate", "-of", "json", path]);
  if (result.code !== 0) throw new Error(result.stderr.trim() || `Unable to probe ${path}`);
  const parsed = JSON.parse(result.stdout) as { format?: { duration?: string }; streams?: Array<{ width?: number; height?: number; avg_frame_rate?: string }> };
  const stream = parsed.streams?.find((candidate) => candidate.width !== undefined);
  const [numerator, denominator] = (stream?.avg_frame_rate ?? "0/1").split("/").map(Number);
  return {
    durationSeconds: Number(parsed.format?.duration ?? 0),
    ...(stream?.width !== undefined ? { width: stream.width } : {}),
    ...(stream?.height !== undefined ? { height: stream.height } : {}),
    ...(numerator !== undefined && denominator ? { frameRate: numerator / denominator } : {}),
    sizeBytes: (await stat(path)).size,
  };
}

export async function scanSegments(segmentDirectory: string, ffprobePath: string, segmentSeconds: number): Promise<SegmentRecord[]> {
  const names = (await readdir(segmentDirectory).catch(() => [] as string[])).filter((name) => /^segment-\d+\.mkv$/u.test(name)).sort();
  const records: SegmentRecord[] = [];
  for (const name of names) {
    const ordinal = Number(/(\d+)/u.exec(basename(name))?.[1] ?? records.length);
    const path = join(segmentDirectory, name);
    try {
      const probe = await probeMedia(ffprobePath, path);
      records.push({ ordinal, path, startPresentationTimestampMs: ordinal * segmentSeconds * 1000, endPresentationTimestampMs: ordinal * segmentSeconds * 1000 + probe.durationSeconds * 1000, status: "finalized", durationSeconds: probe.durationSeconds, sizeBytes: probe.sizeBytes });
    } catch (error) {
      records.push({ ordinal, path, startPresentationTimestampMs: ordinal * segmentSeconds * 1000, endPresentationTimestampMs: (ordinal + 1) * segmentSeconds * 1000, status: "incomplete", probeError: error instanceof Error ? error.message : String(error) });
    }
  }
  return records;
}
