import { BookmarkPlus, FolderOpen, Radio, Square, Camera, WandSparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HistoricalEventSnapshot, OmniHostApi, RecordingState, WorldSnapshot } from "../../shared/contracts";
import type { CameraCommand } from "../../../../../packages/renderer/src/types";
import type { WorldAdapter } from "../adapters/types";
import { Button } from "./Button";
import { StatusBanner } from "./StatusBanner";

interface RecordingPanelProps {
  readonly host: OmniHostApi;
  readonly adapter: WorldAdapter;
  readonly snapshot: WorldSnapshot;
  readonly selectedEvent?: HistoricalEventSnapshot;
  readonly onCameraCue: (command: CameraCommand, sequence: number) => void;
}

const initialState: RecordingState = {
  status: "starting",
  health: "unavailable",
  elapsedMilliseconds: 0,
  droppedFrames: 0,
  encoder: { attached: false, name: "Checking host", achievedSettings: "Pending" },
  message: "Reading recorder state…"
};

function readableError(error: unknown): string {
  const message = error instanceof Error ? error.message : "The recorder host returned an unknown error.";
  return message.replace(/^Error invoking remote method '[^']+': Error: /, "");
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

const directedBeats: ReadonlyArray<{ readonly delay: number; readonly note: string; readonly overlay: "terrain" | "rainfall" | "harvest" | "food"; readonly camera: (snapshot: WorldSnapshot) => CameraCommand }> = [
  { delay: 0, note: "Establishing view — Living Valley", overlay: "terrain", camera: () => ({ type: "overview" }) },
  { delay: 4_000, note: "Alder field — harvest source", overlay: "harvest", camera: (value) => ({ type: "focus-location", locationId: value.farms?.find((farm) => farm.settlementId.includes("alder"))?.id ?? "farm-settlement-alder-north", zoom: 1.7 }) },
  { delay: 8_000, note: "Anya Morrow — grain in transit", overlay: "food", camera: (value) => ({ type: "follow-person", personId: value.residents.find((resident) => resident.name === "Anya Morrow")?.id ?? value.residents[0]?.id ?? "person-001", zoom: 2.6 }) },
  { delay: 12_000, note: "Alder store — delivery destination", overlay: "food", camera: (value) => ({ type: "focus-location", locationId: value.settlements?.find((settlement) => settlement.id.includes("alder"))?.id ?? "settlement-alder", zoom: 1.8 }) },
  { delay: 16_000, note: "Dunmere field — rainfall and harvest", overlay: "rainfall", camera: (value) => ({ type: "focus-location", locationId: value.farms?.find((farm) => farm.settlementId.includes("dunmere"))?.id ?? "farm-settlement-dunmere-north", zoom: 1.7 }) },
  { delay: 20_000, note: "Dunmere store — available food", overlay: "food", camera: (value) => ({ type: "focus-location", locationId: value.settlements?.find((settlement) => settlement.id.includes("dunmere"))?.id ?? "settlement-dunmere", zoom: 1.8 }) },
  { delay: 24_000, note: "Final valley comparison", overlay: "terrain", camera: () => ({ type: "overview" }) },
];

export function RecordingPanel({ host, adapter, snapshot, selectedEvent, onCameraCue }: RecordingPanelProps) {
  const [state, setState] = useState<RecordingState>(initialState);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState<"start" | "director" | "stop" | "bookmark" | "folder">();
  const timersRef = useRef<number[]>([]);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const clearDirectorTimers = (): void => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
  };

  useEffect(() => clearDirectorTimers, []);

  const refresh = async (): Promise<void> => {
    try {
      setState(await host.getRecordingState());
    } catch (reason) {
      setError(readableError(reason));
    }
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (state.status === "recording") void refresh();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [host, state.status]);

  const start = async (): Promise<void> => {
    setBusy("start"); setError(undefined); setNotice(undefined);
    try {
      const next = await host.startRecording({
        scenarioId: snapshot.scenarioId,
        branchId: snapshot.branchId,
        tick: snapshot.tick,
        worldYear: snapshot.year
      });
      setState(next);
      adapter.play();
      setNotice("Recording session started and the world is running.");
    } catch (reason) {
      setError(readableError(reason));
      await refresh();
    } finally {
      setBusy(undefined);
    }
  };

  const stop = async (): Promise<void> => {
    clearDirectorTimers();
    setBusy("stop"); setError(undefined); setNotice(undefined);
    try {
      adapter.pause();
      const next = await host.stopRecording();
      setState(next);
      setNotice("Recording session stopped and its manifest was finalized.");
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy(undefined);
    }
  };

  const directedTake = async (): Promise<void> => {
    setBusy("director"); setError(undefined); setNotice(undefined); clearDirectorTimers();
    try {
      const next = await host.startRecording({ scenarioId: snapshot.scenarioId, branchId: snapshot.branchId, tick: snapshot.tick, worldYear: snapshot.year });
      setState(next);
      adapter.setSpeed(1);
      adapter.setCameraMode("automatic");
      adapter.play();
      directedBeats.forEach((beat, sequence) => {
        timersRef.current.push(window.setTimeout(() => {
          const current = snapshotRef.current;
          adapter.setOverlay(beat.overlay);
          onCameraCue(beat.camera(current), sequence);
          void host.addBookmark({ tick: current.tick, worldYear: current.year, note: beat.note }).then(setState).catch((reason) => setError(readableError(reason)));
        }, beat.delay));
      });
      timersRef.current.push(window.setTimeout(async () => {
        adapter.pause();
        try {
          const finished = await host.stopRecording();
          setState(finished);
          setNotice("Directed take exported with seven camera chapters.");
        } catch (reason) {
          setError(readableError(reason));
        } finally {
          clearDirectorTimers();
          setBusy(undefined);
        }
      }, 29_000));
      setNotice("Directed take running: overview, fields, carrier, stores and final comparison.");
    } catch (reason) {
      setError(readableError(reason));
      await refresh();
      setBusy(undefined);
    }
  };

  const bookmark = async (): Promise<void> => {
    setBusy("bookmark"); setError(undefined); setNotice(undefined);
    try {
      const next = await host.addBookmark({
        tick: snapshot.tick,
        worldYear: snapshot.year,
        eventId: selectedEvent?.id,
        note: selectedEvent ? selectedEvent.title : `Manual bookmark at tick ${snapshot.tick}`
      });
      setState(next);
      setNotice(next.message);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy(undefined);
    }
  };

  const openFolder = async (): Promise<void> => {
    setBusy("folder"); setError(undefined); setNotice(undefined);
    try {
      const result = await host.openExportFolder();
      if (!result.opened) setError(result.message); else setNotice(result.message);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <section className="recording-panel" aria-labelledby="recording-title">
      <header>
        <div><p className="eyebrow">Creator controls</p><h2 id="recording-title">Run &amp; Record</h2></div>
        <span className={`recording-health recording-health--${state.health}`}>
          <i aria-hidden="true" /> {state.health}
        </span>
      </header>

      <div className="recording-clock">
        <span><small>Recording time</small><strong>{formatDuration(state.elapsedMilliseconds)}</strong></span>
        <span><small>World time</small><strong>Y{snapshot.year} · T{snapshot.tick}</strong></span>
      </div>

      <dl className="recorder-details">
        <div><dt>Recorder</dt><dd>{state.encoder.name}</dd></div>
        <div><dt>Achieved</dt><dd>{state.encoder.achievedSettings}</dd></div>
        <div><dt>Dropped frames</dt><dd>{state.droppedFrames}</dd></div>
      </dl>

      <p className="recorder-message">{state.message}</p>

      {error ? <StatusBanner tone="error" title="Recording action failed" message={error} action={<Button emphasis="ghost" onClick={() => void refresh()}>Check again</Button>} /> : null}
      {notice ? <div className="recording-notice" role="status">{notice}</div> : null}

      <div className="recording-actions">
        {state.status === "recording" ? (
          <Button intent="danger" emphasis="solid" icon={<Square size={15} />} busy={busy === "stop"} onClick={() => void stop()}>Stop</Button>
        ) : (
          <>
            <Button intent="primary" emphasis="solid" icon={<Radio size={16} />} busy={busy === "director"} onClick={() => void directedTake()}>Record directed take</Button>
            <Button icon={<Radio size={16} />} busy={busy === "start"} onClick={() => void start()}>Run &amp; Record</Button>
          </>
        )}
        <Button icon={<BookmarkPlus size={16} />} busy={busy === "bookmark"} disabled={state.status !== "recording"} onClick={() => void bookmark()}>Bookmark</Button>
        <Button icon={<FolderOpen size={16} />} busy={busy === "folder"} onClick={() => void openFolder()}>Open Export Folder</Button>
        {snapshot.cameraMode === "automatic" ?
          <Button icon={<Camera size={16} />} onClick={() => adapter.setCameraMode("manual")}>Take over camera</Button> :
          <Button icon={<WandSparkles size={16} />} onClick={() => adapter.setCameraMode("automatic")}>Return to automatic</Button>}
      </div>
    </section>
  );
}

