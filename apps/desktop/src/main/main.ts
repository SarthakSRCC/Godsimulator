import {configureCouncil,councilStatus,requestCouncil} from "./council";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { app, BrowserWindow, ipcMain, protocol } from "electron";
import type { BookmarkInput, ScenarioId, StartRecordingInput } from "../shared/contracts";
import { RecorderHost } from "./recorderHost";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "omniworld",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: false,
      stream: true
    }
  }
]);

const recorder = new RecorderHost();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function boundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maximum;
}

function integer(value: unknown, nonnegative = false): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && (!nonnegative || value >= 0);
}

function parseStartInput(raw: unknown): StartRecordingInput {
  if (!isRecord(raw) || !hasOnlyKeys(raw, ["scenarioId", "branchId", "tick", "worldYear"])) throw new Error("Invalid recording start request.");
  const scenarioId = raw.scenarioId;
  if (scenarioId !== "living-valley" && scenarioId !== "reels-vs-games") throw new Error("Unknown scenario ID.");
  if (!boundedString(raw.branchId, 128)) throw new Error("Invalid branch ID.");
  if (!integer(raw.tick, true) || !integer(raw.worldYear)) throw new Error("Recording clocks must be integers.");
  return { scenarioId: scenarioId as ScenarioId, branchId: raw.branchId, tick: raw.tick, worldYear: raw.worldYear };
}

function parseBookmarkInput(raw: unknown): BookmarkInput {
  if (!isRecord(raw) || !hasOnlyKeys(raw, ["tick", "worldYear", "eventId", "note"])) throw new Error("Invalid bookmark request.");
  if (!integer(raw.tick, true) || !integer(raw.worldYear)) throw new Error("Bookmark clocks must be integers.");
  if (!boundedString(raw.note, 240)) throw new Error("Bookmark note must contain 1–240 characters.");
  if (raw.eventId !== undefined && !boundedString(raw.eventId, 128)) throw new Error("Invalid bookmark event ID.");
  return { tick: raw.tick, worldYear: raw.worldYear, eventId: raw.eventId, note: raw.note };
}

const mimeTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2"
};

function registerLocalProtocol(): void {
  const rendererRoot = resolve(__dirname, "../../renderer");
  protocol.handle("omniworld", async (request) => {
    const url = new URL(request.url);
    const requestedPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const filePath = resolve(rendererRoot, `.${requestedPath}`);
    const rootPrefix = `${rendererRoot}${sep}`;
    if (filePath !== resolve(rendererRoot, "index.html") && !filePath.startsWith(rootPrefix)) {
      return new Response("Not found", { status: 404 });
    }

    try {
      const body = await readFile(filePath);
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": mimeTypes[extname(filePath)] ?? "application/octet-stream",
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Embedder-Policy": "require-corp",
          "Cross-Origin-Resource-Policy": "same-origin"
        }
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

function registerHostCalls(): void {
  function trusted(event: Electron.IpcMainInvokeEvent){
    const frame=event.senderFrame;
    if(!frame || frame!==event.sender.mainFrame)throw Error("Invalid governor caller.");
    const url=new URL(frame.url);
    if(url.protocol==="omniworld:" && url.hostname==="app")return;
    if(!app.isPackaged && process.env.VITE_DEV_SERVER_URL && url.origin===new URL(process.env.VITE_DEV_SERVER_URL).origin)return;
    throw Error("Invalid governor origin.");
  }
  ipcMain.handle("council:status",event=>{trusted(event);return councilStatus();});
  ipcMain.handle("council:configure",(event,p,m,k)=>{trusted(event);configureCouncil(p,m,k);});
  ipcMain.handle("council:decide",(event,p,brief)=>{trusted(event);return requestCouncil(p,brief);});
  ipcMain.handle("recording:get-state", () => recorder.getState());
  ipcMain.handle("recording:start", (event, raw: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) throw new Error("Recording window is unavailable.");
    return recorder.start(parseStartInput(raw), window);
  });
  ipcMain.handle("recording:stop", () => recorder.stop());
  ipcMain.handle("recording:bookmark", (_event, raw: unknown) => recorder.addBookmark(parseBookmarkInput(raw)));
  ipcMain.handle("recording:open-folder", () => recorder.openExportFolder());
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    backgroundColor: "#18211c",
    title: "OmniWorld",
    show: false,
    webPreferences: {
      preload: resolve(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  });

  window.removeMenu();
  window.once("ready-to-show", () => window.show());
  const developmentUrl = process.env.VITE_DEV_SERVER_URL;
  void window.loadURL(developmentUrl ?? "omniworld://app/index.html");
  return window;
}

void app.whenReady().then(() => {
  registerLocalProtocol();
  registerHostCalls();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

