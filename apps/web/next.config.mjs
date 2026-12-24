/** @type {import('next').NextConfig} */
export default {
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
