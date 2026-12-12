import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Живан — соцсеть и мессенджер",
  description: "Своя социальная сеть и мессенджер для друзей и всех желающих",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Живан",
  },
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <body className="min-h-screen bg-gray-100 text-gray-900">{children}</body>
    </html>
  );
}
