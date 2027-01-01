import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BlogLinks } from "@/components/BlogLinks";
import { GoogleReviews } from "@/components/GoogleReviews";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNavigation } from "@/components/SiteNavigation";
import { BASIC_MAX_SURFACE_LABEL, MAX_BOOKABLE_SURFACE_LABEL, services } from "@/lib/pricing";
import {
  absoluteUrl,
  faqItems,
  serviceDetails,
  servicesForAgents,
  site
} from "@/lib/site-content";
import { breadcrumbJsonLd, localBusinessNode, servicesJsonLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: { absolute: "Medición, escaneado láser y levantamiento 2D y 3D en Madrid | DATUM" },
  description: site.positioning,
  alternates: {
    canonical: absoluteUrl("/servicios")
  },
  openGraph: {
    title: "Medición, escaneado láser y levantamiento 2D y 3D en Madrid | DATUM",
    description: site.positioning,
    url: absoluteUrl("/servicios")
  }
};

const processSteps = [
  "Contacto y preparación de la visita técnica.",
  "Escaneado láser 3D in situ con Leica BLK2GO.",
  "Registro y procesado de la nube de puntos.",
  "Delineación 2D o modelado 3D, según el servicio.",
  "Control de calidad de la documentación.",
  "Entrega digital en los formatos contratados."
] as const;

const serviceGuide = [
  {
    need: "Tu equipo modela internamente y solo necesita los datos capturados",
    service: "Nube de Puntos 3D"
  },
  {
    need: "Solo quieres el plano de planta del inmueble: ideal para inmobiliarias, empresas de flipping, reformas o particulares",
    service: "Planos 2D solo planta"
  },
  {
    need: "Necesitas planos del estado actual para un proyecto, licencia o reforma",
    service: "Planos 2D completos"
  },
  {
    need: "Quieres un levantamiento 3D: un modelo listo para trabajar en Revit",
    service: "Modelo 3D Revit"
  },
  {
    need: "Solo quieres el alzado acotado de una fachada: ideal para empresas de rehabilitación de fachadas, SATE o proyectos de envolvente",
    service: "Solo fachadas"
  }
] as const;

const pointCloudImages = [
  {
    src: "/assets/nube-puntos/01-edificio.png",
    alt: "Nube de puntos 3D de un edificio residencial completo",
    width: 667,
    height: 688
  },
  {
    src: "/assets/nube-puntos/02-nave-seccion.png",
    alt: "Sección de una nube de puntos del interior de una nave industrial",
    width: 1025,
    height: 778
  },
  {
    src: "/assets/nube-puntos/03-local-seccion.png",
    alt: "Nube de puntos seccionada de un local comercial",
    width: 1034,
    height: 745
  },
  {
    src: "/assets/nube-puntos/04-plaza-exterior.png",
    alt: "Nube de puntos 3D de una plaza entre edificios",
    width: 928,
    height: 695
  },
  {
    src: "/assets/nube-puntos/05-fachada-acceso.png",
    alt: "Nube de puntos de la fachada y el acceso de un edificio",
    width: 885,
    height: 544
  },
  {
    src: "/assets/nube-puntos/06-nave-interior.png",
    alt: "Nube de puntos del interior de una nave industrial",
    width: 1048,
    height: 750
  }
] as const;

const plans2dImages = [
  {
    src: "/assets/planos-2d/01-planta-vivienda.png",
    alt: "Comparativa entre la planta CAD y el plano 2D delineado de una vivienda"
  },
  {
    src: "/assets/planos-2d/02-planta-local.png",
    alt: "Comparativa entre la planta CAD y el plano 2D delineado de un local"
  },
  {
    src: "/assets/planos-2d/03-alzado-fachada.png",
    alt: "Alzado 2D de una fachada residencial con detalle del local comercial"
  },
  {
    src: "/assets/planos-2d/04-alzados-edificio.png",
    alt: "Comparativa de varios alzados CAD y planos 2D delineados de un edificio"
  }
] as const;

const plansFloorImages = plans2dImages.slice(0, 2);
const facadeImages = plans2dImages.slice(2);

const revit3dImages = [
  {
    src: "/assets/modelo-3d-revit/01-modelo-fachada.jpg",
    alt: "Vista exterior de un modelo arquitectónico 3D realizado en Revit"
  },
  {
    src: "/assets/modelo-3d-revit/02-isometrico-seccion.jpg",
    alt: "Vista isométrica seccionada de un modelo 3D de vivienda en Revit"
  },
  {
    src: "/assets/modelo-3d-revit/03-planta-baja.jpg",
    alt: "Vista isométrica de la planta baja de un modelo 3D en Revit"
  },
  {
    src: "/assets/modelo-3d-revit/04-planta-sotano.jpg",
    alt: "Vista isométrica de la planta sótano de un modelo 3D en Revit"
  }
] as const;

// Los precios "desde" salen de lib/pricing.ts, la misma fuente que usa el asistente de reserva.
const servicePriceKey = {
  "point-cloud": "point_cloud",
  "plans-floor": "plans_floor",
  facades: "facades",
  "plans-2d": "plans_2d",
  "revit-3d": "revit_3d"
} as const;

const servicePrices = Object.fromEntries(
  serviceDetails.map((service) => [service.id, services[servicePriceKey[service.id]].from])
);

// Planos Básicos (servicio Basic) no está en serviceDetails (las fichas Premium), pero sí en los datos estructurados.
const basicService = {
  id: "planos-basicos",
  name: "Planos Básicos",
  summary: servicesForAgents.find((service) => service.name === "Planos Básicos")?.summary ?? ""
};

// Nivel de documentación de cada servicio, en texto plano.
const levels = [
  {
    id: "premium",
    name: "Servicio Premium · Planos Arquitectónicos",
    audience: "Documentación técnica para estudios de arquitectura, ingeniería e interiorismo.",
    includes: [
      "Planos 2D completos: planta, sección y alzado acotados, con la nube de puntos",
      "Levantamiento 3D: modelo 3D en Revit",
      "También por separado: planos de solo planta, solo fachadas o solo nube de puntos"
    ],
    href: "/#reserva",
    cta: "Reservar servicio Premium"
  },
  {
    id: "planos-basicos",
    name: "Servicio Basic · Planos Básicos",
    audience: "Para inmobiliarias, particulares y pequeñas empresas de reforma.",
    includes: [
      "Plano de planta acotado en PDF y AutoCAD (DWG)",
      "Superficie útil por estancia, total útil y total construida, cotas generales y altura por estancia",
      "Sin secciones, alzados ni detalle de carpinterías, mobiliario o instalaciones",
      `Madrid ciudad, hasta ${BASIC_MAX_SURFACE_LABEL} m². Entrega ${services.basic.delivery}`
    ],
    href: "/planos-basicos",
    cta: "Ver Planos Básicos"
  }
];

const serviceVideos: Record<string, string> = {
  "point-cloud": "nUV_rddYfdE",
  "plans-floor": "NjVsrpVgzJ4",
  facades: "NjVsrpVgzJ4",
  "plans-2d": "NjVsrpVgzJ4",
  "revit-3d": "vVh1I9OCEso"
};

export default function ServicesPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer
      }
    }))
  };

  return (
    <div className="min-h-screen bg-[#071321] text-slate-100">
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c")
        }}
        type="application/ld+json"
      />
      <JsonLd
        data={servicesJsonLd([...serviceDetails, basicService], { ...servicePrices, [basicService.id]: services.basic.from })}
      />
      <JsonLd data={{ "@context": "https://schema.org", ...localBusinessNode() }} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Servicios", path: "/servicios" }])} />

      <header className="border-b border-datum-line bg-datum-ink/90">
        <SiteNavigation compact />
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-datum-line px-5 py-16 md:px-8 md:py-24">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(22,217,230,0.14),transparent_28rem)]" />
          <div className="relative mx-auto max-w-7xl">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-datum-cyan">
              Escaneado láser 3D · Levantamiento arquitectónico · Documentación técnica
            </p>
            <div className="mt-5 grid items-end gap-10 lg:grid-cols-[1.35fr_0.65fr]">
              <div>
                <h1 className="max-w-4xl text-4xl font-semibold leading-tight text-white md:text-6xl">
                  Escaneado láser 3D y levantamientos en Madrid: servicios de DATUM Mediciones
                </h1>
                <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300 md:text-lg">
                  DATUM convierte espacios reales en datos precisos: nubes de puntos,
                  planos 2D y modelos 3D capturados con Leica BLK2GO y preparados para
                  arquitectura, reformas, construcción y análisis inmobiliario.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    className="rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink transition hover:bg-cyan-200"
                    href="/#reserva"
                  >
                    Reservar medición
                  </Link>
                  <a
                    className="rounded border border-datum-line px-6 py-3 font-semibold text-white transition hover:border-datum-cyan"
                    href="#servicios"
                  >
                    Ver servicios
                  </a>
                </div>
              </div>

              <dl className="grid grid-cols-3 overflow-hidden rounded-lg border border-datum-line bg-white/5 lg:grid-cols-1">
                <Metric value="±10 mm" label="Precisión aproximada" />
                <Metric value="<30 min" label="Captura por cada 300 m²" />
                <Metric value="100%" label="Trazabilidad del dato" />
              </dl>
            </div>
          </div>
        </section>

        <section className="px-5 py-16 md:px-8 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.75fr_1.25fr]">
            <div>
              <p className="section-eyebrow">Sobre DATUM</p>
              <h2 className="mt-3 text-3xl font-semibold text-white md:text-4xl">
                Datos reales para decisiones técnicas.
              </h2>
            </div>
            <div className="space-y-5 text-base leading-8 text-slate-300">
              <p>
                DATUM es un equipo especializado en escaneado láser 3D y documentación
                técnica. Hemos realizado más de 100 mediciones en Madrid, con captura
                LiDAR y procesado de nubes de puntos.
              </p>
              <p>
                Trabajamos con Leica BLK2GO para la captura, PinPoint para el procesado,
                ZWCAD para la delineación y Revit para el modelado. Cada documento parte
                de un punto capturado en el inmueble, reduciendo la incertidumbre desde
                el inicio del proyecto.
              </p>
              <Link className="inline-flex font-semibold text-datum-cyan hover:text-cyan-200" href="/sobre-datum">
                Conocer más sobre DATUM →
              </Link>
            </div>
          </div>
        </section>

        <section className="px-5 pb-16 md:px-8 md:pb-24" id="premium-y-basic">
          <div className="mx-auto max-w-7xl">
            <h2 className="text-3xl font-semibold text-white md:text-4xl">Premium y Basic: qué recibe cada uno</h2>
            <p className="mt-4 max-w-3xl leading-8 text-slate-300">{site.positioning}</p>
            <p className="mt-3 max-w-3xl leading-8 text-slate-300">
              La diferencia es el nivel de documentación, no la precisión: los dos parten del mismo escaneo láser 3D
              con Leica BLK2GO, con una precisión aproximada de ±10 mm.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {levels.map((level) => (
                <article className="flex scroll-mt-20 flex-col rounded-xl border border-datum-line bg-white/5 p-7" id={level.id} key={level.id}>
                  <h3 className="text-2xl font-semibold text-white">{level.name}</h3>
                  <p className="mt-3 leading-7 text-slate-300">{level.audience}</p>
                  <ul className="mb-6 mt-4 list-disc space-y-2 pl-5 leading-7 text-slate-300 marker:text-datum-cyan">
                    {level.includes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <Link className="mt-auto font-semibold text-datum-cyan hover:text-cyan-200" href={level.href}>
                    {level.cta} →
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-datum-line bg-datum-panel/35 px-5 py-16 md:px-8 md:py-24" id="servicios">
          <div className="mx-auto max-w-7xl scroll-mt-20">
            <SectionHeading
              eyebrow="Nuestros servicios"
              title="Elige el nivel de documentación que necesita tu proyecto."
              body="Todos los servicios parten de la misma captura láser. Lo que cambia es el nivel de procesado y documentación que recibes."
            />

            <div className="mt-12 space-y-8">
              {serviceDetails.map((service, index) => (
                <article
                  className={`grid overflow-hidden rounded-xl border border-datum-line bg-datum-ink/70 ${
                    serviceVideos[service.id] ? "lg:grid-cols-[0.9fr_1.1fr]" : ""
                  }`}
                  id={service.id}
                  key={service.id}
                >
                  <div className="p-6 md:p-8 lg:p-10">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-datum-cyan">
                      Servicio {index + 1}
                    </p>
                    <h3 className="mt-3 text-2xl font-semibold text-white md:text-3xl">
                      {service.name}
                    </h3>
                    <p className="mt-5 leading-7 text-slate-300">{service.summary}</p>
                    <dl className="mt-7 space-y-4 border-t border-datum-line pt-6 text-sm">
                      <InfoLine label="Formatos" value={service.formats} />
                      <InfoLine label="Plazo" value={service.delivery} />
                      <InfoLine label="Desde" value={`${services[servicePriceKey[service.id]].from} € + IVA`} />
                    </dl>
                    <p className="mt-6 text-sm leading-6 text-slate-400">{service.scope}</p>
                  </div>
                  {serviceVideos[service.id] ? (
                    <ServiceMedia serviceId={service.id} serviceName={service.name} />
                  ) : null}
                </article>
              ))}
            </div>
            <p className="mt-6 text-sm leading-6 text-slate-400">
              Precios desde, sin IVA, para Madrid ciudad. El precio final depende de la superficie y se calcula al reservar. Para más de {MAX_BOOKABLE_SURFACE_LABEL} m² o fuera de Madrid ciudad, pide presupuesto sin pago en el{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/#reserva">
                formulario de reserva
              </Link>{" "}
              o escríbenos a{" "}
              <a className="underline underline-offset-4 hover:text-datum-cyan" href={`mailto:${site.email}`}>
                {site.email}
              </a>
            </p>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Más información:{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/escaneado-laser-madrid">
                Escaneado láser 3D en Madrid
              </Link>{" "}
              ·{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/planos-ite-licencia-madrid">
                Planos para ITE y licencia en Madrid
              </Link>{" "}
              ·{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/levantamiento-planos-vivienda-reforma-madrid">
                Planos de tu vivienda para reformar
              </Link>{" "}
              ·{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/planos-local-comercial-madrid">
                Planos de tu local comercial
              </Link>{" "}
              ·{" "}
              <Link className="underline underline-offset-4 hover:text-datum-cyan" href="/como-trabajamos">
                Cómo trabajamos
              </Link>
            </p>
          </div>
        </section>

        <section className="px-5 py-16 md:px-8 md:py-24" id="como-trabajamos">
          <div className="mx-auto max-w-7xl scroll-mt-20">
            <SectionHeading
              eyebrow="Cómo trabajamos"
              title="De la captura al documento final."
              body="Un proceso claro, con control técnico en cada fase y entrega completamente digital."
            />
            <ol className="mt-12 grid gap-px overflow-hidden rounded-xl border border-datum-line bg-datum-line md:grid-cols-2 lg:grid-cols-3">
              {processSteps.map((step, index) => (
                <li className="bg-datum-ink p-6 md:p-8" key={step}>
                  <span className="text-3xl font-semibold text-datum-cyan">0{index + 1}</span>
                  <p className="mt-4 leading-7 text-slate-200">{step}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y border-datum-line bg-white/[0.025] px-5 py-16 md:px-8 md:py-24" id="comparativa">
          <div className="mx-auto max-w-7xl scroll-mt-20">
            <SectionHeading
              eyebrow="Guía rápida"
              title="¿Qué servicio te conviene?"
              body="Elige según el uso que dará tu equipo a la información después de la visita."
            />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {serviceGuide.map((item) => (
                <article className="rounded-xl border border-datum-line bg-datum-panel/65 p-6" key={item.service}>
                  <p className="text-sm leading-6 text-slate-400">Si necesitas...</p>
                  <p className="mt-3 min-h-20 text-lg leading-7 text-white">{item.need}</p>
                  <p className="mt-6 border-t border-datum-line pt-5 text-lg font-semibold text-datum-cyan">
                    {item.service}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-14 overflow-x-auto rounded-xl border border-datum-line">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <caption className="bg-datum-ink px-6 py-5 text-left text-xl font-semibold text-white">
                  Especificaciones técnicas
                </caption>
                <thead className="bg-datum-panel text-slate-200">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Servicio</th>
                    <th className="px-6 py-4 font-semibold">Tecnología</th>
                    <th className="px-6 py-4 font-semibold">Formatos principales</th>
                    <th className="px-6 py-4 font-semibold">Plazo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-datum-line bg-white/[0.025] text-slate-300">
                  <SpecRow service="Nube de Puntos 3D" technology="PinPoint" formats="E57 / RCP" delivery="1-2 días hábiles" />
                  <SpecRow service="Planos 2D solo planta" technology="ZWCAD" formats="E57 / RCP / DXF-DWG / PDF" delivery="2-3 días hábiles" />
                  <SpecRow service="Solo fachadas" technology="ZWCAD" formats="E57 / RCP / DXF-DWG / PDF" delivery="2-3 días hábiles" />
                  <SpecRow service="Planos 2D completos" technology="ZWCAD" formats="E57 / RCP / DXF-DWG / PDF" delivery="2-3 días hábiles" />
                  <SpecRow service="Modelo 3D Revit" technology="Revit" formats="E57 / RCP / RVT-IFC / DXF-DWG / PDF" delivery="3-5 días hábiles" />
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="px-5 py-16 md:px-8 md:py-24" id="casos-de-uso">
          <div className="mx-auto max-w-7xl scroll-mt-20">
            <SectionHeading
              eyebrow="Casos de uso"
              title="Una base útil para distintos equipos."
              body="Documentamos viviendas, locales, oficinas, naves, plazas, patios y cubiertas."
            />
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <article className="rounded-xl border border-datum-line bg-white/5 p-7 md:p-9">
                <h3 className="text-2xl font-semibold text-white">Arquitectura e interiorismo</h3>
                <p className="mt-4 leading-7 text-slate-300">
                  Un estado actual fiable para proyectar distribuciones, reformas y
                  espacios sobre datos reales, no sobre suposiciones.
                </p>
              </article>
              <article className="rounded-xl border border-datum-line bg-white/5 p-7 md:p-9">
                <h3 className="text-2xl font-semibold text-white">Constructoras e inmobiliarias</h3>
                <p className="mt-4 leading-7 text-slate-300">
                  Documentación precisa para el control de obra, la ejecución de un
                  proyecto o la comercialización técnica de un inmueble.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="border-y border-datum-line bg-datum-panel/35 px-5 py-16 md:px-8 md:py-24" id="preguntas-frecuentes">
          <div className="mx-auto max-w-4xl scroll-mt-20">
            <SectionHeading
              eyebrow="Preguntas frecuentes"
              title="Resolvemos las dudas más habituales."
              body="Información práctica antes de elegir un servicio o reservar una visita."
            />
            <div className="mt-10 divide-y divide-datum-line rounded-xl border border-datum-line bg-datum-ink/75">
              {faqItems.map((item) => (
                <details className="group px-5 py-1 md:px-7" key={item.question}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-semibold text-white transition hover:text-datum-cyan [&::-webkit-details-marker]:hidden">
                    {item.question}
                    <span aria-hidden="true" className="text-xl text-datum-cyan transition group-open:rotate-180">⌄</span>
                  </summary>
                  <p className="max-w-3xl pb-6 leading-7 text-slate-300">{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <BlogLinks />

        <GoogleReviews />

        <section className="px-5 py-16 md:px-8 md:py-24" id="contacto">
          <div className="mx-auto grid max-w-7xl scroll-mt-20 gap-8 rounded-xl border border-datum-cyan/40 bg-[linear-gradient(135deg,rgba(22,217,230,0.12),rgba(11,29,50,0.82))] p-7 md:p-12 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <p className="section-eyebrow">Contacto</p>
              <h2 className="mt-3 text-3xl font-semibold text-white md:text-4xl">
                ¿Hablamos de tu próximo levantamiento?
              </h2>
              <p className="mt-5 max-w-3xl leading-7 text-slate-300">
                Cuéntanos qué espacio necesitas documentar y te orientaremos sobre el
                flujo de captura y entrega más adecuado para tu proyecto.
              </p>
              <p className="mt-4 text-sm text-slate-400">
                {site.address.streetAddress}, Arganzuela, Madrid · {site.phones.join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:flex-col">
              <Link className="rounded bg-datum-cyan px-6 py-3 text-center font-semibold text-datum-ink hover:bg-cyan-200" href="/#reserva">
                Reservar medición
              </Link>
              <a className="rounded border border-datum-line px-6 py-3 text-center font-semibold text-white hover:border-datum-cyan" href={`mailto:${site.email}`}>
                Escribir a DATUM
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="border-r border-datum-line p-4 text-center last:border-r-0 lg:border-b lg:border-r-0 lg:p-6 lg:last:border-b-0">
      <dt className="text-xl font-semibold text-datum-cyan md:text-2xl">{value}</dt>
      <dd className="mt-1 text-xs leading-5 text-slate-400 md:text-sm">{label}</dd>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  body
}: {
  eyebrow: string;
  title: string;
  body: string;
}) {
  return (
    <div className="max-w-3xl">
      <p className="section-eyebrow">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold text-white md:text-4xl">{title}</h2>
      <p className="mt-5 text-base leading-7 text-slate-300 md:text-lg">{body}</p>
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-3">
      <dt className="text-slate-400">{label}</dt>
      <dd className="font-semibold text-white">{value}</dd>
    </div>
  );
}

function ServiceMedia({
  serviceId,
  serviceName
}: {
  serviceId: string;
  serviceName: string;
}) {
  const serviceImages =
    serviceId === "point-cloud"
      ? pointCloudImages
      : serviceId === "plans-floor"
        ? plansFloorImages
      : serviceId === "facades"
        ? facadeImages
      : serviceId === "plans-2d"
        ? plans2dImages
        : serviceId === "revit-3d"
          ? revit3dImages
          : null;
  const hasGallery = serviceImages !== null;
  const isPlans2dGallery = serviceId === "plans-2d" || serviceId === "plans-floor" || serviceId === "facades";
  const isRevit3dGallery = serviceId === "revit-3d";
  const videoId = serviceVideos[serviceId];

  return (
    <div
      aria-label={`Material audiovisual de ${serviceName}`}
      className={`grid gap-3 border-t border-datum-line bg-white/[0.025] p-4 lg:border-l lg:border-t-0 ${
        hasGallery
          ? isPlans2dGallery
            ? "grid-cols-1"
            : "grid-cols-1 sm:grid-cols-2"
          : "grid-cols-2"
      }`}
    >
      <iframe
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="col-span-full aspect-video w-full rounded-lg border border-datum-line bg-datum-panel/45"
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
        title={`Vídeo de ${serviceName}`}
      />
      {serviceImages
        ? serviceImages.map((image) => (
            <figure
              className={`relative overflow-hidden rounded-lg border border-datum-line ${
                isPlans2dGallery
                  ? "aspect-video bg-white"
                  : isRevit3dGallery
                    ? "aspect-square bg-white"
                    : "aspect-[4/3] bg-[#242424]"
              }`}
              key={image.src}
            >
              <Image
                alt={image.alt}
                className="object-contain"
                fill
                sizes={
                  isPlans2dGallery
                    ? "(max-width: 1023px) calc(100vw - 72px), 50vw"
                    : "(max-width: 639px) calc(100vw - 72px), (max-width: 1023px) calc(50vw - 54px), 25vw"
                }
                src={image.src}
              />
            </figure>
          ))
        : [1, 2, 3, 4].map((item) => (
            <div
              className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-datum-line bg-datum-panel/45 p-4 text-center"
              key={item}
            >
              <div>
                <p className="text-sm font-semibold text-slate-300">Imagen {item}</p>
                <p className="mt-1 text-xs text-slate-500">Espacio reservado</p>
              </div>
            </div>
          ))}
    </div>
  );
}

function SpecRow({
  service,
  technology,
  formats,
  delivery
}: {
  service: string;
  technology: string;
  formats: string;
  delivery: string;
}) {
  return (
    <tr>
      <th className="px-6 py-4 font-semibold text-white" scope="row">{service}</th>
      <td className="px-6 py-4">{technology}</td>
      <td className="px-6 py-4">{formats}</td>
      <td className="px-6 py-4">{delivery}</td>
    </tr>
  );
}
