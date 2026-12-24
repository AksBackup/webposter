// Azure App Service (Code publish) entry point: runs the website and the scheduler worker.
// Calls node directly: the node_modules/.bin links can break when files are copied during deployment.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const kids = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const k of kids) k.kill();
  setTimeout(() => process.exit(code), 500);
}

function run(name, dir, args) {
  const p = spawn(process.execPath, args, { cwd: `${root}/${dir}`, stdio: "inherit" });
  p.on("exit", (code) => { console.log(`[start-azure] ${name} exited with code ${code}`); stop(code ?? 1); });
  kids.push(p);
}

run("web", "apps/web", [nextBin, "start"]);
run("worker", "apps/worker", ["--import", "tsx", "src/index.ts"]);
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
