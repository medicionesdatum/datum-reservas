import { describe, expect, it } from "vitest";
import { enlaceGoogleMaps, MAX_PARADAS, MINUTOS_RUTA, planificarDistrito, planificarRutas, SIN_DISTRITO } from "@/lib/rutas";

type A = { id: string; nombre: string; direccion: string | null; distrito: string | null; lat: number; lon: number; visitada: boolean };

// Una cuadrícula con ~110 m entre agencias.
function rejilla(n: number, distrito: string | null, prefijo = "a"): A[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefijo}${i}`,
    nombre: `Agencia ${prefijo}${i}`,
    direccion: null,
    distrito,
    lat: 40.4 + Math.floor(i / 6) * 0.001,
    lon: -3.7 + (i % 6) * 0.0013,
    visitada: false
  }));
}

describe("rutas de reparto", () => {
  it("ninguna ruta pasa de una hora ni de 10 paradas", () => {
    const rutas = planificarDistrito("Centro", rejilla(60, "Centro"));
    expect(rutas.length).toBeGreaterThan(1);
    for (const ruta of rutas) {
      expect(ruta.minutos).toBeLessThanOrEqual(MINUTOS_RUTA);
      expect(ruta.paradas.length).toBeLessThanOrEqual(MAX_PARADAS);
    }
  });

  it("reparte todas las agencias, cada una una sola vez", () => {
    const agencias = rejilla(37, "Centro");
    const ids = planificarDistrito("Centro", agencias).flatMap((r) => r.paradas.map((p) => p.id));
    expect(ids.sort()).toEqual(agencias.map((a) => a.id).sort());
  });

  it("agrupa por distrito, ignora las visitadas y numera dentro de cada distrito", () => {
    const items = [...rejilla(12, "Centro", "c"), ...rejilla(5, "Barajas", "b"), ...rejilla(3, null, "x")];
    items[0].visitada = true;
    const rutas = planificarRutas(items);
    expect(rutas.map((r) => r.distrito)).toEqual(expect.arrayContaining(["Barajas", "Centro", SIN_DISTRITO]));
    expect(rutas.flatMap((r) => r.paradas).some((p) => p.id === "c0")).toBe(false);
    expect(rutas.find((r) => r.distrito === "Barajas")?.numero).toBe(1);
    expect(planificarRutas(items, "Barajas").every((r) => r.distrito === "Barajas")).toBe(true);
  });

  it("una agencia suelta lejos de las demás sigue formando ruta", () => {
    const rutas = planificarDistrito("Centro", [...rejilla(3, "Centro"), { id: "z", nombre: "Z", direccion: null, distrito: "Centro", lat: 40.6, lon: -3.5, visitada: false }]);
    expect(rutas.flatMap((r) => r.paradas)).toHaveLength(4);
  });

  it("el enlace de Google Maps va a pie, con origen, destino y paradas", () => {
    const url = enlaceGoogleMaps([{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }, { lat: 5, lon: 6 }]);
    expect(url).toContain("travelmode=walking");
    expect(url).toContain("origin=1%2C2");
    expect(url).toContain("destination=5%2C6");
    expect(url).toContain("waypoints=3%2C4");
    expect(enlaceGoogleMaps([])).toBe("");
  });
});
