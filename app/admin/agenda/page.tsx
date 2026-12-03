import type { Metadata } from "next";
import AgendaAdmin from "@/components/AgendaAdmin";

export const metadata: Metadata = {
  title: { absolute: "Agenda | DATUM" },
  robots: { index: false, follow: false }
};

export default function AgendaPage() {
  return <AgendaAdmin />;
}
