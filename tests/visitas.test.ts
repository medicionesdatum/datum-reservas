import { describe, expect, it } from "vitest";
import { parseVisitaInput, visitasSolapan } from "@/lib/visitas";

describe("parseVisitaInput", () => {
  it("exige cliente, fecha y hora al crear", () => {
    expect(parseVisitaInput({ fecha: "2026-12-10", hora: "10:00", tecnico: "Dani" }, { create: true }).error).toMatch(/cliente/i);
    expect(parseVisitaInput({ cliente: "Ana", hora: "10:00", tecnico: "Dani" }, { create: true }).error).toMatch(/fecha/i);
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", tecnico: "Dani" }, { create: true }).error).toMatch(/hora/i);
  });

  it("exige indicar quién lleva la visita, y que sea alguien del equipo", () => {
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", hora: "10:00" }, { create: true }).error).toMatch(/quién/i);
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", hora: "10:00", tecnico: "" }, { create: true }).error).toMatch(/quién/i);
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", hora: "10:00", tecnico: "Pepe" }, { create: true }).error).toMatch(/quién/i);
    // Olivia, Alan y Luis solo figuran en mediciones antiguas: no llevan visitas.
    expect(parseVisitaInput({ tecnico: "Olivia" }).error).toMatch(/quién/i);
    expect(parseVisitaInput({ tecnico: "Alan" }).error).toMatch(/quién/i);
    expect(parseVisitaInput({ tecnico: "" }).error).toMatch(/quién/i);
    expect(parseVisitaInput({ tecnico: "Jonathan" }).data).toEqual({ tecnico: "Jonathan" });
  });

  it("acepta una visita completa y limpia los textos", () => {
    const result = parseVisitaInput(
      { cliente: " Ana Pérez ", direccion: " Calle Mayor 5 ", telefono: "600 123 456", fecha: "2026-12-10", hora: "10:30", horaFin: "12:00", tecnico: "Dani", notas: "" },
      { create: true }
    );
    expect(result.data).toEqual({
      cliente: "Ana Pérez",
      direccion: "Calle Mayor 5",
      telefono: "600 123 456",
      fecha: "2026-12-10",
      hora: "10:30",
      hora_fin: "12:00",
      tecnico: "Dani",
      notas: null
    });
  });

  it("al editar solo cambia lo que llega", () => {
    expect(parseVisitaInput({ estado: "cancelada" }).data).toEqual({ estado: "cancelada" });
    expect(parseVisitaInput({ telefono: "" }).data).toEqual({ telefono: null });
  });

  it("rechaza fechas, horas y estados no válidos", () => {
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-02-31", hora: "10:00", tecnico: "Dani" }, { create: true }).error).toMatch(/fecha/i);
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", hora: "25:00", tecnico: "Dani" }, { create: true }).error).toMatch(/hora/i);
    expect(parseVisitaInput({ estado: "otra" }).error).toMatch(/estado/i);
    expect(parseVisitaInput({ telefono: "abc" }).error).toMatch(/teléfono/i);
  });

  it("la hora de fin debe ser posterior", () => {
    expect(parseVisitaInput({ cliente: "Ana", fecha: "2026-12-10", hora: "12:00", horaFin: "11:00", tecnico: "Dani" }, { create: true }).error).toMatch(/fin/i);
  });
});

describe("visitasSolapan", () => {
  it("sin hora de fin supone dos horas", () => {
    expect(visitasSolapan({ hora: "10:00" }, { hora: "11:00" })).toBe(true);
    expect(visitasSolapan({ hora: "10:00" }, { hora: "12:00" })).toBe(false);
  });

  it("usa la hora de fin cuando existe", () => {
    expect(visitasSolapan({ hora: "10:00", hora_fin: "11:00" }, { hora: "11:00" })).toBe(false);
    expect(visitasSolapan({ hora: "10:00", hora_fin: "11:30" }, { hora: "11:00" })).toBe(true);
  });

  it("detecta la visita que empieza antes y acaba durante la otra", () => {
    expect(visitasSolapan({ hora: "09:00" }, { hora: "08:00", hora_fin: "09:30" })).toBe(true);
  });
});
