import { describe, expect, it } from "vitest";
import { normalizeAddress } from "@/lib/geocode";

describe("normalizeAddress", () => {
  it("expande el tipo de vía y quita el nº", () => {
    expect(normalizeAddress("CL Tomas Breton nº18")).toBe("Calle Tomas Breton 18");
    expect(normalizeAddress("Av Pedro Diez nº10")).toBe("Avenida Pedro Diez 10");
    expect(normalizeAddress("Po Artilleros nº17")).toBe("Paseo Artilleros 17");
  });

  it("descarta puertas y aclaraciones tras el número", () => {
    expect(normalizeAddress("Pza Comendadoras Nº6, L-20 (acceso CL Palma Nº74)")).toBe("Plaza Comendadoras 6");
  });

  it("no rompe nombres que contienen 'no'", () => {
    expect(normalizeAddress("CL Antonio Machado nº5")).toBe("Calle Antonio Machado 5");
  });

  it("deja igual una dirección ya normal", () => {
    expect(normalizeAddress("Calle Alcalá 100")).toBe("Calle Alcalá 100");
  });
});

import { parseAddress } from "@/lib/geocode";

describe("parseAddress", () => {
  it("lee el municipio entre paréntesis", () => {
    expect(parseAddress("CL Galileo Galilei nº150 (Arroyomolinos)")).toEqual({ street: "Calle Galileo Galilei 150", town: "Arroyomolinos" });
    expect(parseAddress("CL Rosa de Lima nº7 (Getafe) (Gratis pero prior)").town).toBe("Getafe");
    expect(parseAddress("CL de La Chaparra nº2 (Colmenarejo ) Eroski").town).toBe("Colmenarejo");
  });

  it("lee el municipio tras una coma y asume Madrid si no hay", () => {
    expect(parseAddress("CL Mayor 17, Getafe").town).toBe("Getafe");
    expect(parseAddress("CL Tomas Breton nº18").town).toBeNull();
  });

  it("ignora puertas y accesos", () => {
    expect(parseAddress("Pza Comendadoras Nº6, L-20 (acceso CL Palma Nº74)").town).toBeNull();
  });
});
