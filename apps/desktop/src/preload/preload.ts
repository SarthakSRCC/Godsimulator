import type {CouncilHost} from "../shared/council";
import { contextBridge, ipcRenderer } from "electron";
import type { BookmarkInput, OmniHostApi, StartRecordingInput } from "../shared/contracts";

const council:CouncilHost={
 status:()=>ipcRenderer.invoke("council:status"),
 configure:(p,m,k)=>ipcRenderer.invoke("council:configure",p,m,k),
 decide:(p,brief)=>ipcRenderer.invoke("council:decide",p,brief)
};
const api: OmniHostApi = Object.freeze({
  council,
  getRecordingState: () => ipcRenderer.invoke("recording:get-state"),
  startRecording: (input: StartRecordingInput) => ipcRenderer.invoke("recording:start", input),
  stopRecording: () => ipcRenderer.invoke("recording:stop"),
  addBookmark: (input: BookmarkInput) => ipcRenderer.invoke("recording:bookmark", input),
  openExportFolder: () => ipcRenderer.invoke("recording:open-folder")
});

contextBridge.exposeInMainWorld("omniHost", api);

