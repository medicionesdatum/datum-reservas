import { normalizePhoneNumber } from "@/lib/phone";
import { maxBookableSurface, services } from "@/lib/pricing";
import type { ServiceId } from "@/lib/types";

/** Dónde está el inmueble. Solo Madrid ciudad admite reserva online. */
export const zones = [
  { id: "madrid_ciudad", label: "Madrid ciudad" },
  { id: "comunidad_madrid", label: "Comunidad de Madrid" },
  { id: "otra_provincia", label: "Otra provincia" }
] as const;

export type ZoneId = (typeof zones)[number]["id"];

/** Fuera de Madrid ciudad o por encima del tamaño de reserva online: se pide presupuesto. */
export function needsQuote(serviceId: ServiceId, zone: ZoneId | "", surface: number) {
  return (zone !== "" && zone !== "madrid_ciudad") || surface > maxBookableSurface(serviceId);
}

/** El calendario entrega AAAA-MM-DD; se muestra como DD/MM/AAAA. */
export function formatDesiredDate(value: string) {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

export type QuoteRequest = {
  serviceId: ServiceId;
  zone: ZoneId;
  surface: number;
  floors: number;
  sections: number;
  facades: number;
  representation: string;
  desiredDate: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  city: string;
  postalCode: string;
  notes: string;
};

function text(value: unknown, maximum: number) {
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

function whole(value: unknown, minimum: number, maximum: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
}

export function parseQuoteRequest(value: unknown): { data: QuoteRequest; error: null } | { data: null; error: string } {
  const fail = (error: string) => ({ data: null, error });
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("Los datos de la solicitud no son válidos.");
  const input = value as Record<string, unknown>;

  const serviceId = text(input.serviceId, 20) as ServiceId;
  if (!Object.hasOwn(services, serviceId)) return fail("Selecciona qué necesitas.");
  const zone = zones.find((item) => item.id === input.zone)?.id;
  if (!zone) return fail("Selecciona dónde está el inmueble.");
  const surface = Number(input.surface);
  if (!Number.isFinite(surface) || surface <= 0 || surface > 1_000_000) return fail("Introduce una superficie válida.");
  const floors = whole(input.floors, 1, 200);
  if (floors === null) return fail("Introduce un número de plantas válido.");

  const name = text(input.name, 120);
  if (name.length < 2) return fail("Falta tu nombre.");
  const email = text(input.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Introduce un correo electrónico válido.");
  const phone = text(input.phone, 30);
  if (!normalizePhoneNumber(phone)) return fail("Introduce un teléfono válido.");
  if (input.acceptsPrivacy !== true) return fail("Debes aceptar la política de privacidad.");

  return {
    data: {
      serviceId,
      zone,
      surface,
      floors,
      sections: whole(input.sections, 1, 50) ?? 1,
      facades: whole(input.facades, 1, 50) ?? 1,
      representation: text(input.representation, 40),
      desiredDate: text(input.desiredDate, 120),
      name,
      email,
      phone,
      company: text(input.company, 160),
      address: text(input.address, 300),
      city: text(input.city, 120),
      postalCode: text(input.postalCode, 10),
      notes: text(input.notes, 2000)
    },
    error: null
  };
}

function escapeHtml(value: unknown) {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function quoteRequestEmail(request: QuoteRequest) {
  const lines: [string, string][] = [
    ["Servicio", services[request.serviceId].name],
    ["Zona", zones.find((item) => item.id === request.zone)?.label ?? request.zone],
    ["Superficie", `${request.surface} m²`],
    ["Plantas", String(request.floors)],
    ...(request.serviceId === "plans_2d"
      ? ([
          ["Secciones", String(request.sections)],
          ["Fachadas", String(request.facades)]
        ] as [string, string][])
      : []),
    ["Representación", request.representation.replaceAll("_", " ")],
    ["Para cuándo", formatDesiredDate(request.desiredDate)],
    ["Nombre", request.name],
    ["Email", request.email],
    ["Teléfono", request.phone],
    ["Empresa o estudio", request.company],
    ["Dirección", [request.address, request.postalCode, request.city].filter(Boolean).join(", ")],
    ["Comentarios", request.notes]
  ];
  return {
    subject: `Solicitud de presupuesto: ${services[request.serviceId].name} · ${request.surface} m² · ${request.name}`,
    html: `<h2>Solicitud de presupuesto desde la web</h2><p>${lines
      .filter(([, value]) => value)
      .map(([label, value]) => `<strong>${label}:</strong> ${escapeHtml(value)}`)
      .join("<br>")}</p>`
  };
}
