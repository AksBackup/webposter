// Runs the web app and the worker in one process group, for a single Render service.
import { spawn } from "node:child_process";

const kids = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const k of kids) { try { k.kill(); } catch {} }
  setTimeout(() => process.exit(code), 500);
}

function run(name, script) {
  const p = spawn("npm", ["run", script], { stdio: "inherit", shell: true });
  p.on("exit", (code) => { console.log(`[start-all] ${name} exited with code ${code}`); stop(code ?? 1); });
  kids.push(p);
}

run("web", "start:web");
run("worker", "start:worker");
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
