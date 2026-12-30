import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, FaqList, H2, ReserveButton, UpdatedLine } from "@/components/LandingParts";
import { JsonLd } from "@/components/JsonLd";
import { PublicInfoPage } from "@/components/PublicInfoPage";
import { absoluteUrl, site } from "@/lib/site-content";
import { landingPageJsonLd } from "@/lib/structured-data";

const path = "/planos-ite-licencia-madrid";
const title = "Planos para ITE y licencia en Madrid | DATUM Mediciones";
const description =
  "Planos del estado actual de edificios, viviendas y locales en Madrid para tu técnico: escaneado láser 3D, plantas, secciones y alzados en DWG y PDF.";
const h1 = "Planos del estado actual para la ITE y para licencias en Madrid";
const dateModified = "2026-12-15";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: absoluteUrl(path) },
  openGraph: { title, description, url: absoluteUrl(path) }
};

const link = "text-datum-cyan underline underline-offset-4 hover:text-cyan-200";
const precioPath = "/blog/de-que-depende-el-precio-de-un-levantamiento-de-planos";

const faq = [
  {
    question: "¿Firmáis los planos o hacéis la ITE?",
    answer:
      "No. DATUM entrega planos del estado actual. La ITE y los proyectos los redacta y firma un técnico competente, que usa nuestros planos como base."
  },
  {
    question: "¿Qué formatos entregáis?",
    answer:
      "La nube de puntos en E57 y RCP; los planos en DXF/DWG editable y PDF; y los modelos 3D en RVT/IFC, además de DXF/DWG y PDF."
  },
  {
    question: "¿Cuánto tarda?",
    answer:
      "Desde la visita: 1-2 días hábiles la nube de puntos, 2-3 los planos 2D y 3-5 el modelo 3D en Revit."
  },
  { question: "¿Qué precisión tienen los planos?", answer: "±10 mm." },
  {
    question: "¿Puedo contratarlo yo o tiene que ser mi técnico?",
    answer:
      "Puedes contratarlo tú o tu técnico. Lo importante es que quien redacte la ITE o el proyecto indique qué planos necesita."
  },
  {
    question: "¿Cuánto cuesta?",
    answer:
      "Depende del servicio y de la superficie. Los precios \"desde\" están en Servicios. Más información en de qué depende el precio de un levantamiento."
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
          . Más información en{" "}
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

export default function PlanosIteLicenciaMadridPage() {
  return (
    <PublicInfoPage eyebrow="Servicios" path={path} title={h1}>
      <JsonLd
        data={landingPageJsonLd({
          path,
          name: h1,
          description,
          dateModified,
          service: {
            name: "Planos del estado actual para ITE y licencia en Madrid",
            description:
              "Escaneado láser 3D de edificios, viviendas y locales en Madrid y entrega de plantas, secciones y alzados acotados en DWG y PDF para el técnico que redacta la ITE o el proyecto de licencia."
          },
          faq
        })}
      />
      <UpdatedLine dateTime={dateModified} label="diciembre 2026" />
      <p>
        Si tu técnico necesita planos del estado actual de un edificio, una vivienda o un local en Madrid para la ITE
        o para una licencia, DATUM Mediciones los prepara con escaneado láser 3D, con una precisión de ±10 mm.
        Entregamos plantas, secciones y alzados acotados en DWG y PDF, para que quien redacta la inspección o el
        proyecto trabaje sobre medidas reales. Se reserva online.
      </p>
      <p>
        <strong className="font-semibold text-white">DATUM no firma documentación.</strong> Entregamos los planos y es
        tu técnico competente (arquitecto o aparejador) quien decide cómo usarlos, los incorpora a su trabajo y firma
        lo que corresponda.
      </p>

      <H2>Qué recibes</H2>
      <DataTable
        caption="Qué necesita tu técnico, servicio, qué entregamos y plazo desde la visita"
        head={["Qué necesita tu técnico", "Servicio", "Qué entregamos", "Plazo desde la visita"]}
        rows={[
          [
            "Una distribución con superficies",
            "Planos 2D solo planta",
            "Planta acotada con superficies por estancia (DXF/DWG y PDF)",
            "2-3 días hábiles"
          ],
          [
            "Planos del estado actual para trabajar",
            "Planos 2D del estado actual",
            "Planta, sección y alzado acotados, con la nube de puntos (DXF/DWG y PDF)",
            "2-3 días hábiles"
          ],
          ["Solo la captura, para que él dibuje", "Nube de puntos 3D", "La nube de puntos (E57 y RCP)", "1-2 días hábiles"],
          [
            "Un modelo sobre el que proyectar",
            "Modelo 3D en Revit",
            "Modelo con los elementos visibles al escáner (RVT/IFC), además de DXF/DWG y PDF",
            "3-5 días hábiles"
          ]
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

      <H2>Para la ITE</H2>
      <p>
        La Inspección Técnica de Edificios la redacta un técnico competente. Antes de empezar necesita planos fiables
        del edificio tal como está. Con nuestro escaneado le damos esa base sin que tenga que medir a mano: plantas,
        secciones y alzados en DWG y PDF, que abre con los programas habituales.
      </p>
      <p>
        Medimos todo lo que se puede recorrer con el escáner durante la visita: viviendas, zonas comunes (portal,
        escaleras, patios, trasteros, garajes), azoteas y cubiertas accesibles, y las fachadas, tanto las interiores y
        de patios como la exterior de calle. Las cubiertas a las que no se puede acceder quedan fuera, porque no
        hacemos vuelo con dron. Si hay algo cerrado o inaccesible, dínoslo al reservar para acordar el alcance.
      </p>

      <H2>Para una licencia</H2>
      <p>
        Para pedir una licencia de obra, de actividad o de cambio de uso, el técnico que firma el proyecto parte de los
        planos del estado actual del inmueble. Nosotros hacemos esa parte: medimos el local, la vivienda o el edificio
        y entregamos los planos acotados. El proyecto, los requisitos del trámite y la firma son del técnico.
      </p>
      <p>
        Esto sirve en viviendas que se reforman, en locales comerciales y en edificios completos. Si tu local es de
        Madrid ciudad y de hasta 1.000 m², puedes reservar online.
      </p>

      <H2>Por qué escanear en lugar de medir a mano</H2>
      <p>
        Medir un edificio con cinta o distanciómetro lleva horas y deja cotas que luego no cuadran. Con el escáner
        capturamos el espacio completo en una sola pasada: unos 300 m² en menos de 30 minutos. Esa nube de puntos es
        una copia digital medible del inmueble, y cualquier cota que necesite tu técnico después se saca del archivo,
        sin volver al edificio.
      </p>

      <p>
        Relacionado:{" "}
        <Link className={link} href="/planos-local-comercial-madrid">
          planos de tu local comercial en Madrid
        </Link>
        .
      </p>

      <H2>Cuándo no te hace falta (y cuándo preguntarnos antes)</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>Si solo necesitas una cota o dos, una medición manual puede bastar.</li>
        <li>Si ya tienes planos recientes y fiables del inmueble, no hace falta repetir la medición.</li>
        <li>
          No elaboramos ni firmamos el informe de la ITE ni el proyecto de la licencia: eso es del técnico competente.
        </li>
        <li>No medimos cubiertas a las que no se pueda acceder (no hacemos vuelo con dron).</li>
        <li>El modelo 3D incluye solo los elementos visibles al escáner: no modelamos instalaciones ocultas.</li>
        <li>
          La reserva online cubre inmuebles en Madrid ciudad de hasta 1.000 m². Para edificios mayores o fuera de
          Madrid ciudad, hacemos presupuesto personalizado: pídelo sin pago en el{" "}
          <Link className="text-datum-cyan underline underline-offset-4 hover:text-cyan-200" href="/#reserva">formulario de reserva</Link>{" "}
          o escríbenos a {site.email}.
        </li>
      </ul>

      <H2>Cómo reservar</H2>
      <ol className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-datum-cyan">
        <li>Elige el servicio y las características del inmueble.</li>
        <li>Indica el tipo de representación que necesitas.</li>
        <li>Rellena tus datos y elige fecha.</li>
        <li>Paga el depósito online y recibe la confirmación.</li>
      </ol>
      <p>
        Más detalle en{" "}
        <Link className={link} href="/como-trabajamos">
          Cómo trabajamos
        </Link>
        .
      </p>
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
