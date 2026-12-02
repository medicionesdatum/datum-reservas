import type { Metadata } from "next";
import InmobiliariasAdmin from "@/components/InmobiliariasAdmin";

export const metadata: Metadata = {
  title: { absolute: "Inmobiliarias | DATUM" },
  robots: { index: false, follow: false }
};

export default function InmobiliariasPage() {
  return <InmobiliariasAdmin />;
}
