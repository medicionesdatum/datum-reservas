import { readCoords } from "@/lib/coordenadas";

export const ESTADOS = ["pendiente_medicion_planos", "pendiente_planos", "hecho", "cancelado"] as const;
export type EstadoMedicion = (typeof ESTADOS)[number];

export const ESTADO_LABELS: Record<EstadoMedicion, string> = {
  pendiente_medicion_planos: "Pendiente medición y planos",
  pendiente_planos: "Pendiente planos",
  hecho: "Hecho",
  cancelado: "Cancelado"
};

/** Personas que aparecen como opciones rápidas; la lista se puede ampliar sin tocar la base de datos. */
export const RESPONSABLES = ["Dani", "Jonathan", "Olivia", "Alan", "Luis"] as const;

export const MAX_DIRECCION_LENGTH = 200;
export const MAX_NOTAS_LENGTH = 1000;
export const MAX_CLIENTE_LENGTH = 120;
const MAX_RESPONSABLES = 6;
const MAX_RESPONSABLE_LENGTH = 30;

export type Medicion = {
  id: string;
  numero: number;
  sufijo: string;
  direccion: string;
  fecha_medicion: string | null;
  sin_medicion: boolean;
  fecha_entrega_parcial: string | null;
  fecha_entrega: string | null;
  estado: EstadoMedicion;
  responsables: string[];
  responsable_o: boolean;
  notas: string | null;
  lat: number | null;
  lon: number | null;
  /** Quién encargó el trabajo (p. ej. DIEMAR) y el total sin IVA: sirven para las estadísticas. */
  cliente: string | null;
  importe: number | null;
};

export type MedicionInput = Partial<
  Omit<Medicion, "id" | "numero" | "sufijo" | "lat" | "lon"> & { direccion: string }
>;

/** Número tal y como se usa en carpetas y archivos: 091, o 049-B si hay dos con el mismo número. */
export function formatNumero(medicion: Pick<Medicion, "numero" | "sufijo">) {
  return `${String(medicion.numero).padStart(3, "0")}${medicion.sufijo ? `-${medicion.sufijo}` : ""}`;
}

export function isPending(estado: EstadoMedicion) {
  return estado === "pendiente_medicion_planos" || estado === "pendiente_planos";
}

/** Ya se ha medido (aunque falten los planos): es lo que el mapa llama "medición hecha". */
export function isMedida(estado: EstadoMedicion) {
  return estado === "pendiente_planos" || estado === "hecho";
}

/** Entrega vencida: sigue pendiente y la fecha de entrega ya pasó (today en formato AAAA-MM-DD). */
export function isOverdue(medicion: Pick<Medicion, "estado" | "fecha_entrega">, today: string) {
  return isPending(medicion.estado) && Boolean(medicion.fecha_entrega) && (medicion.fecha_entrega as string) < today;
}

/** "Jonathan o Dani", "Dani y Jonathan", "Dani" o "". */
export function responsablesText(medicion: Pick<Medicion, "responsables" | "responsable_o">) {
  const names = medicion.responsables;
  if (names.length < 2) return names[0] ?? "";
  const joiner = medicion.responsable_o ? " o " : " y ";
  return `${names.slice(0, -1).join(", ")}${joiner}${names[names.length - 1]}`;
}

/** Texto completo del estado como en el Excel: "Pendiente planos (Jonathan o Dani)". */
export function estadoText(medicion: Pick<Medicion, "estado" | "responsables" | "responsable_o">) {
  const who = responsablesText(medicion);
  return who ? `${ESTADO_LABELS[medicion.estado]} (${who})` : ESTADO_LABELS[medicion.estado];
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readDate(input: Record<string, unknown>, key: string, label: string): { value?: string | null; error?: string } {
  if (!(key in input)) return {};
  const raw = input[key];
  if (raw === null || raw === "") return { value: null };
  if (typeof raw !== "string" || !isValidDate(raw.trim())) return { error: `${label} no es una fecha válida.` };
  return { value: raw.trim() };
}

/**
 * Valida el alta o el cambio de una medición. Solo se devuelven los campos que llegan,
 * con los nombres de columna de la base de datos. El número nunca se acepta: lo asigna la base.
 */
export function parseMedicionInput(body: unknown): { data?: Record<string, unknown>; error?: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Datos no válidos." };
  const input = body as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  if ("direccion" in input) {
    if (typeof input.direccion !== "string") return { error: "La dirección no es válida." };
    const direccion = input.direccion.trim();
    if (direccion.length > MAX_DIRECCION_LENGTH) return { error: `La dirección no puede superar ${MAX_DIRECCION_LENGTH} caracteres.` };
    data.direccion = direccion;
  }

  const dates: [string, string, string][] = [
    ["fechaMedicion", "fecha_medicion", "La fecha de medición"],
    ["fechaEntregaParcial", "fecha_entrega_parcial", "La fecha de entrega parcial"],
    ["fechaEntrega", "fecha_entrega", "La fecha de entrega"]
  ];
  for (const [key, column, label] of dates) {
    const result = readDate(input, key, label);
    if (result.error) return { error: result.error };
    if ("value" in result) data[column] = result.value;
  }

  if ("sinMedicion" in input) {
    if (typeof input.sinMedicion !== "boolean") return { error: "Valor no válido para sin medición." };
    data.sin_medicion = input.sinMedicion;
  }

  if ("estado" in input) {
    if (typeof input.estado !== "string" || !(ESTADOS as readonly string[]).includes(input.estado)) {
      return { error: "El estado no es válido." };
    }
    data.estado = input.estado;
  }

  if ("responsables" in input) {
    if (!Array.isArray(input.responsables) || input.responsables.length > MAX_RESPONSABLES) {
      return { error: "La lista de responsables no es válida." };
    }
    const names: string[] = [];
    for (const item of input.responsables) {
      if (typeof item !== "string" || !item.trim() || item.trim().length > MAX_RESPONSABLE_LENGTH) {
        return { error: "Un nombre de responsable no es válido." };
      }
      if (!names.includes(item.trim())) names.push(item.trim());
    }
    data.responsables = names;
  }

  if ("responsableO" in input) {
    if (typeof input.responsableO !== "boolean") return { error: "Valor no válido para responsable." };
    data.responsable_o = input.responsableO;
  }

  if ("notas" in input) {
    if (input.notas !== null && typeof input.notas !== "string") return { error: "Las notas no son válidas." };
    const notas = typeof input.notas === "string" ? input.notas.trim() : "";
    if (notas.length > MAX_NOTAS_LENGTH) return { error: `Las notas no pueden superar ${MAX_NOTAS_LENGTH} caracteres.` };
    data.notas = notas || null;
  }

  if ("cliente" in input) {
    if (input.cliente !== null && typeof input.cliente !== "string") return { error: "El cliente no es válido." };
    const cliente = typeof input.cliente === "string" ? input.cliente.trim().replace(/\s+/g, " ") : "";
    if (cliente.length > MAX_CLIENTE_LENGTH) return { error: `El cliente no puede superar ${MAX_CLIENTE_LENGTH} caracteres.` };
    data.cliente = cliente || null;
  }

  if ("importe" in input) {
    const raw = input.importe;
    if (raw === null || raw === "") {
      data.importe = null;
    } else {
      const value = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim().replace(",", ".")) : NaN;
      if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return { error: "El importe no es válido." };
      data.importe = Math.round(value * 100) / 100;
    }
  }

  const coords = readCoords(input);
  if (coords.error) return { error: coords.error };
  if (coords.value) {
    data.lat = coords.value.lat;
    data.lon = coords.value.lon;
  }

  return { data };
}
