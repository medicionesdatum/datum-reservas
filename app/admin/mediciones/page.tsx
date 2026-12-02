import type { Metadata } from "next";
import MedicionesAdmin from "@/components/MedicionesAdmin";

export const metadata: Metadata = {
  title: { absolute: "Mediciones | DATUM" },
  robots: { index: false, follow: false }
};

export default function MedicionesPage() {
  return <MedicionesAdmin />;
}
