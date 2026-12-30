import { describe, expect, it } from "vitest";
import {
  BASIC_MAX_SURFACE,
  calculateQuote,
  getPriceRange,
  getServiceRange,
  MAX_BOOKABLE_SURFACE,
  premiumServiceIds,
  priceRanges,
  services
} from "@/lib/pricing";
import { parseReservationInput } from "@/lib/reservation-validation";
import type { ServiceId } from "@/lib/types";

const cents = (value: number) => Math.round(value * 100) / 100;

describe("tarifa de cliente", () => {
  it("los tramos son contiguos y cubren hasta el máximo reservable", () => {
    expect(priceRanges[0].min).toBe(0);
    for (let i = 1; i < priceRanges.length; i += 1) {
      expect(priceRanges[i].min).toBe(priceRanges[i - 1].max + 1);
    }
    expect(priceRanges.at(-1)?.max).toBe(MAX_BOOKABLE_SURFACE);
  });

  it("el precio 'desde' de cada servicio es el del primer tramo", () => {
    for (const id of premiumServiceIds) {
      expect(services[id].from).toBe(priceRanges[0].prices[id as Exclude<ServiceId, "basic">]);
    }
    expect(services.basic.from).toBe(150);
    expect(services.point_cloud.from).toBe(195);
    expect(services.plans_floor.from).toBe(275);
    expect(services.facades.from).toBe(220);
    expect(services.plans_2d.from).toBe(335);
    expect(services.revit_3d.from).toBe(670);
  });

  it("Solo fachadas tiene columna propia con la tarifa publicada", () => {
    expect(priceRanges.map((r) => r.prices.facades)).toEqual([220, 335, 450, 565, 680, 795]);
  });

  it("la tarifa coincide con el dossier de 2026-12-01", () => {
    expect(priceRanges.map((r) => r.max)).toEqual([100, 200, 400, 600, 800, 1000]);
    expect(priceRanges.map((r) => r.label)).toEqual([
      "Hasta 100 m²",
      "101-200 m²",
      "201-400 m²",
      "401-600 m²",
      "601-800 m²",
      "801-1.000 m²"
    ]);
    expect(priceRanges.map((r) => r.prices.point_cloud)).toEqual([195, 275, 310, 390, 475, 555]);
    expect(priceRanges.map((r) => r.prices.plans_floor)).toEqual([275, 390, 445, 560, 675, 790]);
    expect(priceRanges.map((r) => r.prices.plans_2d)).toEqual([335, 450, 565, 680, 795, 910]);
    expect(priceRanges.map((r) => r.prices.revit_3d)).toEqual([670, 900, 1130, 1360, 1590, 1820]);
    expect(priceRanges.map((r) => r.additional)).toEqual([30, 30, 60, 60, 60, 60]);
  });

  it("calcula los casos de referencia", () => {
    const base = (serviceId: ServiceId, surface: number) => calculateQuote({ serviceId, surface }).basePrice;
    expect(base("point_cloud", 150)).toBe(275);
    expect(base("plans_floor", 50)).toBe(275);
    expect(base("plans_2d", 600)).toBe(680);
    expect(base("revit_3d", 1000)).toBe(1820);
    // Solo fachadas: superficie equivalente 150 m², columna propia de fachadas.
    expect(getPriceRange(150)?.prices.facades).toBe(335);
  });

  it("calcula IVA y depósito del 50 % en cada tramo", () => {
    for (const range of priceRanges) {
      for (const id of premiumServiceIds) {
        const quote = calculateQuote({ serviceId: id, surface: range.max });
        const base = range.prices[id as Exclude<ServiceId, "basic">];
        expect(quote.isCustomQuote).toBe(false);
        expect(quote.basePrice).toBe(base);
        expect(cents(quote.vat)).toBe(cents(base * 0.21));
        expect(cents(quote.total)).toBe(cents(base * 1.21));
        // Redondeados al céntimo: como mucho medio céntimo del 50 % exacto, y suman el total.
        expect(Math.abs(quote.deposit - base * 1.21 * 0.5)).toBeLessThan(0.0051);
        expect(cents(quote.deposit) + cents(quote.pendingBalance)).toBe(cents(quote.total));
      }
    }
  });

  it("aplica los adicionales según servicio", () => {
    // 101-200 m²: adicional 30 €; desde 201 m²: 60 €
    expect(calculateQuote({ serviceId: "revit_3d", surface: 120, additionalPlans: 2, additionalSections: 5 }).additionalTotal).toBe(60);
    expect(calculateQuote({ serviceId: "plans_floor", surface: 120, additionalPlans: 1 }).additionalTotal).toBe(30);
    expect(
      calculateQuote({ serviceId: "plans_2d", surface: 120, additionalPlans: 1, additionalSections: 1, additionalElevations: 1 }).additionalTotal
    ).toBe(90);
    expect(calculateQuote({ serviceId: "plans_2d", surface: 250, additionalPlans: 1 }).additionalTotal).toBe(60);
    expect(calculateQuote({ serviceId: "point_cloud", surface: 120, additionalPlans: 3 }).additionalTotal).toBe(0);
  });

  it("Solo fachadas se cobra por superficie equivalente y no admite extras", () => {
    const quote = calculateQuote({
      serviceId: "facades",
      surface: 150,
      additionalPlans: 3,
      additionalSections: 2,
      additionalElevations: 2
    });
    expect(quote.basePrice).toBe(335);
    expect(quote.additionalTotal).toBe(0);
    expect(cents(quote.total)).toBe(cents(335 * 1.21));
    expect(cents(quote.deposit)).toBe(cents(335 * 1.21 * 0.5));
  });

  it("por encima de 1.000 m² es presupuesto a medida", () => {
    const quote = calculateQuote({ serviceId: "plans_2d", surface: 1001 });
    expect(quote.isCustomQuote).toBe(true);
    expect(quote.total).toBe(0);
    expect(getPriceRange(1000)?.label).toBe("801-1.000 m²");
    expect(getPriceRange(1001)).toBeNull();
  });

  it("Planos Básicos: 150 € hasta 200 m², 200 € hasta 500 m² y presupuesto por encima", () => {
    const base = (surface: number) => calculateQuote({ serviceId: "basic", surface });
    expect(base(1).basePrice).toBe(150);
    expect(base(200).basePrice).toBe(150);
    expect(base(200.5).basePrice).toBe(200);
    expect(base(500).basePrice).toBe(200);
    expect(base(500).rangeLabel).toBe("201-500 m²");
    expect(base(501).isCustomQuote).toBe(true);
    expect(base(501).rangeLabel).toBe("Más de 500 m²");
    expect(getServiceRange("basic", 600)).toBeNull();
    expect(BASIC_MAX_SURFACE).toBe(500);
  });

  it("Planos Básicos: 25 € por planta adicional; secciones y alzados no cuentan", () => {
    const quote = calculateQuote({
      serviceId: "basic",
      surface: 90,
      additionalPlans: 3,
      additionalSections: 2,
      additionalElevations: 2
    });
    expect(quote.additionalTotal).toBe(75);
    expect(quote.basePrice).toBe(150);
    expect(cents(quote.total)).toBe(272.25);
    expect(Math.abs(quote.deposit - 272.25 / 2)).toBeLessThan(0.005);
    expect(calculateQuote({ serviceId: "basic", surface: 300, additionalPlans: 1 }).additionalTotal).toBe(25);
  });

  it("no deja huecos con superficies decimales", () => {
    expect(getPriceRange(100.5)?.label).toBe("101-200 m²");
  });
});

describe("validación de reservas con la nueva tarifa", () => {
  const now = Date.parse("2026-09-05T07:00:00Z");
  const input = {
    serviceId: "plans_floor",
    surface: 1000,
    additionalPlans: 0,
    additionalSections: 0,
    additionalElevations: 0,
    representation: "geometria_real",
    visitDate: "2026-09-07",
    visitTime: "09:00",
    customerName: "Cliente de prueba",
    email: "cliente@example.com",
    phone: "+34 600 000 000",
    fullAddress: "Calle Mayor 1",
    street: "Madrid",
    postalCode: "28001",
    propertyFloors: 1,
    requiresInvoice: true,
    billingName: "Estudio Datum SL",
    billingTaxId: "B12345678",
    billingAddress: "Calle Alcalá 10",
    billingPostalCode: "28014",
    billingCity: "Madrid",
    acceptsTerms: true,
    acceptsBalanceTerms: true,
    acceptsMarketing: false
  };

  it("Solo fachadas se acepta y descarta las plantas adicionales", () => {
    const result = parseReservationInput({ ...input, serviceId: "facades", surface: 400, additionalPlans: 4 }, now);
    expect(result.error).toBeNull();
    expect(result.data?.serviceId).toBe("facades");
    expect(result.data?.additionalPlans).toBe(0);
  });

  it("Planos Básicos se acepta hasta 500 m² y rechaza más", () => {
    const basic = { ...input, serviceId: "basic", additionalPlans: 3 };
    const ok = parseReservationInput({ ...basic, surface: 500 }, now);
    expect(ok.error).toBeNull();
    expect(ok.data?.additionalPlans).toBe(3);
    expect(parseReservationInput({ ...basic, surface: 501 }, now).error).toMatch(/500 m²/);
  });

  it("acepta el servicio nuevo hasta 1.000 m² y rechaza más", () => {
    expect(parseReservationInput(input, now).error).toBeNull();
    expect(parseReservationInput({ ...input, surface: 1001 }, now).error).toMatch(/1\.000 m²/);
  });
});
