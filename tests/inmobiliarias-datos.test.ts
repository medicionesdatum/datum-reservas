import { describe, expect, it } from "vitest";
import { parseInmobiliariaDatos } from "@/lib/inmobiliarias";

describe("parseInmobiliariaDatos", () => {
  it("exige nombre y dirección al crear", () => {
    expect(parseInmobiliariaDatos({ direccion: "Calle Mayor 5" }, { create: true }).error).toMatch(/nombre/i);
    expect(parseInmobiliariaDatos({ nombre: "Casa", direccion: "" }, { create: true }).error).toMatch(/dirección/i);
    expect(parseInmobiliariaDatos({ nombre: " Casa ", direccion: "Calle Mayor 5" }, { create: true }).data).toEqual({
      nombre: "Casa",
      direccion: "Calle Mayor 5"
    });
  });

  it("al editar solo cambia los campos que llegan y vacío borra el dato", () => {
    expect(parseInmobiliariaDatos({ telefono: "910 000 000" }).data).toEqual({ telefono: "910 000 000" });
    expect(parseInmobiliariaDatos({ web: "" }).data).toEqual({ web: null });
  });

  it("borrar el email borra también su tipo y guarda en minúsculas", () => {
    expect(parseInmobiliariaDatos({ email: "" }).data).toEqual({ email: null, email_tipo: null });
    expect(parseInmobiliariaDatos({ email: "Info@Casa.ES", emailTipo: "general" }).data).toEqual({ email: "info@casa.es", email_tipo: "general" });
  });

  it("rechaza datos mal formados", () => {
    expect(parseInmobiliariaDatos({ email: "no-es-email" }).error).toMatch(/email/i);
    expect(parseInmobiliariaDatos({ telefono: "abc" }).error).toMatch(/teléfono/i);
    expect(parseInmobiliariaDatos({ codigoPostal: "123" }).error).toMatch(/postal/i);
    expect(parseInmobiliariaDatos({ nombre: "" }).error).toMatch(/nombre/i);
    expect(parseInmobiliariaDatos({ franquicia: "si" }).error).toMatch(/franquicia/i);
    expect(parseInmobiliariaDatos({ emailTipo: "otro", email: "a@b.es" }).error).toMatch(/tipo/i);
  });
});
