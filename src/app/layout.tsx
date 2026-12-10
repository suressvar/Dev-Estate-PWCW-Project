import { AppShell } from "@/components/app-shell";
import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${BRAND.name} - ${BRAND.tagline}`,
  description: "Plot, Crop, Water, and Labor Management Application",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full bg-gray-50 overflow-x-hidden">
      <body className="min-h-full antialiased text-gray-900 font-sans bg-[#F9FAFB] overflow-x-hidden">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );

}
