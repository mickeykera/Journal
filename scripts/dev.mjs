import { spawn } from "node:child_process";

const server = spawn("node", ["--watch", "server/index.mjs"], {
  stdio: "inherit",
});

const vite = spawn("npx", ["vite"], {
  stdio: "inherit",
});

function shutdown() {
  server.kill("SIGTERM");
  vite.kill("SIGTERM");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
server.on("exit", (code) => {
  if (code && code !== 0) process.exit(code);
});
vite.on("exit", (code) => {
  server.kill("SIGTERM");
  process.exit(code ?? 0);
});
