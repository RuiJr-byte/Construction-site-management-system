import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const barlow = localFont({
  variable: "--font-barlow",
  display: "swap",
  src: [
    { path: "./fonts/barlow-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/barlow-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/barlow-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/barlow-700.woff2", weight: "700", style: "normal" },
  ],
});

const barlowCondensed = localFont({
  variable: "--font-barlow-condensed",
  display: "swap",
  src: [
    { path: "./fonts/barlow-condensed-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/barlow-condensed-700.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata: Metadata = {
  title: { default: "Site Manager", template: "%s · Site Manager" },
  description:
    "Attendance, progress and safety reporting for a construction site, with a home screen for each role.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a5c6c",
};

// Applies the saved wallpaper (stored on this device only) before the page paints, so there is no flash.
const WALLPAPER_SCRIPT = `try{var w=JSON.parse(localStorage.getItem("csm-wallpaper")||"null");if(w&&w.css){var e=document.documentElement;e.style.background=w.css;e.setAttribute("data-wallpaper","1")}}catch(_){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}>
      <head><script dangerouslySetInnerHTML={{ __html: WALLPAPER_SCRIPT }} /></head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
