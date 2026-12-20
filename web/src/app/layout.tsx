import type { Metadata, Viewport } from "next";
import { Mukta, Mukta_Mahee, Outfit } from "next/font/google";
import "./globals.css";

// Latin, Devanagari (Hindi) and Gurmukhi (Punjabi) from one family, so the scripts sit together.
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const mukta = Mukta({ variable: "--font-mukta", subsets: ["devanagari"], weight: ["400", "600"] });
const muktaMahee = Mukta_Mahee({ variable: "--font-mukta-mahee", subsets: ["gurmukhi"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Saathi",
  description: "Ask maternal-health questions by voice in Hindi or Punjabi. Answers come only from official guidelines, with the page cited.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1215" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${mukta.variable} ${muktaMahee.variable} antialiased`}>
      <body className="min-h-[100dvh] font-sans">{children}</body>
    </html>
  );
}
