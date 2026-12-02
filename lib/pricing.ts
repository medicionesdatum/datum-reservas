import type { Discount, ServiceId } from "@/lib/types";

export const VAT_RATE = 0.21;
export const DEPOSIT_RATE = 0.5;

/** Superficie máxima (m²) con precio cerrado y reserva online. Por encima: presupuesto a medida. */
export const MAX_BOOKABLE_SURFACE = 1000;
export const MAX_BOOKABLE_SURFACE_LABEL = "1.000";

/**
 * Tarifa de cliente de diciembre de 2026, dossier 2026-12-01 (Madrid ciudad, sin IVA). Única fuente de precios de la web:
 * asistente de reserva, importes de Square, /servicios y datos estructurados.
 * `facades` (Solo fachadas, por superficie equivalente) es una columna propia: no es un servicio
 * reservable y se puede cambiar sin afectar a `plans_floor`.
 */
export const priceRanges = [
  {
    min: 0,
    max: 100,
    label: "Hasta 100 m²",
    prices: { point_cloud: 195, plans_floor: 275, facades: 220, plans_2d: 335, revit_3d: 670 },
    additional: 30
  },
  {
    min: 101,
    max: 200,
    label: "101-200 m²",
    prices: { point_cloud: 275, plans_floor: 390, facades: 335, plans_2d: 450, revit_3d: 900 },
    additional: 30
  },
  {
    min: 201,
    max: 400,
    label: "201-400 m²",
    prices: { point_cloud: 310, plans_floor: 445, facades: 450, plans_2d: 565, revit_3d: 1130 },
    additional: 60
  },
  {
    min: 401,
    max: 600,
    label: "401-600 m²",
    prices: { point_cloud: 390, plans_floor: 560, facades: 565, plans_2d: 680, revit_3d: 1360 },
    additional: 60
  },
  {
    min: 601,
    max: 800,
    label: "601-800 m²",
    prices: { point_cloud: 475, plans_floor: 675, facades: 680, plans_2d: 795, revit_3d: 1590 },
    additional: 60
  },
  {
    min: 801,
    max: 1000,
    label: "801-1.000 m²",
    prices: { point_cloud: 555, plans_floor: 790, facades: 795, plans_2d: 910, revit_3d: 1820 },
    additional: 60
  }
] as const;

const firstRange = priceRanges[0].prices;

export const services: Record<
  ServiceId,
  {
    name: string;
    shortName: string;
    description: string;
    includes: string[];
    delivery: string;
    from: number;
  }
> = {
  point_cloud: {
    name: "Nube de Puntos 3D",
    shortName: "Nube E57/RCP",
    description:
      "Nube de puntos sin procesar en formato E57 universal y RCP Recap, compatible con Revit y AutoCAD. Ideal si tu estudio modela internamente.",
    includes: ["E57 universal", "RCP Recap", "No incluye planos 2D o 3D"],
    delivery: "1-2 días hábiles",
    from: firstRange.point_cloud
  },
  plans_floor: {
    name: "Planos 2D solo planta",
    shortName: "Planos 2D solo planta",
    description:
      "Servicio nube de puntos E57 y RCP y planta acotada con superficies por estancia. No incluye secciones ni alzados.",
    includes: ["DXF/DWG editable + PDF", "Incluye 1 planta", "No incluye sección ni alzado"],
    delivery: "2-3 días hábiles",
    from: firstRange.plans_floor
  },
  plans_2d: {
    name: "Planos 2D Estado Actual",
    shortName: "Planos 2D + AutoCAD",
    description:
      "Servicio nube de puntos E57 y RCP, plantas acotadas con superficies por estancia, secciones y alzados.",
    includes: ["DXF/DWG editable + PDF", "Incluye 1 planta", "Incluye 1 sección y 1 alzado de fachada"],
    delivery: "2-3 días hábiles",
    from: firstRange.plans_2d
  },
  facades: {
    name: "Solo fachadas",
    shortName: "Solo fachadas",
    description:
      "Servicio nube de puntos E57 y RCP y alzado acotado de fachada. Se cobra por superficie equivalente: se suman los módulos de fachada distintos.",
    includes: ["DXF/DWG editable + PDF", "Precio por superficie equivalente de fachada", "Nube de puntos E57/RCP"],
    delivery: "2-3 días hábiles",
    from: firstRange.facades
  },
  revit_3d: {
    name: "Modelo 3D Revit",
    shortName: "Modelo 3D Revit",
    description:
      "Servicio premium: nube de puntos E57 y RCP, modelo 3D en Revit con elementos medidos, áreas y volúmenes.",
    includes: ["RVT/IFC", "DXF/DWG + PDF", "Incluye 1 planta"],
    delivery: "3-5 días hábiles",
    from: firstRange.revit_3d
  }
};

export const demoCoupons: Discount[] = [];

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    useGrouping: "always"
  }).format(value);
}

export function getPriceRange(surface: number) {
  if (!Number.isFinite(surface) || surface <= 0) return null;
  if (surface > MAX_BOOKABLE_SURFACE) return null;
  return priceRanges.find((range) => surface <= range.max) ?? null;
}

export function resolveDiscount(code?: string) {
  if (!code) return null;
  return demoCoupons.find((coupon) => coupon.code.toUpperCase() === code.toUpperCase()) ?? null;
}

export function calculateQuote(params: {
  serviceId: ServiceId;
  surface: number;
  additionalPlans?: number;
  additionalSections?: number;
  additionalElevations?: number;
  couponCode?: string;
  discount?: Discount | null;
}) {
  const range = getPriceRange(params.surface);

  if (!range) {
    return {
      isCustomQuote: params.surface > MAX_BOOKABLE_SURFACE,
      rangeLabel: params.surface > MAX_BOOKABLE_SURFACE ? `Más de ${MAX_BOOKABLE_SURFACE_LABEL} m²` : "",
      basePrice: 0,
      additionalUnitPrice: 0,
      additionalTotal: 0,
      discountAmount: 0,
      taxableBase: 0,
      vat: 0,
      total: 0,
      deposit: 0,
      pendingBalance: 0
    };
  }

  const additionalPlans =
    params.serviceId === "point_cloud" || params.serviceId === "facades" ? 0 : params.additionalPlans;
  const additionalSections = params.serviceId === "plans_2d" ? params.additionalSections : 0;
  const additionalElevations = params.serviceId === "plans_2d" ? params.additionalElevations : 0;
  const additionalCount =
    Math.max(0, additionalPlans ?? 0) +
    Math.max(0, additionalSections ?? 0) +
    Math.max(0, additionalElevations ?? 0);
  const basePrice = range.prices[params.serviceId];
  const additionalTotal = additionalCount * range.additional;
  const subtotal = basePrice + additionalTotal;
  const discount = params.discount ?? resolveDiscount(params.couponCode);
  const discountAmount = discount
    ? discount.type === "percentage"
      ? subtotal * (discount.value / 100)
      : Math.min(subtotal, discount.value)
    : 0;
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const vat = taxableBase * VAT_RATE;
  const total = taxableBase + vat;
  const deposit = total * DEPOSIT_RATE;

  return {
    isCustomQuote: false,
    rangeLabel: range.label,
    basePrice,
    additionalUnitPrice: range.additional,
    additionalTotal,
    discountAmount,
    taxableBase,
    vat,
    total,
    deposit,
    pendingBalance: total - deposit
  };
}
