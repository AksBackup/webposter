// Stops the build early, with a clear message, if the public Firebase values are missing.
import { existsSync, readFileSync } from "node:fs";

const file = new URL("../apps/web/.env.production", import.meta.url);
const text = existsSync(file) ? readFileSync(file, "utf8") : "";
const missing = ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]
  .map((k) => `NEXT_PUBLIC_FIREBASE_${k}`)
  .filter((k) => !process.env[k] && !new RegExp(`^${k}=[ \\t]*\\S`, "m").test(text));

if (missing.length) {
  console.error(`\nFill these in apps/web/.env.production, then commit and push:\n  ${missing.join("\n  ")}\n`);
  process.exit(1);
}
