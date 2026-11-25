import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Launch Lab 3D",
  description: "A real 3D space-mission playground with true-scale orbital distances."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
