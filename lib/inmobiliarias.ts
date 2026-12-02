export type Inmobiliaria = {
  id: string;
  nombre: string;
  web: string | null;
  email: string | null;
  email_tipo: "general" | "personal" | null;
  telefono: string | null;
  direccion: string | null;
  codigo_postal: string | null;
  distrito: string | null;
  lat: number;
  lon: number;
  franquicia: boolean;
  fuente: string | null;
  visitada: boolean;
  fecha_visita: string | null;
  notas: string | null;
  folleto_email: boolean;
  fecha_folleto_email: string | null;
};

export const MAX_NOTAS_LENGTH = 1000;

export type InmobiliariaUpdate = {
  visitada: boolean;
  fecha_visita: string | null;
  notas: string | null;
  /** Solo se incluye si la petición lo trae: si no, no se cambia. */
  folleto_email?: boolean;
  fecha_folleto_email?: string | null;
};

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Valida el cambio de estado de una agencia. Si no está visitada no se guarda fecha;
 * si está visitada y no llega fecha, se usa `today` (AAAA-MM-DD).
 */
export function parseInmobiliariaUpdate(
  body: unknown,
  today: string
): { data?: InmobiliariaUpdate; error?: string } {
  if (!body || typeof body !== "object") return { error: "Datos no válidos." };
  const input = body as Record<string, unknown>;

  if (typeof input.visitada !== "boolean") return { error: "Indica si la agencia está visitada." };

  let fechaVisita: string | null = null;
  if (input.visitada) {
    const raw = typeof input.fechaVisita === "string" ? input.fechaVisita.trim() : "";
    if (raw && !isValidDate(raw)) return { error: "La fecha de visita no es válida." };
    fechaVisita = raw || today;
  }

  let notas: string | null = null;
  if (input.notas !== undefined && input.notas !== null) {
    if (typeof input.notas !== "string") return { error: "Las notas no son válidas." };
    const trimmed = input.notas.trim();
    if (trimmed.length > MAX_NOTAS_LENGTH) {
      return { error: `Las notas no pueden superar ${MAX_NOTAS_LENGTH} caracteres.` };
    }
    notas = trimmed || null;
  }

  const data: InmobiliariaUpdate = { visitada: input.visitada, fecha_visita: fechaVisita, notas };

  if (input.folletoEmail !== undefined) {
    if (typeof input.folletoEmail !== "boolean") return { error: "Indica si el folleto se envió por email." };
    data.folleto_email = input.folletoEmail;
    if (input.folletoEmail) {
      const raw = typeof input.fechaFolletoEmail === "string" ? input.fechaFolletoEmail.trim() : "";
      if (raw && !isValidDate(raw)) return { error: "La fecha de envío no es válida." };
      data.fecha_folleto_email = raw || today;
    } else {
      data.fecha_folleto_email = null;
    }
  }

  return { data };
}

export type ContactLevel = "completo" | "parcial" | "ninguno";

/** Qué datos de contacto hay de una agencia: sirve para saber qué pedir en la visita. */
export function contactInfo(item: Pick<Inmobiliaria, "email" | "telefono">) {
  const hasEmail = Boolean(item.email?.trim());
  const hasPhone = Boolean(item.telefono?.trim());
  const level: ContactLevel = hasEmail && hasPhone ? "completo" : hasEmail || hasPhone ? "parcial" : "ninguno";
  return { hasEmail, hasPhone, level };
}

/** Distancia en metros entre dos puntos (fórmula de Haversine). */
export function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number) {
  const toRad = Math.PI / 180;
  const dLat = (bLat - aLat) * toRad;
  const dLon = (bLon - aLon) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * toRad) * Math.cos(bLat * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Agencias a menos de `radiusMeters` del punto, de la más cercana a la más lejana. */
export function nearbyInmobiliarias<T extends Pick<Inmobiliaria, "lat" | "lon">>(
  items: T[],
  lat: number,
  lon: number,
  radiusMeters: number
) {
  return items
    .map((item) => ({ item, distance: distanceMeters(lat, lon, item.lat, item.lon) }))
    .filter((entry) => entry.distance <= radiusMeters)
    .sort((a, b) => a.distance - b.distance);
}

export function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}
