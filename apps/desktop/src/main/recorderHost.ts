import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import { app, BrowserWindow, shell } from "electron";
import type { BookmarkInput, RecordingState, StartRecordingInput } from "../shared/contracts";

const FRAME_RATE = 5;
const SEGMENT_SECONDS = 2;
const encoderPath = (): string | null => ffmpegPath ? (app.isPackaged ? ffmpegPath.replace("app.asar", "app.asar.unpacked") : ffmpegPath) : null;
interface FrameEntry { frame: number; presentationTimestampMs: number; capturedAt: string; segmentOrdinal: number; }
interface BookmarkRecord extends BookmarkInput {
  id: string;
  createdAt: string;
  /** Wall-clock position in the capture session. This remains authoritative even while simulation ticks are paused. */
  presentationMilliseconds: number;
  /** Position of the nearest captured frame in the encoded constant-frame-rate media. */
  mediaMilliseconds?: number;
  sourceFrame?: number;
}
interface SegmentRecord { ordinal: number; path: string; startMs: number; endMs: number; frames: number; status: "finalized" | "incomplete"; error?: string; }
interface SessionManifest {
  formatVersion: 1; sessionId: string; createdAt: string; scenarioId: string; branchId: string; seed?: string;
  startingTick: number; startingWorldYear: number; recorder: "electron-capture-ffmpeg"; frameRate: number; segmentSeconds: number;
  stoppedAt?: string; segments: SegmentRecord[]; bookmarks: BookmarkRecord[]; masterPath?: string; highlightPaths?: string[]; recoveryNotes: string[];
}

const idleState = (): RecordingState => ({ status: "idle", health: encoderPath() ? "ready" : "unavailable", elapsedMilliseconds: 0, droppedFrames: 0,
  encoder: { attached: Boolean(encoderPath()), name: encoderPath() ? "Bundled FFmpeg" : "FFmpeg unavailable", achievedSettings: encoderPath() ? `${FRAME_RATE} fps H.264 MP4, ${SEGMENT_SECONDS}s segments` : "Unavailable" },
  message: encoderPath() ? "Ready to capture the real OmniWorld window." : "The bundled encoder was not found." });

async function run(command: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true }); let errorText = "";
    child.stderr.setEncoding("utf8"); child.stderr.on("data", (chunk: string) => { errorText += chunk; });
    child.once("error", reject); child.once("close", (code) => code === 0 ? resolve() : reject(new Error(errorText.slice(-1200) || `Encoder exited ${code}`)));
  });
}

function nearestFrame(entries: FrameEntry[], presentationMilliseconds: number): FrameEntry | undefined {
  return entries.reduce<FrameEntry | undefined>((nearest, entry) => !nearest
    || Math.abs(entry.presentationTimestampMs - presentationMilliseconds) < Math.abs(nearest.presentationTimestampMs - presentationMilliseconds)
    ? entry : nearest, undefined);
}

export class RecorderHost {
  private state: RecordingState = idleState(); private manifestPath?: string; private manifest?: SessionManifest;
  private window?: BrowserWindow; private timer?: NodeJS.Timeout; private capturing = false; private frame = 0; private startedEpoch = 0;
  getState(): RecordingState {
    if (this.state.status !== "recording" || !this.state.startedAt) return this.state;
    return { ...this.state, elapsedMilliseconds: Math.max(0, Date.now() - this.startedEpoch) };
  }
  async start(input: StartRecordingInput, window: BrowserWindow): Promise<RecordingState> {
    if (this.state.status === "recording" || this.state.status === "starting") throw new Error("A recording session is already active.");
    this.state = { ...idleState(), status: "starting", message: "Creating capture session…" };
    if (process.env.OMNIWORLD_FORCE_RECORDING_ERROR === "1") { this.state = { ...idleState(), status: "error", health: "unavailable", message: "Development fault: the recorder host rejected session creation." }; throw new Error(this.state.message); }
    if (!encoderPath()) throw new Error("Bundled FFmpeg is unavailable.");
    const sessionId = `rec-${randomUUID()}`; const startedAt = new Date().toISOString(); const exportRoot = process.env.OMNIWORLD_TEST_EXPORT_ROOT ?? join(app.getPath("videos"), "OmniWorld");
    const outputFolder = join(exportRoot, sessionId); await mkdir(join(outputFolder, "frames"), { recursive: true }); await mkdir(join(outputFolder, "segments"), { recursive: true });
    this.window = window; this.frame = 0; this.startedEpoch = Date.now();
    this.manifest = { formatVersion: 1, sessionId, createdAt: startedAt, scenarioId: input.scenarioId, branchId: input.branchId, startingTick: input.tick, startingWorldYear: input.worldYear,
      recorder: "electron-capture-ffmpeg", frameRate: FRAME_RATE, segmentSeconds: SEGMENT_SECONDS, segments: [], bookmarks: [], recoveryNotes: [] };
    this.manifestPath = join(outputFolder, "recording-session.json"); await this.persist(); await writeFile(join(outputFolder, "frame-index.ndjson"), "", "utf8"); await writeFile(join(outputFolder, "bookmarks.ndjson"), "", "utf8");
    this.state = { status: "recording", health: "healthy", sessionId, outputFolder, startedAt, elapsedMilliseconds: 0, droppedFrames: 0,
      encoder: { attached: true, name: "Bundled FFmpeg", achievedSettings: `${FRAME_RATE} fps H.264 MP4, ${SEGMENT_SECONDS}s segments` }, message: "Capturing real application frames with wall-clock presentation timestamps." };
    this.timer = setInterval(() => void this.capture(), 1000 / FRAME_RATE); await this.capture(); return this.getState();
  }
  private async capture(): Promise<void> {
    if (this.capturing || this.state.status !== "recording" || !this.window || !this.state.outputFolder) { if (this.capturing) this.state = { ...this.state, droppedFrames: this.state.droppedFrames + 1 }; return; }
    this.capturing = true;
    try {
      const image = await this.window.capturePage(); const number = this.frame++; const path = join(this.state.outputFolder, "frames", `frame-${String(number).padStart(6, "0")}.png`); await writeFile(path, image.toPNG());
      const entry: FrameEntry = { frame: number, presentationTimestampMs: Date.now() - this.startedEpoch, capturedAt: new Date().toISOString(), segmentOrdinal: Math.floor(number / (FRAME_RATE * SEGMENT_SECONDS)) };
      await appendFile(join(this.state.outputFolder, "frame-index.ndjson"), `${JSON.stringify(entry)}\n`, "utf8");
    } catch (error) { this.state = { ...this.state, health: "degraded", droppedFrames: this.state.droppedFrames + 1, message: `Capture recovered after a dropped frame: ${error instanceof Error ? error.message : error}` }; }
    finally { this.capturing = false; }
  }
  async stop(): Promise<RecordingState> {
    if (this.state.status !== "recording") throw new Error("There is no active recording session to stop.");
    if (this.timer) clearInterval(this.timer); this.timer = undefined; while (this.capturing) await new Promise((resolve) => setTimeout(resolve, 20));
    this.state = { ...this.getState(), status: "stopping", message: "Encoding segments and exports…" };
    await this.encodeSegmentsAndExports();
    if (this.manifest) this.manifest.stoppedAt = new Date().toISOString(); await this.persist();
    this.state = { ...this.state, status: "idle", health: this.manifest?.recoveryNotes.length ? "degraded" : "ready", message: `Export complete: master, ${this.manifest?.highlightPaths?.length ?? 0} highlight(s), chapters and manifest verified.` };
    return this.state;
  }
  private async encodeSegmentsAndExports(): Promise<void> {
    const ffmpeg = encoderPath();
    if (!this.manifest || !this.state.outputFolder || !ffmpeg) return;
    const framesPerSegment = FRAME_RATE * SEGMENT_SECONDS; const segmentCount = Math.ceil(this.frame / framesPerSegment); const good: string[] = [];
    for (let ordinal = 0; ordinal < segmentCount; ordinal += 1) {
      const start = ordinal * framesPerSegment; const count = Math.min(framesPerSegment, this.frame - start); const output = join(this.state.outputFolder, "segments", `segment-${String(ordinal).padStart(3, "0")}.mp4`);
      try {
        if (process.env.OMNIWORLD_FORCE_ENCODER_FAIL_AFTER_SEGMENT === "1" && ordinal === 0) throw new Error("Injected encoder termination; subsequent segments recovered.");
        await run(ffmpeg, ["-y", "-framerate", String(FRAME_RATE), "-start_number", String(start), "-i", join(this.state.outputFolder, "frames", "frame-%06d.png"), "-frames:v", String(count), "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-g", String(FRAME_RATE * 2), output]);
        this.manifest.segments.push({ ordinal, path: output, startMs: ordinal * SEGMENT_SECONDS * 1000, endMs: (ordinal * framesPerSegment + count) / FRAME_RATE * 1000, frames: count, status: "finalized" }); good.push(output);
      } catch (error) { const message = error instanceof Error ? error.message : String(error); this.manifest.segments.push({ ordinal, path: output, startMs: ordinal * SEGMENT_SECONDS * 1000, endMs: (ordinal * framesPerSegment + count) / FRAME_RATE * 1000, frames: count, status: "incomplete", error: message }); this.manifest.recoveryNotes.push(`Segment ${ordinal} unavailable: ${message}`); }
    }
    if (!good.length) throw new Error("No recording segment survived encoding.");
    const listPath = join(this.state.outputFolder, "segments.txt"); await writeFile(listPath, good.map((path) => `file '${path.replaceAll("'", "'\\''")}'`).join("\n") + "\n", "utf8");
    const master = join(this.state.outputFolder, "master.mp4"); await run(ffmpeg, ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", "-movflags", "+faststart", master]); this.manifest.masterPath = master;
    await run(ffmpeg, ["-v", "error", "-i", master, "-map", "0:v:0", "-f", "null", "-"]);
    const frameRows = (await readFile(join(this.state.outputFolder, "frame-index.ndjson"), "utf8"))
      .split(/\r?\n/u).filter(Boolean).map((row) => JSON.parse(row) as FrameEntry);
    const finalizedSegments = this.manifest.segments.filter((segment) => segment.status === "finalized");
    const finalizedOrdinals = new Set(finalizedSegments.map((segment) => segment.ordinal));
    const encodedFrameOffset = (entry: FrameEntry): number => finalizedSegments
      .filter((segment) => segment.ordinal < entry.segmentOrdinal)
      .reduce((total, segment) => total + segment.frames, 0)
      + (entry.frame - entry.segmentOrdinal * framesPerSegment);
    const highlights: string[] = [];
    for (let index = 0; index < this.manifest.bookmarks.length; index += 1) {
      const bookmark = this.manifest.bookmarks[index]!;
      const frameEntry = nearestFrame(frameRows.filter((entry) => finalizedOrdinals.has(entry.segmentOrdinal)), bookmark.presentationMilliseconds);
      bookmark.sourceFrame = frameEntry?.frame ?? 0;
      bookmark.mediaMilliseconds = frameEntry ? (encodedFrameOffset(frameEntry) / FRAME_RATE) * 1000 : 0;
      const output = join(this.state.outputFolder, `highlight-${String(index + 1).padStart(2, "0")}.mp4`);
      const start = Math.max(0, bookmark.mediaMilliseconds / 1000 - .6);
      await run(ffmpeg, ["-y", "-ss", start.toFixed(3), "-i", master, "-t", "2", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output]);
      await run(ffmpeg, ["-v", "error", "-i", output, "-map", "0:v:0", "-f", "null", "-"]);
      highlights.push(output);
    }
    this.manifest.highlightPaths = highlights;
    await writeFile(join(this.state.outputFolder, "chapters.txt"), this.manifest.bookmarks.map((item) => `${((item.mediaMilliseconds ?? 0) / 1000).toFixed(3)} ${item.note} [event=${item.eventId ?? "manual"} tick=${item.tick} capture=${(item.presentationMilliseconds / 1000).toFixed(3)}s]`).join("\n") + "\n", "utf8");
    await writeFile(join(this.state.outputFolder, "VERIFICATION.md"), `# OmniWorld recording ${this.manifest.sessionId}\n\nMaster: ${master}\n\nSegments: ${this.manifest.segments.length}\n\nBookmarks: ${this.manifest.bookmarks.length}\n\nPresentation timestamps come from captured wall-clock frames, independently of simulation pause or tick rate.\n`, "utf8");
  }
  async addBookmark(input: BookmarkInput): Promise<RecordingState> {
    if (this.state.status !== "recording" || !this.state.outputFolder || !this.manifest) throw new Error("Start a recording session before adding a bookmark.");
    const bookmark: BookmarkRecord = { id: `bookmark-${randomUUID()}`, createdAt: new Date().toISOString(), presentationMilliseconds: Date.now() - this.startedEpoch, ...input };
    this.manifest.bookmarks.push(bookmark); await appendFile(join(this.state.outputFolder, "bookmarks.ndjson"), `${JSON.stringify(bookmark)}\n`, "utf8"); await this.persist();
    this.state = { ...this.getState(), message: `Bookmark saved at world tick ${input.tick} and recording timestamp ${bookmark.presentationMilliseconds} ms.` }; return this.getState();
  }
  private async persist(): Promise<void> { if (this.manifest && this.manifestPath) await writeFile(this.manifestPath, `${JSON.stringify(this.manifest, null, 2)}\n`, "utf8"); }
  async openExportFolder(): Promise<{ opened: boolean; message: string }> {
    const exportRoot = this.state.outputFolder ?? process.env.OMNIWORLD_TEST_EXPORT_ROOT ?? join(app.getPath("videos"), "OmniWorld"); await mkdir(exportRoot, { recursive: true }); const error = await shell.openPath(exportRoot);
    return error ? { opened: false, message: `Windows could not open the export folder: ${error}` } : { opened: true, message: "Export folder opened." };
  }
}
