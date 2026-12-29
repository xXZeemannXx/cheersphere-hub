import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account & Sign In | CheerSphere",
  description:
    "Sign in or create a free CheerSphere Parent, Coach, or Gym Owner account to manage bookings, schedules, and floor rentals.",
  alternates: { canonical: "/account" },
  openGraph: {
    title: "Account & Sign In | CheerSphere",
    description:
      "Sign in or create a free CheerSphere Parent, Coach, or Gym Owner account.",
    url: "https://www.cheersphere.net/account",
    type: "website",
  },
  robots: { index: false, follow: true },
};

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
