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
};

export const MAX_NOTAS_LENGTH = 1000;

export type InmobiliariaUpdate = {
  visitada: boolean;
  fecha_visita: string | null;
  notas: string | null;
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

  return { data: { visitada: input.visitada, fecha_visita: fechaVisita, notas } };
}
