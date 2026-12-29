import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { WallpaperSettings } from "./wallpaper-settings";

export const metadata: Metadata = { title: "Appearance" };

export default function AppearancePage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Appearance" subtitle="Choose the wallpaper behind the pages. It is saved on this device only." />
      <WallpaperSettings />
    </div>
  );
}
