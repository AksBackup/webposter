import { readFileSync } from "node:fs";

// Public Firebase web values. A real environment variable (local .env.local, Docker build arg) wins over the file.
const firebasePublic = JSON.parse(readFileSync(new URL("./firebase.public.json", import.meta.url), "utf8"));
const publicEnv = Object.fromEntries(
  Object.entries(firebasePublic).map(([k, v]) => [k, process.env[k] || v]).filter(([, v]) => v),
);

/** @type {import('next').NextConfig} */
export default {
  env: publicEnv,
  transpilePackages: ["@sp/core"],
  distDir: "next-build", // not ".next": hidden folders can be dropped by the GitHub upload step
  serverExternalPackages: ["firebase-admin", "googleapis"],
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
};
