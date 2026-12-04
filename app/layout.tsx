import "./globals.css";
import type { Metadata } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  applicationName: "RoleWeave",
  title: {
    default: "RoleWeave | AI Job Search Assistant",
    template: "%s | RoleWeave",
  },
  description: "Find relevant job openings, compare your fit, and prepare a tailored resume with RoleWeave, your AI job search assistant.",
  alternates: siteUrl ? { canonical: siteUrl } : undefined,
  icons: {
    icon: "/roleweave-icon-512.png",
    apple: "/roleweave-icon-512.png",
  },
  openGraph: {
    type: "website",
    siteName: "RoleWeave",
    title: "RoleWeave | AI Job Search Assistant",
    description: "Search job openings, review your fit, and prepare tailored application materials.",
    url: siteUrl,
  },
  twitter: {
    card: "summary",
    title: "RoleWeave | AI Job Search Assistant",
    description: "Search job openings, review your fit, and prepare tailored application materials.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
