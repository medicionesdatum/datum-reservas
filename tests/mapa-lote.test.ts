import { describe, expect, it } from "vitest";
import { readCoords } from "@/lib/coordenadas";
import { parseInmobiliariaBulk } from "@/lib/inmobiliarias";
import { parseMedicionInput } from "@/lib/mediciones";
import { parseVisitaInput } from "@/lib/visitas";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

describe("parseInmobiliariaBulk", () => {
  it("marca varias agencias como visitadas con la fecha de hoy si no llega otra", () => {
    const result = parseInmobiliariaBulk({ ids: [A, B, A], visitada: true }, "2026-12-09");
    expect(result.data).toEqual({
      ids: [A, B],
      update: { visitada: true, fecha_visita: "2026-12-09" },
      requiresEmail: false
    });
  });

  it("marca el folleto por email con una fecha concreta y exige que tengan email", () => {
    const result = parseInmobiliariaBulk({ ids: [A], folletoEmail: true, fecha: "2026-12-01" }, "2026-12-09");
    expect(result.data).toEqual({
      ids: [A],
      update: { folleto_email: true, fecha_folleto_email: "2026-12-01" },
      requiresEmail: true
    });
  });

  it("al quitar la marca se borra la fecha y no hace falta email", () => {
    expect(parseInmobiliariaBulk({ ids: [A], folletoEmail: false }, "2026-12-09").data).toEqual({
      ids: [A],
      update: { folleto_email: false, fecha_folleto_email: null },
      requiresEmail: false
    });
    expect(parseInmobiliariaBulk({ ids: [A], visitada: false }, "2026-12-09").data?.update).toEqual({
      visitada: false,
      fecha_visita: null
    });
  });

  it("rechaza listas vacías, ids raros, fechas malas y peticiones ambiguas", () => {
    expect(parseInmobiliariaBulk({ ids: [], visitada: true }, "2026-12-09").error).toMatch(/al menos una/i);
    expect(parseInmobiliariaBulk({ ids: ["x"], visitada: true }, "2026-12-09").error).toMatch(/válida/i);
    expect(parseInmobiliariaBulk({ ids: [A], visitada: true, fecha: "2026-02-31" }, "2026-12-09").error).toMatch(/fecha/i);
    expect(parseInmobiliariaBulk({ ids: [A] }, "2026-12-09").error).toMatch(/qué marcar/i);
    expect(parseInmobiliariaBulk({ ids: [A], visitada: true, folletoEmail: true }, "2026-12-09").error).toMatch(/qué marcar/i);
    expect(parseInmobiliariaBulk({ ids: Array.from({ length: 801 }, (_, i) => `${String(i).padStart(36, "0")}`), visitada: true }, "2026-12-09").error).toMatch(/como máximo/i);
  });
});

describe("punto del mapa colocado a mano", () => {
  it("acepta lat y lon juntos y los redondea", () => {
    expect(readCoords({ lat: 40.41689999, lon: -3.70384 }).value).toEqual({ lat: 40.4169, lon: -3.70384 });
    expect(readCoords({}).value).toBeUndefined();
  });

  it("rechaza puntos incompletos o fuera de rango", () => {
    expect(readCoords({ lat: 40.4 }).error).toBeTruthy();
    expect(readCoords({ lat: "40", lon: "-3" }).error).toBeTruthy();
    expect(readCoords({ lat: 95, lon: 0 }).error).toBeTruthy();
    expect(readCoords({ lat: 0, lon: 200 }).error).toBeTruthy();
  });

  it("se acepta al editar una medición o una visita", () => {
    expect(parseMedicionInput({ lat: 40.4, lon: -3.7 }).data).toEqual({ lat: 40.4, lon: -3.7 });
    expect(parseVisitaInput({ lat: 40.4, lon: -3.7 }).data).toEqual({ lat: 40.4, lon: -3.7 });
    expect(parseMedicionInput({ lat: 40.4 }).error).toBeTruthy();
  });
});
