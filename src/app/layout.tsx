import type { Metadata } from "next";
import { NEW_APP_URL } from "@/constants/deployment";

import "./globals.css";
import { PrimerProviders } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(NEW_APP_URL),
  title: "AI Usage Report Viewer",
  description: "Upload your CSV file to analyze AI Credit consumption and quota usage",
  openGraph: {
    type: "website",
    images: [
      {
        url: "/social-preview.png",
        width: 1200,
        height: 630,
        alt: "AI Usage Report Viewer for understanding Copilot usage",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/social-preview.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-color-mode="light" data-light-theme="light" data-dark-theme="dark_dimmed" style={{ colorScheme: 'light' }}>
      <body className="antialiased">
        <PrimerProviders>{children}</PrimerProviders>
      </body>
    </html>
  );
}
