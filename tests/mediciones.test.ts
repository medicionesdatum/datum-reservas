import { describe, expect, it } from "vitest";
import { estadoText, formatNumero, isOverdue, parseMedicionInput, responsablesText } from "@/lib/mediciones";

describe("formatNumero", () => {
  it("rellena a tres cifras y añade el sufijo si lo hay", () => {
    expect(formatNumero({ numero: 91, sufijo: "" })).toBe("091");
    expect(formatNumero({ numero: 5, sufijo: "" })).toBe("005");
    expect(formatNumero({ numero: 49, sufijo: "B" })).toBe("049-B");
    expect(formatNumero({ numero: 1234, sufijo: "" })).toBe("1234");
  });
});

describe("estado y responsables", () => {
  it("compone el texto como en el Excel", () => {
    expect(estadoText({ estado: "pendiente_planos", responsables: ["Jonathan", "Dani"], responsable_o: true })).toBe(
      "Pendiente planos (Jonathan o Dani)"
    );
    expect(estadoText({ estado: "hecho", responsables: ["Jonathan", "Dani"], responsable_o: false })).toBe(
      "Hecho (Jonathan y Dani)"
    );
    expect(estadoText({ estado: "cancelado", responsables: [], responsable_o: false })).toBe("Cancelado");
    expect(responsablesText({ responsables: ["Dani"], responsable_o: true })).toBe("Dani");
  });
});

describe("isOverdue", () => {
  it("solo vence si sigue pendiente y la fecha ya pasó", () => {
    expect(isOverdue({ estado: "pendiente_planos", fecha_entrega: "2026-11-30" }, "2026-12-02")).toBe(true);
    expect(isOverdue({ estado: "pendiente_planos", fecha_entrega: "2026-12-02" }, "2026-12-02")).toBe(false);
    expect(isOverdue({ estado: "hecho", fecha_entrega: "2026-11-30" }, "2026-12-02")).toBe(false);
    expect(isOverdue({ estado: "cancelado", fecha_entrega: "2026-11-30" }, "2026-12-02")).toBe(false);
    expect(isOverdue({ estado: "pendiente_medicion_planos", fecha_entrega: null }, "2026-12-02")).toBe(false);
  });
});

describe("parseMedicionInput", () => {
  it("acepta un cuerpo vacío para crear con los valores por defecto", () => {
    expect(parseMedicionInput({})).toEqual({ data: {} });
  });

  it("traduce los campos a columnas y recorta textos", () => {
    const result = parseMedicionInput({
      direccion: "  CL Cid nº3 ",
      fechaMedicion: "2026-11-30",
      fechaEntregaParcial: null,
      fechaEntrega: "2026-12-01",
      estado: "pendiente_planos",
      responsables: ["Jonathan", "Dani", "Dani"],
      responsableO: true,
      sinMedicion: false,
      notas: "  Terraza "
    });
    expect(result.data).toEqual({
      direccion: "CL Cid nº3",
      fecha_medicion: "2026-11-30",
      fecha_entrega_parcial: null,
      fecha_entrega: "2026-12-01",
      estado: "pendiente_planos",
      responsables: ["Jonathan", "Dani"],
      responsable_o: true,
      sin_medicion: false,
      notas: "Terraza"
    });
  });

  it("vacía las notas y las fechas cuando llegan vacías", () => {
    expect(parseMedicionInput({ notas: "   ", fechaEntrega: "" }).data).toEqual({ notas: null, fecha_entrega: null });
  });

  it("rechaza fechas, estados y responsables no válidos", () => {
    expect(parseMedicionInput({ fechaEntrega: "2026-02-31" }).error).toBeDefined();
    expect(parseMedicionInput({ fechaMedicion: "01/12/2026" }).error).toBeDefined();
    expect(parseMedicionInput({ estado: "terminado" }).error).toBeDefined();
    expect(parseMedicionInput({ responsables: "Dani" }).error).toBeDefined();
    expect(parseMedicionInput({ responsables: ["a", "b", "c", "d", "e", "f", "g"] }).error).toBeDefined();
    expect(parseMedicionInput({ responsables: [""] }).error).toBeDefined();
    expect(parseMedicionInput({ direccion: "x".repeat(201) }).error).toBeDefined();
    expect(parseMedicionInput({ notas: "x".repeat(1001) }).error).toBeDefined();
    expect(parseMedicionInput(null).error).toBeDefined();
    expect(parseMedicionInput([]).error).toBeDefined();
  });

  it("nunca acepta el número ni el sufijo: los asigna la base de datos", () => {
    expect(parseMedicionInput({ numero: 5, sufijo: "B", id: "x" }).data).toEqual({});
  });
});
