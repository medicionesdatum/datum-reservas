import { BASIC_ADDITIONAL_PLAN_PRICE, basicPriceRanges, BASIC_MAX_SURFACE_LABEL, formatCurrency } from "@/lib/pricing";
import { site } from "@/lib/site-content";

const chips = ["Solo planta", "PDF y AutoCAD (DWG)", "Entrega al día siguiente"] as const;

const included = [
  "Plano de planta acotado en PDF y AutoCAD (DWG)",
  "Superficie útil por estancia, total útil y total construida",
  "Cotas generales y altura por estancia"
] as const;

const notIncluded = [
  "Secciones ni alzados",
  "Detalle de carpinterías, mobiliario o instalaciones",
  "Revisión técnica en profundidad"
] as const;

function Bullets({ items, tone }: { items: readonly string[]; tone: "ok" | "no" }) {
  return (
    <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-300">
      {items.map((item) => (
        <li className="flex gap-3" key={item}>
          <span
            className={`mt-2 size-1.5 shrink-0 rounded-full ${tone === "ok" ? "bg-green-400" : "bg-red-400"}`}
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Información del servicio Planos Básicos, encima del asistente de reserva. */
export function BasicServiceInfo({ onShowPremium }: { onShowPremium: () => void }) {
  return (
    <div className="mx-auto mb-6 max-w-7xl">
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <li
            className="rounded border border-datum-line bg-white/5 px-3 py-1.5 text-xs text-slate-200"
            key={chip}
          >
            {chip}
          </li>
        ))}
      </ul>
      <p className="mt-5 max-w-3xl leading-7 text-slate-300">
        Un servicio básico de medición y levantamiento de plano 2D sin detalle, para quienes no necesitan tanta
        información. Medimos tu local o vivienda en una sola visita y te entregamos un plano de planta acotado.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-datum-line bg-white/5 p-6">
          <h3 className="text-lg font-semibold text-white">Qué recibes</h3>
          <Bullets items={included} tone="ok" />
        </section>
        <section className="rounded-lg border border-datum-line bg-white/5 p-6">
          <h3 className="text-lg font-semibold text-white">Qué no incluye</h3>
          <Bullets items={notIncluded} tone="no" />
        </section>
        <section className="rounded-lg border border-datum-line bg-white/5 p-6">
          <h3 className="text-lg font-semibold text-white">Tarifa por inmueble</h3>
          <p className="mt-1 text-xs text-slate-400">Madrid ciudad, sin IVA</p>
          <dl className="mt-3 space-y-2 text-sm">
            {basicPriceRanges.map((range) => (
              <div className="flex justify-between gap-4 border-b border-white/10 pb-2" key={range.label}>
                <dt className="text-slate-300">{range.label}</dt>
                <dd className="font-semibold text-white">{formatCurrency(range.price)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-b border-white/10 pb-2">
              <dt className="text-slate-300">Cada planta adicional</dt>
              <dd className="font-semibold text-white">+ {formatCurrency(BASIC_ADDITIONAL_PLAN_PRICE)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-300">Más de {BASIC_MAX_SURFACE_LABEL} m²</dt>
              <dd className="text-slate-300">
                <a className="underline underline-offset-4 hover:text-datum-cyan" href={`mailto:${site.email}`}>
                  Consúltanos
                </a>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <p className="mt-5 rounded-lg border border-dashed border-datum-cyan/40 bg-datum-cyan/5 px-5 py-4 text-sm text-slate-200">
        ¿Necesitas más detalle (secciones, alzados, modelo 3D)?{" "}
        <button
          className="font-semibold text-datum-cyan underline underline-offset-4 hover:text-cyan-200"
          onClick={onShowPremium}
          type="button"
        >
          Ver servicio premium →
        </button>
      </p>
    </div>
  );
}
