import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
// The font comes from node_modules, not from Google, so the app also opens offline.
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sinred",
  description: "A chat that runs entirely on this Mac, with its metrics in view.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
