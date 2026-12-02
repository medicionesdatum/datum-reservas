import type { Metadata } from "next";
import { HomePage } from "@/components/HomePage";
import { absoluteUrl } from "@/lib/site-content";

// Dirección estable para el QR del folleto de inmobiliarias: abre la home con Planos Básicos seleccionado.
export const metadata: Metadata = {
  title: { absolute: "Planos Básicos | DATUM Mediciones" },
  description:
    "Plano de planta acotado, sin detalle, para agencias inmobiliarias, pequeñas empresas de reforma y particulares. Reserva online en Madrid.",
  alternates: { canonical: absoluteUrl("/planos-basicos") },
  robots: { index: false, follow: true }
};

export default function PlanosBasicosPage() {
  return <HomePage initialMode="basic" />;
}
