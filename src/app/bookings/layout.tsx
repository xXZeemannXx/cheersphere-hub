import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Manage Your Booking | CheerSphere",
  description:
    "Look up your CheerSphere private cheer lesson reservation by confirmation code and email to view details or download a calendar invite.",
  alternates: { canonical: "/bookings" },
  openGraph: {
    title: "Manage Your Booking | CheerSphere",
    description:
      "Look up your CheerSphere private cheer lesson reservation by confirmation code and email.",
    url: "https://www.cheersphere.net/bookings",
    type: "website",
  },
};

export default function BookingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
