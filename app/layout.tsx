import "leaflet/dist/leaflet.css";
import "./style.css";
export const metadata = {
  title: "Swiggy Campus • Hostel orders",
  description: "One hostel cart. One delivery. An exact split for everyone.",
  referrer: "no-referrer",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
