"use client";

import { useMemo, useState } from "react";
import type { Medicion } from "@/lib/mediciones";
import { porMes, topClientes, yearsWithData } from "@/lib/mediciones-stats";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function euros(value: number) {
  return value.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
}

export default function MedicionesStats({ items }: { items: Medicion[] }) {
  const years = useMemo(() => yearsWithData(items), [items]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [scope, setScope] = useState<"year" | "all">("year");
  const year = chosen !== null && years.includes(chosen) ? chosen : (years[0] ?? new Date().getFullYear());

  const meses = useMemo(() => porMes(items, year), [items, year]);
  const best = Math.max(1, ...meses.map((mes) => mes.mediciones));
  const totalYear = meses.reduce((sum, mes) => sum + mes.mediciones, 0);
  const importeYear = meses.reduce((sum, mes) => sum + mes.importe, 0);
  const { top, sinCliente, total } = useMemo(() => topClientes(items, scope === "year" ? year : null), [items, scope, year]);
  const topMax = Math.max(1, ...top.map((entry) => entry.importe));
  const topMaxCount = Math.max(1, ...top.map((entry) => entry.mediciones));
  const byAmount = top.some((entry) => entry.importe > 0);

  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="text-slate-300" htmlFor="stats-year">Año</label>
          <select className="rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white [color-scheme:dark]" id="stats-year" onChange={(event) => setChosen(Number(event.target.value))} value={year}>
            {(years.length ? years : [year]).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <p className="text-xs text-slate-400">No cuentan las canceladas ni las «sin medición».</p>
        </div>

        <section className="rounded-lg border border-datum-line bg-[#091827] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-white">Mediciones por mes · {year}</h2>
            <p className="text-sm text-slate-300">{totalYear} en el año{importeYear > 0 ? ` · ${euros(importeYear)} sin IVA` : ""}</p>
          </div>
          <div className="mt-4 flex h-48 items-end gap-1.5 sm:gap-2" role="img" aria-label={`Mediciones por mes de ${year}`}>
            {meses.map((mes) => (
              <div className="flex h-full flex-1 flex-col items-center justify-end gap-1" key={mes.mes} title={`${MESES[mes.mes - 1]}: ${mes.mediciones} mediciones${mes.importe ? ` · ${euros(mes.importe)}` : ""}`}>
                <span className="text-xs tabular-nums text-slate-200">{mes.mediciones || ""}</span>
                <div className="w-full rounded-t bg-datum-cyan/80" style={{ height: `${(mes.mediciones / best) * 78}%`, minHeight: mes.mediciones ? 4 : 1, opacity: mes.mediciones ? 1 : 0.25 }} />
                <span className="text-[11px] uppercase text-slate-400">{MESES[mes.mes - 1]}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-datum-line bg-[#091827] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-white">Top 5 de clientes</h2>
            <div className="flex gap-1 text-xs" role="group" aria-label="Periodo del top">
              <button aria-pressed={scope === "year"} className={`rounded-full border px-3 py-1 ${scope === "year" ? "border-datum-cyan bg-datum-cyan/10 text-white" : "border-datum-line text-slate-400"}`} onClick={() => setScope("year")} type="button">{year}</button>
              <button aria-pressed={scope === "all"} className={`rounded-full border px-3 py-1 ${scope === "all" ? "border-datum-cyan bg-datum-cyan/10 text-white" : "border-datum-line text-slate-400"}`} onClick={() => setScope("all")} type="button">Todos los años</button>
            </div>
          </div>
          {top.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Todavía no hay clientes anotados en este periodo. Escribe el cliente de cada medición en la tabla.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {top.map((entry, index) => (
                <li key={entry.cliente}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-white"><span className="mr-2 text-slate-500">{index + 1}</span>{entry.cliente}</span>
                    <span className="text-slate-300">
                      {entry.mediciones} {entry.mediciones === 1 ? "medición" : "mediciones"}
                      {entry.importe > 0 ? ` · ${euros(entry.importe)}` : ""}
                      {total.importe > 0 && entry.importe > 0 ? ` · ${Math.round((entry.importe / total.importe) * 100)} %` : total.mediciones > 0 ? ` · ${Math.round((entry.mediciones / total.mediciones) * 100)} %` : ""}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-white/10">
                    <div className="h-2 rounded bg-datum-cyan" style={{ width: `${byAmount ? (entry.importe / topMax) * 100 : (entry.mediciones / topMaxCount) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-xs text-slate-400">
            Total del periodo: {total.mediciones} mediciones{total.importe > 0 ? ` · ${euros(total.importe)} sin IVA` : ""}.
            {sinCliente > 0 ? ` ${sinCliente} sin cliente anotado.` : ""} El porcentaje es sobre el total{byAmount ? " en euros" : ""}. Los importes salen de la columna «Importe» de la tabla (las reservas web lo traen solas).
          </p>
        </section>
      </div>
    </div>
  );
}
