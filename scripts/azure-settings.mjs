// Turns your .env into JSON for Azure: Environment variables > Advanced edit.
// Usage: node scripts/azure-settings.mjs your-app.azurewebsites.net
import { readFileSync, writeFileSync } from "node:fs";

const host = (process.argv[2] ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
if (!host) { console.error("Usage: node scripts/azure-settings.mjs YOUR-DEFAULT-DOMAIN"); process.exit(1); }
const base = `https://${host}`;
const out = [];
for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const t = line.trim();
  const i = t.indexOf("=");
  if (!t || t.startsWith("#") || i < 0) continue;
  const name = t.slice(0, i).trim();
  let value = t.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  if (!value || name.startsWith("NEXT_PUBLIC_")) continue;
  if (name.endsWith("_REDIRECT_URI")) value = base + new URL(value).pathname;
  out.push({ name, value, slotSetting: false });
}
out.push({ name: "APP_URL", value: base, slotSetting: false });
writeFileSync("azure-settings.json", JSON.stringify(out, null, 2));
console.log(`Wrote azure-settings.json (${out.length} settings). It contains secrets: delete it after pasting.`);
