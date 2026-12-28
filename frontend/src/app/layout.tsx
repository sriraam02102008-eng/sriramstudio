import type { Metadata } from "next";
import "./globals.css";
import { StudioProvider } from "@/components/StudioContext";
import { StudioShell } from "@/components/StudioShell";

export const metadata: Metadata = {
  title: "SRIRAAM STUDIO — AI Photo Studio & Print Management",
  description:
    "AI Passport Photo Maker, White Background Removal, Multiple Print Sheets, Old Photo Cleanup, Print Orders & Studio Statistics.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700;800&display=swap"
        />
      </head>
      <body className="antialiased">
        <StudioProvider>
          <StudioShell>{children}</StudioShell>
        </StudioProvider>
      </body>
    </html>
  );
}
