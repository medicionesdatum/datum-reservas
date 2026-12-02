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

  it("folleto por email: opcional, con fecha de hoy por defecto y sin fecha si se desmarca", () => {
    expect(parseInmobiliariaUpdate({ visitada: false }, today).data).not.toHaveProperty("folleto_email");
    expect(parseInmobiliariaUpdate({ visitada: false, folletoEmail: true }, today).data).toMatchObject({
      folleto_email: true,
      fecha_folleto_email: today
    });
    expect(
      parseInmobiliariaUpdate({ visitada: false, folletoEmail: true, fechaFolletoEmail: "2026-12-01" }, today).data?.fecha_folleto_email
    ).toBe("2026-12-01");
    expect(
      parseInmobiliariaUpdate({ visitada: false, folletoEmail: false, fechaFolletoEmail: "2026-12-01" }, today).data
    ).toMatchObject({ folleto_email: false, fecha_folleto_email: null });
    expect(parseInmobiliariaUpdate({ visitada: false, folletoEmail: "si" }, today).error).toBeTruthy();
    expect(parseInmobiliariaUpdate({ visitada: false, folletoEmail: true, fechaFolletoEmail: "31/12/2026" }, today).error).toMatch(/fecha/);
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

import { contactInfo, distanceMeters, formatDistance, nearbyInmobiliarias } from "@/lib/inmobiliarias";

describe("contactInfo", () => {
  it("distingue datos completos, parciales y ninguno", () => {
    expect(contactInfo({ email: "a@b.es", telefono: "+34600000000" }).level).toBe("completo");
    expect(contactInfo({ email: null, telefono: "+34600000000" })).toEqual({ hasEmail: false, hasPhone: true, level: "parcial" });
    expect(contactInfo({ email: "a@b.es", telefono: " " }).level).toBe("parcial");
    expect(contactInfo({ email: null, telefono: null }).level).toBe("ninguno");
  });
});

describe("cercanía", () => {
  const sol = { lat: 40.4169, lon: -3.7035 };
  it("calcula distancias razonables", () => {
    expect(distanceMeters(sol.lat, sol.lon, sol.lat, sol.lon)).toBe(0);
    // Puerta del Sol - Plaza de Cibeles: unos 1,3 km
    const d = distanceMeters(sol.lat, sol.lon, 40.4193, -3.6931);
    expect(d).toBeGreaterThan(800);
    expect(d).toBeLessThan(1200);
  });

  it("filtra por radio y ordena de cerca a lejos", () => {
    const items = [
      { id: "lejos", lat: 40.45, lon: -3.69 },
      { id: "cerca", lat: 40.4175, lon: -3.7035 },
      { id: "medio", lat: 40.4215, lon: -3.7035 }
    ];
    const result = nearbyInmobiliarias(items, sol.lat, sol.lon, 1000);
    expect(result.map((entry) => entry.item.id)).toEqual(["cerca", "medio"]);
  });

  it("formatea la distancia", () => {
    expect(formatDistance(347)).toBe("350 m");
    expect(formatDistance(1260)).toBe("1,3 km");
  });
});
