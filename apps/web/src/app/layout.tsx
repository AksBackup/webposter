import "./globals.css";
import { Hanken_Grotesk } from "next/font/google";

const font = Hanken_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata = { title: "Social Poster", robots: { index: false, follow: false } };

export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={font.variable}><body>{children}</body></html>);
}
