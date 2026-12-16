import type { ReactNode } from "react";
import "./globals.css";

// Właściwy <html> renderuje app/[locale]/layout.tsx (język w atrybucie lang).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
