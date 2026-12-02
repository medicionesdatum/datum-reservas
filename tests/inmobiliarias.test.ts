import { describe, expect, it } from "vitest";
import { MAX_NOTAS_LENGTH, parseInmobiliariaUpdate } from "@/lib/inmobiliarias";

const today = "2026-12-03";

describe("parseInmobiliariaUpdate", () => {
  it("visitada sin fecha usa la de hoy y recorta las notas", () => {
    const result = parseInmobiliariaUpdate({ visitada: true, notas: "  Dejado folleto  " }, today);
    expect(result.data).toEqual({ visitada: true, fecha_visita: today, notas: "Dejado folleto" });
  });

  it("respeta una fecha válida y descarta la fecha si no está visitada", () => {
    expect(parseInmobiliariaUpdate({ visitada: true, fechaVisita: "2026-11-30" }, today).data?.fecha_visita).toBe("2026-11-30");
    expect(parseInmobiliariaUpdate({ visitada: false, fechaVisita: "2026-11-30" }, today).data?.fecha_visita).toBeNull();
  });

  it("notas vacías se guardan como null", () => {
    expect(parseInmobiliariaUpdate({ visitada: false, notas: "   " }, today).data?.notas).toBeNull();
  });

  it("rechaza datos no válidos", () => {
    expect(parseInmobiliariaUpdate(null, today).error).toBeTruthy();
    expect(parseInmobiliariaUpdate({ visitada: "si" }, today).error).toBeTruthy();
    expect(parseInmobiliariaUpdate({ visitada: true, fechaVisita: "2026-02-31" }, today).error).toMatch(/fecha/);
    expect(parseInmobiliariaUpdate({ visitada: true, fechaVisita: "03/12/2026" }, today).error).toMatch(/fecha/);
    expect(parseInmobiliariaUpdate({ visitada: false, notas: 5 }, today).error).toBeTruthy();
    expect(parseInmobiliariaUpdate({ visitada: false, notas: "x".repeat(MAX_NOTAS_LENGTH + 1) }, today).error).toMatch(/1000/);
  });
});
