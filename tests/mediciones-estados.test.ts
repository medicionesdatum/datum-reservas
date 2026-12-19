import { describe, expect, it } from "vitest";
import { isMedida } from "@/lib/mediciones";
import { estadoMedicionParaVisita, estadoVisitaParaMedicion } from "@/lib/visita-medicion-campos";

describe("estado de la medición según su visita", () => {
  it("visita realizada: la medición pasa a pendiente de planos", () => {
    expect(estadoMedicionParaVisita("realizada", "pendiente_medicion_planos")).toBe("pendiente_planos");
    expect(estadoMedicionParaVisita("realizada", "cancelado")).toBe("pendiente_planos");
  });

  it("una medición que ya avanzó no retrocede por la visita", () => {
    expect(estadoMedicionParaVisita("realizada", "pendiente_planos")).toBeNull();
    expect(estadoMedicionParaVisita("realizada", "hecho")).toBeNull();
    expect(estadoMedicionParaVisita("programada", "hecho")).toBeNull();
    expect(estadoMedicionParaVisita("cancelada", "pendiente_planos")).toBeNull();
    expect(estadoMedicionParaVisita("cancelada", "hecho")).toBeNull();
  });

  it("visita cancelada: se cancela solo la medición que aún no se había medido", () => {
    expect(estadoMedicionParaVisita("cancelada", "pendiente_medicion_planos")).toBe("cancelado");
  });

  it("visita reabierta: la medición vuelve a pendiente de medir", () => {
    expect(estadoMedicionParaVisita("programada", "pendiente_planos")).toBe("pendiente_medicion_planos");
    expect(estadoMedicionParaVisita("programada", "cancelado")).toBe("pendiente_medicion_planos");
    expect(estadoMedicionParaVisita("programada", "pendiente_medicion_planos")).toBeNull();
  });
});

describe("estado de la visita según su medición", () => {
  it("sigue a la medición en los tres estados", () => {
    expect(estadoVisitaParaMedicion("pendiente_medicion_planos")).toBe("programada");
    expect(estadoVisitaParaMedicion("pendiente_planos")).toBe("realizada");
    expect(estadoVisitaParaMedicion("hecho")).toBe("realizada");
    expect(estadoVisitaParaMedicion("cancelado")).toBe("cancelada");
  });

  it("los dos sentidos son coherentes: ida y vuelta no cambian el estado", () => {
    for (const visita of ["programada", "realizada", "cancelada"] as const) {
      const medicion = visita === "programada" ? "pendiente_medicion_planos" : visita === "realizada" ? "pendiente_planos" : "cancelado";
      expect(estadoVisitaParaMedicion(medicion)).toBe(visita);
    }
  });
});

describe("el mapa distingue medidas y por medir", () => {
  it("medida = pendiente de planos o hecha", () => {
    expect(isMedida("pendiente_medicion_planos")).toBe(false);
    expect(isMedida("pendiente_planos")).toBe(true);
    expect(isMedida("hecho")).toBe(true);
  });
});
