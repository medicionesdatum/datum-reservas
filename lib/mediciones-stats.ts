import type { Medicion } from "@/lib/mediciones";

export type MedicionStat = Pick<Medicion, "estado" | "fecha_medicion" | "sin_medicion" | "cliente" | "importe">;

export type MesStat = { mes: number; mediciones: number; importe: number };
export type ClienteStat = { cliente: string; mediciones: number; importe: number };

/** Una medición cuenta si no está cancelada y se llegó a medir (las «sin medición» no). */
function cuenta(item: MedicionStat) {
  return item.estado !== "cancelado" && !item.sin_medicion;
}

function yearOf(item: MedicionStat) {
  return item.fecha_medicion ? Number(item.fecha_medicion.slice(0, 4)) : null;
}

/** Años con mediciones, del más reciente al más antiguo. */
export function yearsWithData(items: MedicionStat[]) {
  const years = new Set<number>();
  for (const item of items) {
    const year = yearOf(item);
    if (cuenta(item) && year) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

/** Mediciones e importe por mes (1 a 12) de un año. */
export function porMes(items: MedicionStat[], year: number): MesStat[] {
  const meses: MesStat[] = Array.from({ length: 12 }, (_, index) => ({ mes: index + 1, mediciones: 0, importe: 0 }));
  for (const item of items) {
    if (!cuenta(item) || yearOf(item) !== year || !item.fecha_medicion) continue;
    const mes = meses[Number(item.fecha_medicion.slice(5, 7)) - 1];
    mes.mediciones += 1;
    mes.importe += item.importe ?? 0;
  }
  return meses.map((mes) => ({ ...mes, importe: Math.round(mes.importe * 100) / 100 }));
}

/**
 * Clientes con más trabajo: por importe y, si empatan, por número de mediciones.
 * `year` null cuenta todos los años. Agrupa sin distinguir mayúsculas ni espacios sobrantes.
 */
export function topClientes(items: MedicionStat[], year: number | null, limit = 5): { top: ClienteStat[]; sinCliente: number; total: ClienteStat } {
  const grupos = new Map<string, ClienteStat>();
  let sinCliente = 0;
  const total: ClienteStat = { cliente: "Total", mediciones: 0, importe: 0 };
  for (const item of items) {
    if (!cuenta(item)) continue;
    if (year !== null && yearOf(item) !== year) continue;
    total.mediciones += 1;
    total.importe += item.importe ?? 0;
    const nombre = (item.cliente ?? "").trim().replace(/\s+/g, " ");
    if (!nombre) {
      sinCliente += 1;
      continue;
    }
    const clave = nombre.toLowerCase();
    const actual = grupos.get(clave) ?? { cliente: nombre, mediciones: 0, importe: 0 };
    actual.mediciones += 1;
    actual.importe += item.importe ?? 0;
    grupos.set(clave, actual);
  }
  const top = [...grupos.values()]
    .map((entry) => ({ ...entry, importe: Math.round(entry.importe * 100) / 100 }))
    .sort((a, b) => b.importe - a.importe || b.mediciones - a.mediciones || a.cliente.localeCompare(b.cliente))
    .slice(0, limit);
  return { top, sinCliente, total: { ...total, importe: Math.round(total.importe * 100) / 100 } };
}
