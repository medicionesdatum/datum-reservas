import { describe, expect, it } from "vitest";
import { parseMedicionInput } from "@/lib/mediciones";
import { camposDeVisita, medicionDesdeReserva, medicionDesdeVisita } from "@/lib/mediciones-sync";
import { porMes, topClientes, yearsWithData, type MedicionStat } from "@/lib/mediciones-stats";

function med(extra: Partial<MedicionStat>): MedicionStat {
  return { estado: "hecho", fecha_medicion: "2026-03-10", sin_medicion: false, cliente: "DIEMAR", importe: 100, ...extra };
}

describe("cliente e importe en una medición", () => {
  it("guarda el cliente sin espacios sobrantes y vacío lo borra", () => {
    expect(parseMedicionInput({ cliente: "  Carlos_DOTEC  " }).data).toEqual({ cliente: "Carlos_DOTEC" });
    expect(parseMedicionInput({ cliente: "Jorge   DOLIC" }).data).toEqual({ cliente: "Jorge DOLIC" });
    expect(parseMedicionInput({ cliente: "" }).data).toEqual({ cliente: null });
    expect(parseMedicionInput({ cliente: 5 }).error).toBeTruthy();
    expect(parseMedicionInput({ cliente: "x".repeat(121) }).error).toMatch(/120/);
  });

  it("acepta el importe como número o texto con coma, y rechaza lo raro", () => {
    expect(parseMedicionInput({ importe: 350 }).data).toEqual({ importe: 350 });
    expect(parseMedicionInput({ importe: "175,5" }).data).toEqual({ importe: 175.5 });
    expect(parseMedicionInput({ importe: "" }).data).toEqual({ importe: null });
    expect(parseMedicionInput({ importe: null }).data).toEqual({ importe: null });
    expect(parseMedicionInput({ importe: "abc" }).error).toMatch(/importe/i);
    expect(parseMedicionInput({ importe: -5 }).error).toMatch(/importe/i);
  });
});

describe("medición creada desde una visita o una reserva web", () => {
  const visita = { id: "v1", cliente: "Ana Pérez", direccion: "Calle Mayor 5", fecha: "2026-12-20", tecnico: "Jonathan", notas: "Llamar antes", lat: 40.4, lon: -3.7 };

  it("copia cliente, dirección, fecha, técnico y punto del mapa", () => {
    expect(medicionDesdeVisita(visita)).toEqual({
      visita_id: "v1",
      cliente: "Ana Pérez",
      direccion: "Calle Mayor 5",
      fecha_medicion: "2026-12-20",
      responsables: ["Jonathan"],
      notas: "Llamar antes",
      lat: 40.4,
      lon: -3.7
    });
  });

  it("al actualizar no toca las notas ni el estado", () => {
    expect(Object.keys(camposDeVisita(visita)).sort()).toEqual(["cliente", "direccion", "fecha_medicion", "lat", "lon", "responsables"]);
    expect(camposDeVisita({ ...visita, tecnico: null }).responsables).toEqual([]);
  });

  it("una reserva web trae el importe sin IVA redondeado", () => {
    const result = medicionDesdeReserva(
      { id: "r1", customer_name: "Pedro Gil", full_address: "Gran Vía 1, Madrid", visit_date: "2026-12-15", taxable_base: "247.5" },
      { lat: 40.42, lon: -3.7 }
    );
    expect(result).toEqual({
      reserva_id: "r1",
      cliente: "Pedro Gil",
      direccion: "Gran Vía 1, Madrid",
      fecha_medicion: "2026-12-15",
      importe: 247.5,
      lat: 40.42,
      lon: -3.7
    });
  });
});

describe("estadísticas de mediciones", () => {
  const items: MedicionStat[] = [
    med({ fecha_medicion: "2026-01-05", cliente: "DIEMAR", importe: 300 }),
    med({ fecha_medicion: "2026-01-20", cliente: "diemar ", importe: 200 }),
    med({ fecha_medicion: "2026-02-02", cliente: "Carlos_DOTEC", importe: 900 }),
    med({ fecha_medicion: "2026-02-03", cliente: null, importe: 50 }),
    med({ fecha_medicion: "2026-02-04", cliente: "Cancelado SA", importe: 999, estado: "cancelado" }),
    med({ fecha_medicion: "2026-02-05", cliente: "Sin medir SL", importe: 999, sin_medicion: true }),
    med({ fecha_medicion: "2025-12-30", cliente: "Jorge_DOLIC", importe: 400 }),
    med({ fecha_medicion: null, cliente: "Sin fecha", importe: 10 })
  ];

  it("cuenta por mes sin canceladas ni «sin medición»", () => {
    const meses = porMes(items, 2026);
    expect(meses).toHaveLength(12);
    expect(meses[0]).toEqual({ mes: 1, mediciones: 2, importe: 500 });
    expect(meses[1]).toEqual({ mes: 2, mediciones: 2, importe: 950 });
    expect(meses[11].mediciones).toBe(0);
  });

  it("lista los años con datos, del más reciente al más antiguo", () => {
    expect(yearsWithData(items)).toEqual([2026, 2025]);
  });

  it("el top agrupa clientes sin distinguir mayúsculas y ordena por importe", () => {
    const { top, sinCliente, total } = topClientes(items, 2026);
    expect(top.map((entry) => entry.cliente)).toEqual(["Carlos_DOTEC", "DIEMAR"]);
    expect(top[1]).toEqual({ cliente: "DIEMAR", mediciones: 2, importe: 500 });
    expect(sinCliente).toBe(1);
    expect(total).toEqual({ cliente: "Total", mediciones: 4, importe: 1450 });
  });

  it("con todos los años suma también el anterior y limita a 5", () => {
    expect(topClientes(items, null).top.map((entry) => entry.cliente)).toEqual(["Carlos_DOTEC", "DIEMAR", "Jorge_DOLIC", "Sin fecha"]);
    const many = Array.from({ length: 8 }, (_, index) => med({ cliente: `C${index}`, importe: index }));
    expect(topClientes(many, 2026).top).toHaveLength(5);
  });

  it("si no hay importes ordena por número de mediciones", () => {
    const sinImporte = [med({ cliente: "A", importe: null }), med({ cliente: "B", importe: null }), med({ cliente: "B", importe: null })];
    expect(topClientes(sinImporte, 2026).top[0]).toEqual({ cliente: "B", mediciones: 2, importe: 0 });
  });
});
