import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PageTransition } from "@/components/PageTransition";
import { MobileBottomNav } from "@/components/MobileBottomNav";

export const viewport: Viewport = {
  themeColor: "#080e1e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cheersphere-hub.vercel.app"),
  title: "Cheer Training, Coaches & Gyms | CheerSphere",
  description:
    "Discover private cheer coaches, tumbling & stunting lessons, clinics, and gym floor space rentals — anywhere.",
  manifest: "/manifest.json",
  icons: {
    icon: "/images/cheersphere-logo.png",
    apple: "/images/cheersphere-logo.png",
  },
  openGraph: {
    title: "Cheer Training, Coaches & Gyms",
    description:
      "Find cheer coaches, lessons, classes, clinics, and gym floor rentals on CheerSphere.",
    url: "https://cheersphere-hub.vercel.app",
    siteName: "CheerSphere",
    images: [
      {
        url: "/images/og-share.png",
        width: 1200,
        height: 630,
        alt: "CheerSphere — Cheer Training, Coaches & Gyms",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Cheer Training, Coaches & Gyms",
    description:
      "Find cheer coaches, lessons, classes, clinics, and gym floor rentals on CheerSphere.",
    images: ["/images/og-share.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CheerSphere",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased pb-16 md:pb-0">
        <Navbar />
        <main className="flex-1">
          <PageTransition>{children}</PageTransition>
        </main>
        <Footer />
        <MobileBottomNav />
      </body>
    </html>
  );
}
