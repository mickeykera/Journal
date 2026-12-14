const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

function resolveIndexHtml() {
  const candidates = [
    path.join(__dirname, "..", "dist", "index.html"),
    path.join(__dirname, "dist", "index.html"),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function createWindow() {
  const indexHtml = resolveIndexHtml();
  if (!indexHtml) {
    console.error("Journal desktop: dist/index.html not found");
    app.quit();
    return;
  }
  const win = new BrowserWindow({
    width: 1280,
    height: 900,
    title: "Journal",
  });
  win.loadFile(indexHtml);
}

app.whenReady().then(createWindow);
