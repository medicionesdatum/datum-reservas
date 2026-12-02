import type { Metadata } from "next";
import { HomePage } from "@/components/HomePage";
import { absoluteUrl } from "@/lib/site-content";

// Dirección estable para materiales impresos: abre la home con el servicio premium seleccionado.
export const metadata: Metadata = {
  title: { absolute: "Planos Arquitectónicos | DATUM Mediciones" },
  description:
    "Planos 2D, modelo 3D en Revit y nube de puntos para estudios de arquitectura, ingeniería e interiorismo. Reserva online en Madrid.",
  alternates: { canonical: absoluteUrl("/planos-arquitectonicos") },
  robots: { index: false, follow: true }
};

export default function PlanosArquitectonicosPage() {
  return <HomePage initialMode="premium" />;
}
