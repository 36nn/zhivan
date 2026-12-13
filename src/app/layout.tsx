import type { Metadata, Viewport } from "next";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "Живан — соцсеть и мессенджер",
  description: "Своя социальная сеть и мессенджер для друзей и всех желающих",
  manifest: `${basePath}/manifest.json`,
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

const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseWs = supabaseOrigin.replace(/^https:/, "wss:");

// GitHub Pages не умеет отдавать HTTP-заголовки, поэтому CSP задаём через <meta>.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs}`.trim(),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <head>
        {process.env.NODE_ENV === "production" && (
          <>
            <meta httpEquiv="Content-Security-Policy" content={csp} />
            <meta name="referrer" content="strict-origin-when-cross-origin" />
          </>
        )}
      </head>
      <body className="min-h-screen bg-gray-100 text-gray-900">{children}</body>
    </html>
  );
}
