import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Din markedsavdeling på 15 sekunder",
  description: "AI-generert markedsføring for din bedrift. Demonstrert live på First Tuesday Bergen.",
  openGraph: {
    title: "Din markedsavdeling på 15 sekunder",
    description: "AI-generert markedsføring for din bedrift.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="no" className="h-full">
      <body className="min-h-dvh flex flex-col">{children}</body>
    </html>
  );
}
