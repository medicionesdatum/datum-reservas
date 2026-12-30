import type { Discount, ServiceId } from "@/lib/types";

export const VAT_RATE = 0.21;
export const DEPOSIT_RATE = 0.5;

/** Superficie máxima (m²) con precio cerrado y reserva online. Por encima: presupuesto a medida. */
export const MAX_BOOKABLE_SURFACE = 1000;
export const MAX_BOOKABLE_SURFACE_LABEL = "1.000";

/** Planos Básicos (precio cerrado por inmueble, solo Madrid ciudad): hasta 500 m². */
export const BASIC_MAX_SURFACE = 500;
export const BASIC_MAX_SURFACE_LABEL = "500";
/** Planos Básicos: precio de cada planta adicional (sin IVA). */
export const BASIC_ADDITIONAL_PLAN_PRICE = 25;

export const basicPriceRanges = [
  { min: 0, max: 200, label: "Hasta 200 m²", price: 150 },
  { min: 201, max: 500, label: "201-500 m²", price: 200 }
] as const;

/** Nube de puntos, Solo fachadas y Planos Básicos no tienen tipo de representación (se guarda el valor por defecto). */
export function hasRepresentation(serviceId: string) {
  return serviceId !== "point_cloud" && serviceId !== "facades" && serviceId !== "basic";
}

export function maxBookableSurface(serviceId: ServiceId) {
  return serviceId === "basic" ? BASIC_MAX_SURFACE : MAX_BOOKABLE_SURFACE;
}

export function maxBookableSurfaceLabel(serviceId: ServiceId) {
  return serviceId === "basic" ? BASIC_MAX_SURFACE_LABEL : MAX_BOOKABLE_SURFACE_LABEL;
}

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
  plans_floor: {
    name: "Planos 2D solo planta",
    shortName: "Planos 2D solo planta",
    description:
      "Planta acotada con superficies por estancia. No incluye secciones ni alzados.",
    includes: ["DXF/DWG editable + PDF", "Incluye 1 planta", "No incluye sección ni alzado", "Nube E57 o RCP"],
    delivery: "2-3 días hábiles",
    from: firstRange.plans_floor
  },
  plans_2d: {
    name: "Planos 2D completos",
    shortName: "Planos 2D + AutoCAD",
    description:
      "Plantas acotadas con superficies por estancia, secciones y alzados.",
    includes: [
      "DXF/DWG editable + PDF",
      "Incluye 1 planta",
      "Incluye 1 sección y 1 alzado de fachada",
      "Nube E57 o RCP"
    ],
    delivery: "2-3 días hábiles",
    from: firstRange.plans_2d
  },
  revit_3d: {
    name: "Modelo 3D Revit",
    shortName: "Modelo 3D Revit",
    description:
      "Modelo 3D en Revit con elementos medidos, áreas y volúmenes.",
    includes: ["RVT/IFC", "DXF/DWG + PDF", "Incluye 1 planta", "Nube E57 o RCP"],
    delivery: "3-5 días hábiles",
    from: firstRange.revit_3d
  },
  facades: {
    name: "Solo fachadas",
    shortName: "Solo fachadas",
    description:
      "Alzado acotado de fachada. Se cobra por superficie equivalente: se suman los módulos de fachada distintos.",
    includes: ["DXF/DWG editable + PDF", "Precio por superficie equivalente de fachada", "Nube E57 o RCP"],
    delivery: "2-3 días hábiles",
    from: firstRange.facades
  },
  point_cloud: {
    name: "Nube de Puntos 3D",
    shortName: "Nube E57/RCP",
    description:
      "Nube de puntos sin procesar en formato E57 universal y RCP Recap, compatible con Revit y AutoCAD. Ideal si tu estudio modela internamente.",
    includes: ["E57 universal", "RCP Recap", "No incluye planos 2D o 3D"],
    delivery: "1-2 días hábiles",
    from: firstRange.point_cloud
  },
  // Planos Básicos tiene su propio panel en la home y su propia tarifa: no sale en "Elige tu servicio".
  basic: {
    name: "Planos Básicos",
    shortName: "Planos Básicos",
    description: "Plano de planta acotado, sin detalle, con superficies y cotas generales.",
    includes: [
      "Plano de planta en PDF y AutoCAD (DWG)",
      "Superficie útil por estancia, total útil y total construida",
      "Cotas generales y altura por estancia"
    ],
    delivery: "al día siguiente de la visita",
    from: basicPriceRanges[0].price
  }
};

/** Servicios que se eligen en el asistente premium (Planos Básicos tiene su propio panel). */
export const premiumServiceIds = Object.keys(services).filter((id) => id !== "basic") as ServiceId[];

export const demoCoupons: Discount[] = [];

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    useGrouping: "always"
  }).format(value);
}

/** Importe en céntimos enteros (con el margen que evita que 202,675 se quede en 202,67 por la coma flotante). */
function toCents(value: number) {
  return Math.round((value + Number.EPSILON) * 100);
}

export function getPriceRange(surface: number) {
  if (!Number.isFinite(surface) || surface <= 0) return null;
  if (surface > MAX_BOOKABLE_SURFACE) return null;
  return priceRanges.find((range) => surface <= range.max) ?? null;
}

export type ServiceRange = { max: number; label: string; price: number; additional: number };

/** Tramo y precio base de un servicio para una superficie (null si no es reservable online). */
export function getServiceRange(serviceId: ServiceId, surface: number): ServiceRange | null {
  if (!Number.isFinite(surface) || surface <= 0) return null;
  if (surface > maxBookableSurface(serviceId)) return null;
  if (serviceId === "basic") {
    const range = basicPriceRanges.find((item) => surface <= item.max);
    return range
      ? { max: range.max, label: range.label, price: range.price, additional: BASIC_ADDITIONAL_PLAN_PRICE }
      : null;
  }
  const range = priceRanges.find((item) => surface <= item.max);
  return range
    ? { max: range.max, label: range.label, price: range.prices[serviceId], additional: range.additional }
    : null;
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
  const range = getServiceRange(params.serviceId, params.surface);
  const maxSurface = maxBookableSurface(params.serviceId);

  if (!range) {
    return {
      isCustomQuote: params.surface > maxSurface,
      rangeLabel: params.surface > maxSurface ? `Más de ${maxBookableSurfaceLabel(params.serviceId)} m²` : "",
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
  const basePrice = range.price;
  const additionalTotal = additionalCount * range.additional;
  const subtotal = basePrice + additionalTotal;
  const discount = params.discount ?? resolveDiscount(params.couponCode);
  const discountAmount = discount
    ? discount.type === "percentage"
      ? subtotal * (discount.value / 100)
      : Math.min(subtotal, discount.value)
    : 0;
  // Todo en céntimos enteros: base + IVA = total y depósito + saldo = total, sin céntimos sueltos.
  const baseCents = toCents(Math.max(0, subtotal - discountAmount));
  const vatCents = Math.round(baseCents * VAT_RATE);
  const totalCents = baseCents + vatCents;
  const depositCents = Math.round(totalCents * DEPOSIT_RATE);
  const taxableBase = baseCents / 100;
  const vat = vatCents / 100;
  const total = totalCents / 100;
  const deposit = depositCents / 100;

  return {
    isCustomQuote: false,
    rangeLabel: range.label,
    basePrice,
    additionalUnitPrice: range.additional,
    additionalTotal,
    discountAmount: toCents(discountAmount) / 100,
    taxableBase,
    vat,
    total,
    deposit,
    pendingBalance: (totalCents - depositCents) / 100
  };
}
