import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, FaqList, H2, ReserveButton, UpdatedLine } from "@/components/LandingParts";
import { JsonLd } from "@/components/JsonLd";
import { PublicInfoPage } from "@/components/PublicInfoPage";
import { absoluteUrl, site } from "@/lib/site-content";
import { landingPageJsonLd } from "@/lib/structured-data";

const path = "/planos-local-comercial-madrid";
const title = "Planos de tu local comercial en Madrid | DATUM Mediciones";
const description =
  "Planos del estado actual de tu local comercial en Madrid: escaneado láser 3D con ±10 mm, plantas, secciones y alzados en DWG y PDF. Reserva online.";
const h1 = "Planos de tu local comercial en Madrid";
const dateModified = "2026-12-16";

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
    question: "¿Firmáis los planos o hacéis el proyecto del local?",
    answer:
      "No. DATUM entrega planos del estado actual. El proyecto y su firma los hace un técnico competente, que usa nuestros planos como base."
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
    question: "¿Cuánto cuesta levantar un local?",
    answer:
      "Depende del servicio y de la superficie. Los precios \"desde\" están en Servicios. Más información en de qué depende el precio de un levantamiento."
  },
  {
    question: "¿Tengo que estar yo durante la visita?",
    answer:
      "No hace falta que estés, pero puedes. Puedes abrirnos tú, dejarnos las llaves o encargar a una persona de tu confianza que nos abra en tu lugar. Indícanos al reservar cómo se accede al local y si hay zonas que no se puedan recorrer."
  },
  {
    question: "¿Puedo cambiar o cancelar la cita?",
    answer:
      "Sí, hasta 48 horas antes. La reserva automática requiere al menos 24 horas de anticipación. Consulta la Política de cancelación."
  }
];

const faqItems = faq.map((item) => {
  if (item.question === "¿Cuánto cuesta levantar un local?") {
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

export default function PlanosLocalComercialMadridPage() {
  return (
    <PublicInfoPage eyebrow="Servicios" path={path} title={h1}>
      <JsonLd
        data={landingPageJsonLd({
          path,
          name: h1,
          description,
          dateModified,
          service: {
            name: "Planos del estado actual de un local comercial en Madrid",
            description:
              "Escaneado láser 3D de locales comerciales en Madrid y entrega de plantas, secciones y alzados acotados en DWG y PDF, con nube de puntos y modelo 3D opcionales."
          },
          faq
        })}
      />
      <UpdatedLine dateTime={dateModified} label="diciembre 2026" />
      <p>
        Si vas a reformar, alquilar, comprar o cambiar de actividad un local comercial en Madrid, necesitas planos
        fiables de cómo está hoy. DATUM Mediciones escanea el local con láser 3D, con una precisión de ±10 mm, y
        entrega plantas, secciones y alzados acotados en DWG y PDF. Se reserva online.
      </p>
      <p>
        <strong className="font-semibold text-white">DATUM no firma documentación.</strong> Entregamos los planos del
        estado actual; tu arquitecto o aparejador los usa como base de su proyecto y firma lo que corresponda.
      </p>

      <H2>Para qué se usan los planos de un local</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>
          <strong className="font-semibold text-white">Reformar o acondicionar</strong> el local con medidas reales,
          sin cotas a ojo.
        </li>
        <li>
          <strong className="font-semibold text-white">Un proyecto de licencia o de cambio de uso</strong>: el técnico
          parte de los planos del estado actual (más detalle en{" "}
          <Link className={link} href="/planos-ite-licencia-madrid">
            Planos para ITE y licencia
          </Link>
          ).
        </li>
        <li>
          <strong className="font-semibold text-white">Alquilar o comprar</strong>: saber los metros y la distribución
          reales antes de decidir.
        </li>
        <li>
          <strong className="font-semibold text-white">Diseñar la distribución</strong> de mostrador, zona de
          clientes, almacén o cocina sobre un plano exacto.
        </li>
      </ul>

      <H2>Qué recibes</H2>
      <DataTable
        caption="Qué necesitas, servicio, qué entregamos y plazo desde la visita"
        head={["Qué necesitas", "Servicio", "Qué entregamos", "Plazo desde la visita"]}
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
          [
            "Solo la captura, para que tu técnico dibuje",
            "Nube de puntos 3D",
            "La nube de puntos (E57 y RCP)",
            "1-2 días hábiles"
          ],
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

      <H2>Cómo es la visita</H2>
      <p>
        Recorremos el local con el escáner de mano: sala de venta, trastienda, almacén, aseos y, si hay, sótano o
        altillo. Un local de unos 300 m² se captura en menos de 30 minutos. También recogemos la fachada a calle y el
        escaparate. Si hay zonas cerradas o inaccesibles, dínoslo al reservar para acordar el alcance.
      </p>

      <H2>Por qué escanear en lugar de medir a mano</H2>
      <p>
        Un local tiene esquinas torcidas, pilares, huecos y desniveles que con cinta o distanciómetro dan cotas que
        luego no cuadran. La nube de puntos es una copia digital medible del local: cualquier cota que necesite tu
        técnico después se saca del archivo, sin volver a visitarlo.
      </p>
      <p>
        Para una explicación más detallada de qué es un levantamiento de local, lee{" "}
        <Link className={link} href="/blog/levantamiento-local-comercial-madrid">
          Levantamiento de un local comercial en Madrid
        </Link>
        .
      </p>

      <H2>Cuándo no te hace falta (y cuándo preguntarnos antes)</H2>
      <ul className="list-disc space-y-2 pl-6 marker:text-datum-cyan">
        <li>Si solo necesitas una cota o dos, una medición manual puede bastar.</li>
        <li>Si ya tienes planos recientes y fiables del local, no hace falta repetir la medición.</li>
        <li>
          No elaboramos ni firmamos el proyecto de reforma, de actividad ni de cambio de uso: eso es del técnico
          competente.
        </li>
        <li>El modelo 3D incluye solo los elementos visibles al escáner: no modelamos instalaciones ocultas.</li>
        <li>
          La reserva online cubre locales en Madrid ciudad de hasta 1.000 m². Para locales mayores o fuera de Madrid
          ciudad, hacemos presupuesto personalizado: pídelo sin pago en el{" "}
          <Link className="text-datum-cyan underline underline-offset-4 hover:text-cyan-200" href="/#reserva">formulario de reserva</Link>{" "}
          o escríbenos a {site.email}.
        </li>
      </ul>

      <H2>Cómo reservar</H2>
      <ol className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-datum-cyan">
        <li>Elige el servicio y las características del local.</li>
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
