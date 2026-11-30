import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./themes/loteriai.css";
import { AppProvider } from "@/components/app-provider";
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { theme } from "@/lib/theme";

export const metadata: Metadata = {
  title: { default: theme.siteName, template: `%s | ${theme.siteName}` },
  description: theme.description,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: theme.statusBarStyle, title: theme.appName }
};

export const viewport: Viewport = { themeColor: theme.themeColor, width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang={theme.htmlLang} data-theme={theme.id}>
      {theme.fontsHref && <head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={theme.fontsHref} /></head>}
      <body><AppProvider>{children}</AppProvider>  <SpeedInsights/>  <Analytics /> </body>
    </html>
  );
}
