import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Document Assistant",
  description: "Add documents and ask questions about them.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
