import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, FaqList, H2, ReserveButton, UpdatedLine } from "@/components/LandingParts";
import { JsonLd } from "@/components/JsonLd";
import { PublicInfoPage } from "@/components/PublicInfoPage";
import { absoluteUrl, site } from "@/lib/site-content";
import { landingPageJsonLd } from "@/lib/structured-data";

const path = "/levantamiento-planos-vivienda-reforma-madrid";
const title = "Planos de tu vivienda para reformar en Madrid | DATUM";
const description =
  "Levantamiento de planos de tu piso o casa en Madrid para reformar: escaneado láser 3D (±10 mm) y planos 2D para tu arquitecto. Reserva online.";
const h1 = "Planos del estado actual de tu vivienda para reformar, en Madrid";
const dateModified = "2026-12-15";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: absoluteUrl(path) },
  openGraph: { title, description, url: absoluteUrl(path) }
};

const link = "text-datum-cyan underline underline-offset-4 hover:text-cyan-200";
const precioPath = "/blog/de-que-depende-el-precio-de-un-levantamiento-de-planos";
const elegirPath = "/blog/nube-planos-o-modelo-3d-como-elegir";
const localPath = "/blog/levantamiento-local-comercial-madrid";

const faq = [
  {
    question: "¿Cuánto tarda en estar listo?",
    answer: "Desde la visita: 1-2 días hábiles la nube de puntos, 2-3 los planos 2D y 3-5 el modelo 3D en Revit."
  },
  { question: "¿Qué precisión tienen los planos?", answer: "±10 mm." },
  {
    question: "¿Tengo que estar en casa durante el escaneado?",
    answer:
      "No es imprescindible, pero necesitamos que una persona facilite el acceso y resuelva dudas puntuales."
  },
  {
    question: "¿Sirve para llevárselo a mi arquitecto o constructor?",
    answer:
      "Sí. Los planos se entregan en DXF/DWG editable y PDF, formatos que abren los programas habituales de proyecto."
  },
  {
    question: "¿Cuánto cuesta?",
    answer:
      "Depende del servicio y de la superficie. Los precios \"desde\" están en Servicios. Puedes leer también de qué depende el precio de un levantamiento."
  },
  {
    question: "¿Puedo cambiar o cancelar la cita?",
    answer:
      "Sí, hasta 48 horas antes. La reserva automática requiere al menos 24 horas de anticipación. Consulta la Política de cancelación."
  }
];

const faqItems = faq.map((item) => {
  if (item.question === "¿Cuánto cuesta?") {
    return {
      question: item.question,
      answer: (
        <>
          Depende del servicio y de la superficie. Los precios &quot;desde&quot; están en{" "}
          <Link className={link} href="/servicios">
            Servicios
          </Link>
          . Puedes leer también{" "}
          <Link className={link} href={precioPath}>
            de qué depende el precio de un levantamiento
          </Link>
          .
        </>
      )
    };
  }
  if (item.question === "¿Puedo cambiar o cancelar la cita?") {
    return {
      question: item.question,
      answer: (
        <>
          Sí, hasta 48 horas antes. La reserva automática requiere al menos 24 horas de anticipación. Consulta la{" "}
          <Link className={link} href="/politica-cancelacion">
            Política de cancelación
          </Link>
          .
        </>
      )
    };
  }
  return item;
});

export default function ViviendaReformaMadridPage() {
  return (
    <PublicInfoPage eyebrow="Servicios" path={path} title={h1}>
      <JsonLd
        data={landingPageJsonLd({
          path,
          name: h1,
          description,
          dateModified,
          service: {
            name: "Planos del estado actual de una vivienda para reformar en Madrid",
            description:
              "Escaneado láser 3D de pisos y casas en Madrid y entrega de planos 2D del estado actual (planta, sección y alzado) en DXF/DWG y PDF para el arquitecto, interiorista o constructor de la reforma."
          },
          faq
        })}
      />
      <UpdatedLine dateTime={dateModified} label="diciembre 2026" />
      <p>
        Si vas a reformar un piso o una casa en Madrid, antes de proyectar necesitas unos planos que reflejen cómo
        está hoy. DATUM Mediciones escanea la vivienda con láser 3D, con una precisión de ±10 mm, y te entrega planos
        2D del estado actual (planta, sección y alzado) en DXF/DWG y PDF, listos para tu arquitecto, interiorista o
        constructor. Se reserva online y la visita dura poco.
      </p>

      <H2>Por qué conviene medir bien antes de reformar</H2>
      <p>
        Los planos antiguos de una vivienda rara vez coinciden con lo que hay: tabiques movidos, reformas anteriores,
        metros que no cuadran. Reformar sobre cotas erróneas suele traducirse en ajustes de última hora, cambios de
        mobiliario o medidas que no encajan. Con el escáner capturamos el espacio completo en una sola pasada y las
        cotas se sacan después del archivo, sin volver a la vivienda.
      </p>

      <H2>Qué recibes</H2>
      <DataTable
        caption="Qué necesitas, servicio, qué entregamos y plazo desde la visita"
        head={["Qué necesitas", "Servicio", "Qué entregamos", "Plazo desde la visita"]}
        rows={[
          [
            "Un plano de la distribución actual",
            "Planos 2D solo planta",
            "Planta acotada con superficies por estancia (DXF/DWG y PDF)",
            "2-3 días hábiles"
          ],
          [
            "Planos completos para proyectar",
            "Planos 2D del estado actual",
            "Planta, sección y alzado acotados, con la nube de puntos (DXF/DWG y PDF)",
            "2-3 días hábiles"
          ],
          [
            "Un modelo para trabajar en 3D",
            "Modelo 3D en Revit",
            "Modelo con los elementos visibles al escáner (RVT/IFC), además de DXF/DWG y PDF",
            "3-5 días hábiles"
          ],
          ["Solo el escaneado", "Nube de puntos 3D", "La nube de puntos (E57 y RCP)", "1-2 días hábiles"]
        ]}
      />
      <p>
        Los precios &quot;desde&quot; de cada servicio, sin IVA, están en{" "}
        <Link className={link} href="/servicios">
          Servicios
        </Link>
        .
      </p>
      <p>
        <ReserveButton />
      </p>

      <H2>Cómo elegir</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>
          <strong className="font-semibold text-white">Solo planta:</strong> suele bastar cuando necesitas la
          distribución y las superficies para plantear una reforma o hablar con un profesional.
        </li>
        <li>
          <strong className="font-semibold text-white">Planos 2D del estado actual:</strong> cuando tu arquitecto o
          aparejador necesita planta, sección y alzado acotados.
        </li>
        <li>
          <strong className="font-semibold text-white">Modelo 3D en Revit:</strong> si quien proyecta trabaja sobre un
          modelo.
        </li>
      </ul>
      <p>
        Si dudas, la guía{" "}
        <Link className={link} href={elegirPath}>
          Nube de puntos, planos 2D o modelo 3D: cómo elegir
        </Link>{" "}
        lo explica con ejemplos.
      </p>

      <H2>Cómo es la visita</H2>
      <p>
        Vamos a la vivienda y la escaneamos con Leica BLK2GO, caminando por las estancias. Unos 300 m² se capturan en
        menos de 30 minutos. Necesitamos que una persona facilite el acceso y resuelva dudas puntuales; no hace falta
        que estés durante todo el escaneado. Más detalle en{" "}
        <Link className={link} href="/como-trabajamos">
          Cómo trabajamos
        </Link>
        .
      </p>

      <H2>Para quién es</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>
          <strong className="font-semibold text-white">Propietarios que van a reformar</strong> su piso o casa.
        </li>
        <li>
          <strong className="font-semibold text-white">Estudios de arquitectura e interiorismo</strong> que necesitan
          una base fiable.
        </li>
        <li>
          <strong className="font-semibold text-white">Constructoras y reformistas</strong> que necesitan medir antes
          de presupuestar.
        </li>
      </ul>
      <p>
        Relacionado:{" "}
        <Link className={link} href="/planos-ite-licencia-madrid">
          planos para ITE y licencia
        </Link>{" "}
        y{" "}
        <Link className={link} href={localPath}>
          levantamiento de un local comercial en Madrid
        </Link>
        .
      </p>

      <H2>Cuándo no te hace falta</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>Si solo necesitas una cota o dos, una medición manual puede bastar.</li>
        <li>Si ya tienes planos recientes y fiables, no hace falta repetir la medición.</li>
        <li>El modelo 3D incluye solo los elementos visibles al escáner: no modelamos instalaciones ocultas.</li>
        <li>
          La reserva online cubre viviendas en Madrid ciudad de hasta 1.000 m². Fuera de Madrid ciudad o por encima,
          hacemos presupuesto personalizado: pídelo sin pago en el{" "}
          <Link className="text-datum-cyan underline underline-offset-4 hover:text-cyan-200" href="/#reserva">formulario de reserva</Link>{" "}
          o escríbenos a {site.email}.
        </li>
      </ul>

      <p>
        <ReserveButton />
      </p>

      <H2>Preguntas frecuentes</H2>
      <FaqList items={faqItems} />

      <H2>Contacto</H2>
      <p>
        DATUM Mediciones · {site.address.streetAddress}, {site.address.postalCode} Madrid · {site.email} ·{" "}
        {site.phones[0]} (también WhatsApp) · {site.phones[1]}
        <br />
        Lunes a jueves de 08:30 a 17:00; viernes de 08:30 a 14:30.
      </p>
    </PublicInfoPage>
  );
}
