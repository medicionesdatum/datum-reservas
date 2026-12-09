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

export const MAX_BULK = 800;

export type InmobiliariaBulk = {
  ids: string[];
  update: Record<string, unknown>;
  /** Marcar el folleto por email solo tiene sentido en agencias que tienen email. */
  requiresEmail: boolean;
};

/**
 * Valida el cambio de varias agencias a la vez: o bien "visitada", o bien "folleto enviado por email"
 * (con una fecha opcional; si no llega se usa `today`).
 */
export function parseInmobiliariaBulk(body: unknown, today: string): { data?: InmobiliariaBulk; error?: string } {
  if (!body || typeof body !== "object") return { error: "Datos no válidos." };
  const input = body as Record<string, unknown>;

  if (!Array.isArray(input.ids) || input.ids.length === 0) return { error: "Elige al menos una agencia." };
  if (input.ids.length > MAX_BULK) return { error: `Como máximo ${MAX_BULK} agencias a la vez.` };
  const ids: string[] = [];
  for (const id of input.ids) {
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { error: "Una agencia no es válida." };
    if (!ids.includes(id)) ids.push(id);
  }

  const hasVisited = input.visitada !== undefined;
  const hasMail = input.folletoEmail !== undefined;
  if (hasVisited === hasMail) return { error: "Indica qué marcar: visitada o folleto enviado por email." };

  let fecha = today;
  if (input.fecha !== undefined && input.fecha !== null && input.fecha !== "") {
    if (typeof input.fecha !== "string" || !isValidDate(input.fecha.trim())) return { error: "La fecha no es válida." };
    fecha = input.fecha.trim();
  }

  if (hasVisited) {
    if (typeof input.visitada !== "boolean") return { error: "Indica si las agencias están visitadas." };
    return {
      data: {
        ids,
        update: { visitada: input.visitada, fecha_visita: input.visitada ? fecha : null },
        requiresEmail: false
      }
    };
  }
  if (typeof input.folletoEmail !== "boolean") return { error: "Indica si el folleto se envió por email." };
  return {
    data: {
      ids,
      update: { folleto_email: input.folletoEmail, fecha_folleto_email: input.folletoEmail ? fecha : null },
      requiresEmail: input.folletoEmail
    }
  };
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

export type InmobiliariaDatos = {
  nombre?: string;
  direccion?: string;
  telefono?: string | null;
  email?: string | null;
  email_tipo?: "general" | "personal" | null;
  web?: string | null;
  codigo_postal?: string | null;
  distrito?: string | null;
  franquicia?: boolean;
};

const DATOS_LIMITS = { nombre: 200, direccion: 200, telefono: 40, email: 200, web: 300, codigoPostal: 10, distrito: 80 };

/**
 * Valida los datos de contacto de una agencia (alta o edición). Un texto vacío borra el dato.
 * Con `create` hacen falta nombre y dirección; sin él solo se cambian los campos que llegan.
 */
export function parseInmobiliariaDatos(
  body: unknown,
  options: { create?: boolean } = {}
): { data?: InmobiliariaDatos; error?: string } {
  if (!body || typeof body !== "object") return { error: "Datos no válidos." };
  const input = body as Record<string, unknown>;
  const data: InmobiliariaDatos = {};

  const text = (key: string, label: string, max: number): { value?: string; error?: string } => {
    if (!(key in input)) return {};
    const raw = input[key];
    if (raw === null) return { value: "" };
    if (typeof raw !== "string") return { error: `${label} no es válido.` };
    const value = raw.trim();
    if (value.length > max) return { error: `${label} no puede superar ${max} caracteres.` };
    return { value };
  };

  const nombre = text("nombre", "El nombre", DATOS_LIMITS.nombre);
  if (nombre.error) return { error: nombre.error };
  if (options.create && !nombre.value) return { error: "Escribe el nombre de la inmobiliaria." };
  if (nombre.value !== undefined) {
    if (!nombre.value) return { error: "El nombre no puede quedar vacío." };
    data.nombre = nombre.value;
  }

  const direccion = text("direccion", "La dirección", DATOS_LIMITS.direccion);
  if (direccion.error) return { error: direccion.error };
  if (options.create && (direccion.value ?? "").length < 4) {
    return { error: "Escribe la dirección (calle y número, y el municipio si no es Madrid)." };
  }
  if (direccion.value !== undefined) data.direccion = direccion.value;

  const telefono = text("telefono", "El teléfono", DATOS_LIMITS.telefono);
  if (telefono.error) return { error: telefono.error };
  if (telefono.value !== undefined) {
    if (telefono.value && !/^[0-9+()\s.-]{6,}$/.test(telefono.value)) return { error: "El teléfono no es válido." };
    data.telefono = telefono.value || null;
  }

  const email = text("email", "El email", DATOS_LIMITS.email);
  if (email.error) return { error: email.error };
  if (email.value !== undefined) {
    if (email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) return { error: "El email no es válido." };
    data.email = email.value ? email.value.toLowerCase() : null;
    if (!email.value) data.email_tipo = null;
  }

  if ("emailTipo" in input && data.email !== null) {
    const tipo = input.emailTipo;
    if (tipo !== null && tipo !== "" && tipo !== "general" && tipo !== "personal") {
      return { error: "El tipo de email no es válido." };
    }
    data.email_tipo = tipo === "general" || tipo === "personal" ? tipo : null;
  }

  const web = text("web", "La web", DATOS_LIMITS.web);
  if (web.error) return { error: web.error };
  if (web.value !== undefined) data.web = web.value || null;

  const cp = text("codigoPostal", "El código postal", DATOS_LIMITS.codigoPostal);
  if (cp.error) return { error: cp.error };
  if (cp.value !== undefined) {
    if (cp.value && !/^\d{5}$/.test(cp.value)) return { error: "El código postal debe tener 5 cifras." };
    data.codigo_postal = cp.value || null;
  }

  const distrito = text("distrito", "El distrito", DATOS_LIMITS.distrito);
  if (distrito.error) return { error: distrito.error };
  if (distrito.value !== undefined) data.distrito = distrito.value || null;

  if ("franquicia" in input) {
    if (typeof input.franquicia !== "boolean") return { error: "Indica si es franquicia." };
    data.franquicia = input.franquicia;
  }

  return { data };
}
