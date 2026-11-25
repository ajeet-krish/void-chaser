import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Starfarer",
  description: "A solar system you can fly, with real satellites, photo textures and a Santai Flight Director."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
