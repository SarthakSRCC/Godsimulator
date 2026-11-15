import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { app, BrowserWindow, ipcMain, protocol } from "electron";
import { z } from "zod";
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

const startSchema = z.object({
  scenarioId: z.enum(["living-valley", "reels-vs-games"]),
  branchId: z.string().min(1).max(128),
  tick: z.number().int().nonnegative(),
  worldYear: z.number().int()
}).strict();

const bookmarkSchema = z.object({
  tick: z.number().int().nonnegative(),
  worldYear: z.number().int(),
  eventId: z.string().min(1).max(128).optional(),
  note: z.string().min(1).max(240)
}).strict();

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
  ipcMain.handle("recording:get-state", () => recorder.getState());
  ipcMain.handle("recording:start", (_event, raw: unknown) => recorder.start(startSchema.parse(raw)));
  ipcMain.handle("recording:stop", () => recorder.stop());
  ipcMain.handle("recording:bookmark", (_event, raw: unknown) => recorder.addBookmark(bookmarkSchema.parse(raw)));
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

