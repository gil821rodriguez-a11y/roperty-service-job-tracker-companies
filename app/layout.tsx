import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Property Service Job Tracker",
  description: "Private job tracker for property service work",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Property Jobs",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport = {
  themeColor: "#245f37",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
