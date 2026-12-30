import { describe, expect, it } from "vitest";
import { needsQuote, parseQuoteRequest, quoteRequestEmail } from "@/lib/quote-request";

const valid = {
  serviceId: "plans_2d",
  zone: "comunidad_madrid",
  surface: 180,
  floors: 2,
  sections: 1,
  facades: 1,
  name: "Ana <b>",
  email: "ana@example.com",
  phone: "600 000 000",
  acceptsPrivacy: true
};

describe("cuándo se pide presupuesto", () => {
  it("fuera de Madrid ciudad o por encima del tamaño online", () => {
    expect(needsQuote("plans_2d", "madrid_ciudad", 1000)).toBe(false);
    expect(needsQuote("plans_2d", "madrid_ciudad", 1001)).toBe(true);
    expect(needsQuote("basic", "madrid_ciudad", 501)).toBe(true);
    expect(needsQuote("plans_2d", "comunidad_madrid", 50)).toBe(true);
    expect(needsQuote("plans_2d", "otra_provincia", 50)).toBe(true);
    expect(needsQuote("plans_2d", "", 50)).toBe(false);
  });
});

describe("solicitud de presupuesto", () => {
  it("acepta una solicitud sin dirección, empresa ni fecha", () => {
    expect(parseQuoteRequest(valid).error).toBeNull();
  });

  it("exige contacto, zona, superficie y privacidad", () => {
    for (const patch of [{ name: "" }, { email: "x" }, { phone: "1" }, { zone: "" }, { surface: 0 }, { acceptsPrivacy: false }]) {
      expect(parseQuoteRequest({ ...valid, ...patch }).data).toBeNull();
    }
  });

  it("la fecha del calendario llega al correo como DD/MM/AAAA", () => {
    const { data } = parseQuoteRequest({ ...valid, desiredDate: "2027-01-04" });
    expect(quoteRequestEmail(data!).html).toContain("04/01/2027");
  });

  it("el correo escapa lo que escribe el cliente", () => {
    const { data } = parseQuoteRequest(valid);
    const email = quoteRequestEmail(data!);
    expect(email.html).not.toContain("<b>");
    expect(email.subject).toContain("180 m²");
  });
});
