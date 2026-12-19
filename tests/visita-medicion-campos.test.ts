import { describe, expect, it } from "vitest";
import { cambiosParaMedicion, cambiosParaVisita, responsablesParaTecnico, tecnicoParaResponsables } from "@/lib/visita-medicion-campos";

const punto = { lat: 40.4, lon: -3.7 };
const medicion = { estado: "pendiente_medicion_planos" as const, responsables: ["Dani"], responsable_o: false };

describe("visita → medición", () => {
  it("la fecha de la visita es la fecha de medición", () => {
    expect(cambiosParaMedicion({ fecha: "2026-12-15" }, punto, medicion)).toEqual({ fecha_medicion: "2026-12-15" });
  });

  it("cliente, dirección y notas se copian; la dirección arrastra el punto del mapa", () => {
    const out = cambiosParaMedicion({ cliente: "Bravo", direccion: "C/ Bravo Murillo 1", notas: "Portal B" }, punto, medicion);
    expect(out).toMatchObject({ cliente: "Bravo", direccion: "C/ Bravo Murillo 1", notas: "Portal B", lat: 40.4, lon: -3.7 });
  });

  it("el técnico pasa a responsable, respetando un reparto que ya lo incluye", () => {
    expect(cambiosParaMedicion({ tecnico: "Jonathan" }, punto, medicion)).toMatchObject({ responsables: ["Jonathan"], responsable_o: false });
    expect(responsablesParaTecnico("Dani", ["Dani", "Jonathan"])).toEqual(["Dani", "Jonathan"]);
  });

  it("no toca lo que no cambió y no pisa el estado hecho", () => {
    expect(cambiosParaMedicion({ hora: "10:00" }, punto, medicion)).toEqual({});
    expect(cambiosParaMedicion({ estado: "realizada" }, punto, { ...medicion, estado: "hecho" })).toEqual({});
  });
});

describe("medición → visita", () => {
  const visita = { tecnico: "Dani" };

  it("la fecha de medición es la fecha de la visita", () => {
    expect(cambiosParaVisita({ fecha_medicion: "2026-12-10" }, { ...punto, responsables: ["Dani"] }, visita)).toEqual({ fecha: "2026-12-10" });
  });

  it("vaciar la fecha de medición no deja la visita sin fecha", () => {
    expect(cambiosParaVisita({ fecha_medicion: null }, { ...punto, responsables: [] }, visita)).toEqual({});
  });

  it("responsables: se mantiene el técnico si sigue entre ellos; si no, pasa al primero que lleva visitas", () => {
    expect(tecnicoParaResponsables(["Jonathan", "Dani"], "Dani")).toBe("Dani");
    expect(tecnicoParaResponsables(["Jonathan"], "Dani")).toBe("Jonathan");
    expect(tecnicoParaResponsables(["Externo"], "Dani")).toBeNull();
    expect(cambiosParaVisita({ responsables: ["Jonathan"] }, { ...punto, responsables: ["Jonathan"] }, visita)).toEqual({ tecnico: "Jonathan" });
    expect(cambiosParaVisita({ responsables: [] }, { ...punto, responsables: [] }, visita)).toEqual({});
  });

  it("estado y dirección (con su punto) se copian", () => {
    expect(cambiosParaVisita({ estado: "hecho", direccion: "X" }, { ...punto, responsables: [] }, visita)).toMatchObject({
      estado: "realizada",
      direccion: "X",
      lat: 40.4,
      lon: -3.7
    });
  });
});
