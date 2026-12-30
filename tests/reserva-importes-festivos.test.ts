import { describe, expect, it } from "vitest";
import { getAllowedSlots, getBookableSlots, nextBusinessDate } from "@/lib/availability";
import { calculateQuote, priceRanges, premiumServiceIds, VAT_RATE } from "@/lib/pricing";

const cents = (value: number) => Math.round(value * 100);

describe("festivos y fines de semana", () => {
  it("no se puede reservar en festivo aunque caiga entre semana", () => {
    for (const day of ["2027-01-01", "2027-01-06", "2027-03-25", "2027-03-26", "2027-10-12", "2027-11-09"]) {
      expect(getAllowedSlots(day)).toEqual([]);
    }
  });

  it("tampoco en sábado o domingo, y sí en un laborable normal", () => {
    expect(getAllowedSlots("2027-01-02")).toEqual([]);
    expect(getAllowedSlots("2027-01-03")).toEqual([]);
    expect(getBookableSlots("2027-01-07", Date.parse("2027-01-04T08:00:00Z")).length).toBeGreaterThan(0);
  });

  it("la primera fecha propuesta salta los festivos", () => {
    expect(nextBusinessDate(Date.parse("2026-12-31T12:00:00Z"))).toBe("2027-01-04");
  });
});

describe("importes al céntimo", () => {
  it("depósito + saldo = total y base + IVA = total en toda la tarifa, con y sin descuento", () => {
    for (const serviceId of [...premiumServiceIds, "basic" as const]) {
      for (const { max } of priceRanges) {
        for (const discount of [null, { code: "X", type: "percentage" as const, value: 7 }]) {
          const q = calculateQuote({ serviceId, surface: Math.min(max, serviceId === "basic" ? 500 : max), discount });
          expect(cents(q.deposit) + cents(q.pendingBalance)).toBe(cents(q.total));
          expect(cents(q.taxableBase) + cents(q.vat)).toBe(cents(q.total));
          expect(cents(q.vat)).toBe(Math.round(cents(q.taxableBase) * VAT_RATE));
        }
      }
    }
  });

  it("el caso que descuadraba: 335 € + IVA", () => {
    const q = calculateQuote({ serviceId: "plans_2d", surface: 50 });
    expect([q.total, q.deposit, q.pendingBalance]).toEqual([405.35, 202.68, 202.67]);
  });
});
