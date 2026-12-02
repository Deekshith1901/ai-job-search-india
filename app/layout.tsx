import "./globals.css";
import type { Metadata } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  applicationName: "JobForge",
  title: {
    default: "JobForge | AI Job Search Assistant",
    template: "%s | JobForge",
  },
  description: "Find relevant job openings, compare your fit, and prepare a tailored resume with JobForge, your AI job search assistant.",
  alternates: siteUrl ? { canonical: siteUrl } : undefined,
  openGraph: {
    type: "website",
    siteName: "JobForge",
    title: "JobForge | AI Job Search Assistant",
    description: "Search job openings, review your fit, and prepare tailored application materials.",
    url: siteUrl,
  },
  twitter: {
    card: "summary",
    title: "JobForge | AI Job Search Assistant",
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
