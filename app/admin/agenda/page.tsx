import type { Metadata } from "next";
import AgendaAdmin from "@/components/AgendaAdmin";

export const metadata: Metadata = {
  title: { absolute: "Agenda | DATUM" },
  robots: { index: false, follow: false },
  // Permite instalar la agenda en el móvil (necesario para los avisos en iPhone).
  manifest: "/admin-manifest.webmanifest",
  icons: { apple: "/assets/agenda-180.png" },
  appleWebApp: { capable: true, title: "Agenda", statusBarStyle: "black-translucent" }
};

export default function AgendaPage() {
  return <AgendaAdmin />;
}
