import { describe, expect, it } from "vitest";
import { avisoTexto, avisosPendientes, madridDate, visitaInstant, type VisitaAviso } from "@/lib/avisos";

const visita = (extra: Partial<VisitaAviso> = {}): VisitaAviso => ({
  id: "v1",
  cliente: "Ana Pérez",
  direccion: "Calle Mayor 5",
  fecha: "2026-12-10",
  hora: "10:30",
  created_at: "2026-12-01T09:00:00Z",
  ...extra
});

describe("visitaInstant", () => {
  it("convierte la hora de Madrid a UTC en invierno y en verano", () => {
    expect(visitaInstant("2026-12-10", "10:00").toISOString()).toBe("2026-12-10T09:00:00.000Z");
    expect(visitaInstant("2026-07-10", "10:00").toISOString()).toBe("2026-07-10T08:00:00.000Z");
  });

  it("respeta el cambio de hora de marzo", () => {
    expect(visitaInstant("2026-03-28", "10:00").toISOString()).toBe("2026-03-28T09:00:00.000Z");
    expect(visitaInstant("2026-03-30", "10:00").toISOString()).toBe("2026-03-30T08:00:00.000Z");
  });
});

describe("avisosPendientes", () => {
  // La visita es el 10/12 a las 10:30 en Madrid = 09:30 UTC.
  it("avisa un día antes dentro de la ventana", () => {
    const due = avisosPendientes([visita()], new Date("2026-12-09T09:35:00Z"), new Set());
    expect(due.map((item) => item.tipo)).toEqual(["1d"]);
  });

  it("no avisa antes de las 24 horas", () => {
    expect(avisosPendientes([visita()], new Date("2026-12-09T09:00:00Z"), new Set())).toEqual([]);
  });

  it("avisa una hora antes", () => {
    const due = avisosPendientes([visita()], new Date("2026-12-10T08:40:00Z"), new Set(["v1:1d"]));
    expect(due.map((item) => item.tipo)).toEqual(["1h"]);
  });

  it("no repite un aviso ya enviado", () => {
    const due = avisosPendientes([visita()], new Date("2026-12-10T08:40:00Z"), new Set(["v1:1d", "v1:1h"]));
    expect(due).toEqual([]);
  });

  it("no manda el aviso de un día cuando falta menos de 2 horas", () => {
    const due = avisosPendientes([visita()], new Date("2026-12-10T08:00:00Z"), new Set());
    expect(due.map((item) => item.tipo)).toEqual([]);
  });

  it("no avisa cuando la visita ya ha empezado", () => {
    expect(avisosPendientes([visita()], new Date("2026-12-10T09:31:00Z"), new Set())).toEqual([]);
  });

  it("no avisa de lo que se apuntó con menos antelación que el aviso", () => {
    const reciente = visita({ created_at: "2026-12-09T20:00:00Z" });
    expect(avisosPendientes([reciente], new Date("2026-12-09T20:30:00Z"), new Set())).toEqual([]);
    expect(avisosPendientes([reciente], new Date("2026-12-10T08:40:00Z"), new Set()).map((item) => item.tipo)).toEqual(["1h"]);
    const muyReciente = visita({ created_at: "2026-12-10T08:50:00Z" });
    expect(avisosPendientes([muyReciente], new Date("2026-12-10T08:55:00Z"), new Set())).toEqual([]);
  });
});

describe("avisoTexto", () => {
  it("dice Mañana el día antes y Hoy si se retrasó hasta el mismo día", () => {
    expect(avisoTexto(visita(), "1d", new Date("2026-12-09T09:35:00Z")).title).toBe("Mañana a las 10:30");
    expect(avisoTexto(visita(), "1d", new Date("2026-12-10T06:00:00Z")).title).toBe("Hoy a las 10:30");
  });

  it("incluye cliente y dirección", () => {
    expect(avisoTexto(visita(), "1h", new Date("2026-12-10T08:40:00Z"))).toEqual({
      title: "Visita en 1 hora (10:30)",
      body: "Ana Pérez · Calle Mayor 5"
    });
  });

  it("sin dirección solo pone el cliente", () => {
    expect(avisoTexto(visita({ direccion: "" }), "1h", new Date()).body).toBe("Ana Pérez");
  });

  it("indica quién lleva la visita cuando hay técnico asignado", () => {
    expect(avisoTexto(visita({ tecnico: "Jonathan" }), "1h", new Date()).body).toBe("Ana Pérez · Calle Mayor 5 · Jonathan");
    expect(avisoTexto(visita({ tecnico: null }), "1h", new Date()).body).toBe("Ana Pérez · Calle Mayor 5");
  });
});

describe("madridDate", () => {
  it("usa el día de Madrid, no el de UTC", () => {
    expect(madridDate(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
  });
});
