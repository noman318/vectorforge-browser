import type { Metadata, Viewport } from "next";

import { CONTENT_SECURITY_POLICY } from "@/lib/config/security";

import "./globals.css";

export const metadata: Metadata = {
  title: "VectorForge Browser",
  description:
    "Convert images to SVG in your browser. Remove backgrounds, change colours and text, and download. Files never leave your device.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f6f7",
};

// The dev server needs eval and websockets for fast refresh, so the policy
// is only embedded in production builds (the static export).
const isProduction = process.env.NODE_ENV === "production";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {isProduction ? (
          <meta httpEquiv="Content-Security-Policy" content={CONTENT_SECURITY_POLICY} />
        ) : null}
      </head>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
