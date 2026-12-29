import type { Metadata } from "next";
import { IBM_Plex_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import AdminActions from "../components/admin-actions";
import { viewer } from "../lib/backend";
const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
  variable: "--font-plex",
});
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
});
export const metadata: Metadata = {
  title: "AMERICAN CATALOG",
  description: "A collective photographic journal.",
};
export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await viewer();
  const administrator = Boolean(
    actor?.verified &&
    actor.profile?.status === "active" &&
    actor.profile.role === "admin",
  );
  return (
    <html lang="en" className={`${plex.variable} ${spaceGrotesk.variable}`}>
      <body>
        <AdminActions enabled={administrator}>{children}</AdminActions>
      </body>
    </html>
  );
}
