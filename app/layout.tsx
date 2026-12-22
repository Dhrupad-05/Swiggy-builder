import "leaflet/dist/leaflet.css";
import "./style.css";
import type { Metadata, Viewport } from "next";
const site = process.env.APP_ORIGIN || "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: {
    default: "Swiggy Campus • Hostel group orders",
    template: "%s · Swiggy Campus",
  },
  description:
    "One hostel cart. One real Swiggy delivery. An exact split for everyone on campus.",
  applicationName: "Swiggy Campus",
  referrer: "no-referrer",
  // Competition prototype: keep public indexing off until publication is approved.
  robots: { index: false, follow: false, nocache: true },
  openGraph: {
    title: "Swiggy Campus • Hostel group orders",
    description:
      "Shared hostel carts, live Swiggy menus and exact bill splitting for campus orders.",
    type: "website",
    siteName: "Swiggy Campus",
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fc5200",
  colorScheme: "light dark",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
