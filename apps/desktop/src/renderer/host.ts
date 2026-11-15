import type { OmniHostApi, RecordingState } from "../shared/contracts";

const browserPreviewState: RecordingState = {
  status: "idle",
  health: "unavailable",
  elapsedMilliseconds: 0,
  droppedFrames: 0,
  encoder: {
    attached: false,
    name: "Browser preview",
    achievedSettings: "Unavailable outside Electron"
  },
  message: "Recorder host is unavailable in browser preview. Launch the Electron app to record."
};

const browserPreviewHost: OmniHostApi = {
  getRecordingState: async () => browserPreviewState,
  startRecording: async () => { throw new Error(browserPreviewState.message); },
  stopRecording: async () => { throw new Error(browserPreviewState.message); },
  addBookmark: async () => { throw new Error(browserPreviewState.message); },
  openExportFolder: async () => ({ opened: false, message: browserPreviewState.message })
};

export const getOmniHost = (): OmniHostApi => window.omniHost ?? browserPreviewHost;

