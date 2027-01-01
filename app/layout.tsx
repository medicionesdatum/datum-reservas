import type { Metadata } from "next";
import { AnalyticsConsent } from "@/components/AnalyticsConsent";
import { absoluteUrl, site } from "@/lib/site-content";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Medición, estado actual y levantamiento 3D en Madrid | DATUM Mediciones",
    template: "%s | DATUM Mediciones"
  },
  description: site.positioning,
  alternates: {
    canonical: absoluteUrl("/"),
    types: {
      "text/plain": [
        {
          title: "llms.txt",
          url: absoluteUrl("/llms.txt")
        }
      ]
    }
  },
  openGraph: {
    title: "Medición, estado actual y levantamiento 3D en Madrid | DATUM Mediciones",
    description: site.positioning,
    url: site.url,
    siteName: site.name,
    images: [
      {
        url: "/assets/datum-hero.jpg",
        width: 2000,
        height: 857,
        alt: "Escaneado láser 3D y nube de puntos de DATUM Mediciones"
      }
    ],
    locale: "es_ES",
    type: "website"
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html data-scroll-behavior="smooth" lang="es">
      <body>
        {children}
        <AnalyticsConsent gaId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      </body>
    </html>
  );
}
