// scripts/lib/chrome.mjs — Portable Chrome/Chromium/Edge discovery across Windows, macOS, and Linux
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function firstExisting(candidates) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

export function findChromeExecutable() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }

  const platform = process.platform;
  const home = os.homedir();

  if (platform === "win32") {
    const localApp = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const progFiles = process.env.PROGRAMFILES || "C:\\Program Files";
    const progFilesX86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";

    const std = firstExisting([
      path.join(progFiles, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(progFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(localApp, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(progFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(progFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
    ]);
    if (std) return std;

    const pwRoot = path.join(localApp, "ms-playwright");
    if (fs.existsSync(pwRoot)) {
      const dirs = fs
        .readdirSync(pwRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith("chromium-"))
        .map((d) => d.name)
        .sort()
        .reverse();
      for (const dir of dirs) {
        const cand = path.join(pwRoot, dir, "chrome-win64", "chrome.exe");
        if (fs.existsSync(cand)) return cand;
      }
    }
  } else if (platform === "darwin") {
    const std = firstExisting([
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ]);
    if (std) return std;
  } else {
    const std = firstExisting([
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
    ]);
    if (std) return std;
  }

  throw new Error(
    "No local Chrome, Edge, or Playwright Chromium binary found. Set CHROME_BIN=/path/to/chrome.",
  );
}
