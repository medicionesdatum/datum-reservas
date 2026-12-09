import { readCoords } from "@/lib/coordenadas";

/**
 * Quién puede llevar una visita: solo el equipo de DATUM. Olivia, Alan y Luis figuran en mediciones antiguas
 * (prácticas y colaboraciones puntuales de DOGROUP), pero no llevan visitas.
 */
export const TECNICOS_VISITA = ["Dani", "Jonathan"] as const;

export const ESTADOS_VISITA = ["programada", "realizada", "cancelada"] as const;
export type EstadoVisita = (typeof ESTADOS_VISITA)[number];

export const ESTADO_VISITA_LABELS: Record<EstadoVisita, string> = {
  programada: "Programada",
  realizada: "Realizada",
  cancelada: "Cancelada"
};

export type Visita = {
  id: string;
  cliente: string;
  telefono: string | null;
  direccion: string;
  fecha: string;
  hora: string;
  hora_fin: string | null;
  tecnico: string | null;
  notas: string | null;
  estado: EstadoVisita;
  creado_por: string | null;
  lat: number | null;
  lon: number | null;
};

export type VisitaDatos = Partial<Omit<Visita, "id" | "creado_por" | "lat" | "lon">> & { lat?: number; lon?: number };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Valida el alta o la edición de una visita. Al crear hacen falta cliente, fecha y hora;
 * al editar solo cambian los campos que llegan. Un texto vacío borra el dato opcional.
 */
export function parseVisitaInput(
  body: unknown,
  options: { create?: boolean } = {}
): { data?: VisitaDatos; error?: string } {
  if (!body || typeof body !== "object") return { error: "Datos no válidos." };
  const input = body as Record<string, unknown>;
  const data: VisitaDatos = {};

  const text = (key: string, label: string, max: number): { value?: string; error?: string } => {
    if (!(key in input)) return {};
    const raw = input[key];
    if (raw === null) return { value: "" };
    if (typeof raw !== "string") return { error: `${label} no es válido.` };
    const value = raw.trim();
    if (value.length > max) return { error: `${label} no puede superar ${max} caracteres.` };
    return { value };
  };

  const cliente = text("cliente", "El cliente", 120);
  if (cliente.error) return { error: cliente.error };
  if (options.create && !cliente.value) return { error: "Escribe el nombre del cliente." };
  if (cliente.value !== undefined) {
    if (!cliente.value) return { error: "El cliente no puede quedar vacío." };
    data.cliente = cliente.value;
  }

  const direccion = text("direccion", "La dirección", 200);
  if (direccion.error) return { error: direccion.error };
  if (direccion.value !== undefined) data.direccion = direccion.value;

  const telefono = text("telefono", "El teléfono", 40);
  if (telefono.error) return { error: telefono.error };
  if (telefono.value !== undefined) {
    if (telefono.value && !/^[0-9+()\s.-]{6,}$/.test(telefono.value)) return { error: "El teléfono no es válido." };
    data.telefono = telefono.value || null;
  }

  // Quién lleva la visita es obligatorio: así todo el equipo sabe de quién es cada una.
  const tecnico = text("tecnico", "Quién la lleva", 40);
  if (tecnico.error) return { error: tecnico.error };
  if (options.create && !tecnico.value) return { error: "Indica quién lleva la visita." };
  if (tecnico.value !== undefined) {
    if (!(TECNICOS_VISITA as readonly string[]).includes(tecnico.value)) return { error: "Indica quién lleva la visita." };
    data.tecnico = tecnico.value;
  }

  const notas = text("notas", "Las notas", 1000);
  if (notas.error) return { error: notas.error };
  if (notas.value !== undefined) data.notas = notas.value || null;

  if ("fecha" in input || options.create) {
    const fecha = typeof input.fecha === "string" ? input.fecha.trim() : "";
    if (!isValidDate(fecha)) return { error: "Indica una fecha válida." };
    data.fecha = fecha;
  }

  if ("hora" in input || options.create) {
    const hora = typeof input.hora === "string" ? input.hora.trim() : "";
    if (!TIME.test(hora)) return { error: "Indica una hora válida (HH:MM)." };
    data.hora = hora;
  }

  if ("horaFin" in input) {
    const raw = input.horaFin;
    if (raw === null || raw === "") {
      data.hora_fin = null;
    } else if (typeof raw === "string" && TIME.test(raw.trim())) {
      data.hora_fin = raw.trim();
    } else {
      return { error: "La hora de fin no es válida (HH:MM)." };
    }
  }

  if ("estado" in input) {
    if (typeof input.estado !== "string" || !(ESTADOS_VISITA as readonly string[]).includes(input.estado)) {
      return { error: "El estado no es válido." };
    }
    data.estado = input.estado as EstadoVisita;
  }

  if (data.hora && data.hora_fin && data.hora_fin <= data.hora) {
    return { error: "La hora de fin debe ser posterior a la de inicio." };
  }

  const coords = readCoords(input);
  if (coords.error) return { error: coords.error };
  if (coords.value) {
    data.lat = coords.value.lat;
    data.lon = coords.value.lon;
  }

  return { data };
}

/** Texto de una visita para listas: "10:30 · Ana Pérez". */
export function visitaTitle(visita: Pick<Visita, "hora" | "cliente">) {
  return `${visita.hora} · ${visita.cliente}`;
}

/** Duración que se supone para una visita sin hora de fin (la máquina es una sola). */
export const DURACION_POR_DEFECTO_MIN = 120;

function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** Franja ocupada en minutos desde medianoche. Sin hora de fin se supone la duración por defecto. */
export function visitaSlot(hora: string, horaFin?: string | null) {
  const start = minutes(hora);
  const end = horaFin ? minutes(horaFin) : start + DURACION_POR_DEFECTO_MIN;
  return { start, end: end > start ? end : start + DURACION_POR_DEFECTO_MIN };
}

/** ¿Dos mediciones el mismo día se pisan? Se asume que no pueden coincidir en la misma máquina. */
export function visitasSolapan(
  a: { hora: string; hora_fin?: string | null },
  b: { hora: string; hora_fin?: string | null }
) {
  const first = visitaSlot(a.hora, a.hora_fin);
  const second = visitaSlot(b.hora, b.hora_fin);
  return first.start < second.end && second.start < first.end;
}

/** Colores para distinguir de un vistazo quién lleva cada visita (lista de la agenda y mapa). */
const ESTILOS_TECNICO: Record<string, { badge: string; hex: string }> = {
  Dani: { badge: "border-cyan-400/40 bg-cyan-400/15 text-cyan-200", hex: "#22d3ee" },
  Jonathan: { badge: "border-amber-400/40 bg-amber-400/15 text-amber-200", hex: "#fbbf24" }
};

export function tecnicoEstilo(tecnico: string | null) {
  return (tecnico && ESTILOS_TECNICO[tecnico]) || { badge: "border-white/20 bg-white/10 text-slate-200", hex: "#94a3b8" };
}
