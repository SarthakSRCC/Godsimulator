import { contextBridge, ipcRenderer } from "electron";
import type { BookmarkInput, OmniHostApi, StartRecordingInput } from "../shared/contracts";

const api: OmniHostApi = Object.freeze({
  getRecordingState: () => ipcRenderer.invoke("recording:get-state"),
  startRecording: (input: StartRecordingInput) => ipcRenderer.invoke("recording:start", input),
  stopRecording: () => ipcRenderer.invoke("recording:stop"),
  addBookmark: (input: BookmarkInput) => ipcRenderer.invoke("recording:bookmark", input),
  openExportFolder: () => ipcRenderer.invoke("recording:open-folder")
});

contextBridge.exposeInMainWorld("omniHost", api);

