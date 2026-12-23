import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { COMPANY } from "@/lib/company";
import "./globals.css";

const archivo = localFont({
  src: [
    { path: "../fonts/Archivo_400Regular.ttf", weight: "400" },
    { path: "../fonts/Archivo_600SemiBold.ttf", weight: "600" },
    { path: "../fonts/Archivo_700Bold.ttf", weight: "700" },
  ],
  variable: "--font-archivo",
});

export const metadata: Metadata = {
  title: { default: "Scrawl: rough job notes into a priced quote", template: "%s | Scrawl" },
  description: "Turn rough notes into a roofing quote priced from your own price list. Check it, approve it and download a PDF.",
};
export const viewport: Viewport = { themeColor: "#26343a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="flex min-h-svh flex-col font-sans antialiased">
        {children}
        <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-chalk/85 sm:px-6">
          <p>
            <strong className="font-semibold text-white">Concept project.</strong> {COMPANY.name}, its customers and its prices are invented.
            Nothing is sent to anyone. Each demo is deleted after a day.
          </p>
        </footer>
      </body>
    </html>
  );
}
