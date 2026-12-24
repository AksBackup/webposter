// Stops the build early, with a clear message, if the public Firebase values are missing.
import { readFileSync } from "node:fs";

const values = JSON.parse(readFileSync(new URL("../apps/web/firebase.public.json", import.meta.url), "utf8"));
const missing = Object.keys(values).filter((k) => !process.env[k] && !values[k]);

if (missing.length) {
  console.error(`\nFill these in apps/web/firebase.public.json, then commit and push:\n  ${missing.join("\n  ")}\n`);
  process.exit(1);
}
