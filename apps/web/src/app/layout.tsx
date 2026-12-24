import "./globals.css";
import Script from "next/script";
import { connection } from "next/server";
import { readFirebaseConfig } from "@/lib/firebase-config";
import { Hanken_Grotesk } from "next/font/google";

const font = Hanken_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata = { title: "Social Poster", robots: { index: false, follow: false } };

export default async function Root({ children }: { children: React.ReactNode }) {
  await connection(); // render on each request, so the current environment variables are used
  const config = JSON.stringify(readFirebaseConfig()).replace(/</g, "\\u003c");
  return (
    <html lang="en" className={font.variable}>
      <body>
        <Script id="firebase-config" strategy="beforeInteractive">{`window.__FIREBASE_CONFIG__=${config};`}</Script>
        {children}
      </body>
    </html>
  );
}
