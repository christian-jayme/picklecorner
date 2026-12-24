import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "PickleCorner — Pickleball courts in Quezon City",
    template: "%s · PickleCorner",
  },
  description:
    "Book indoor and covered pickleball courts in Quezon City. Real-time availability, pay with QR Ph, GCash or Maya.",
  openGraph: {
    title: "PickleCorner",
    description: "Four pickleball courts, open 6 AM to midnight.",
    type: "website",
    locale: "en_PH",
  },
};

export const viewport: Viewport = {
  themeColor: "#03060f",
};

// Netlify's free plan pins a 64px badge to the bottom right. Phone action bars add this space to stay clear of it.
const hostBadge = process.env.HOST_BADGE ? ({ "--host-badge": "4rem" } as React.CSSProperties) : undefined;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      style={hostBadge}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{
            style: { background: "#0f1727", border: "1px solid rgba(255,255,255,0.1)", color: "#f3f6fb" },
          }}
        />
      </body>
    </html>
  );
}
