import type { Metadata } from "next";
// Bundled with the app (next/font/local) rather than fetched from Google Fonts, so the reader
// works offline. They set --font-geist-sans / --font-geist-mono.
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "katex/dist/katex.min.css";
import "./globals.css";
import { SearchDialog } from "@/components/search/SearchDialog";
import { TimerProvider } from "@/components/timer/TimerProvider";
import { sidebarScript } from "@/components/shell/sidebarPref";
import { themeScript } from "@/components/theme";

export const metadata: Metadata = {
  title: "Parrot",
  description: "A local reader for research papers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: these scripts set data-theme and data-sidebar before React hydrates.
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${themeScript};${sidebarScript}` }} />
      </head>
      <body>
        <TimerProvider>
          {children}
          <SearchDialog />
        </TimerProvider>
      </body>
    </html>
  );
}
