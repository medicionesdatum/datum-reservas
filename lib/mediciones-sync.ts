import { getAllowedSlots } from "@/lib/availability";
import { coordinatesFor } from "@/lib/geocode";
import type { EstadoMedicion } from "@/lib/mediciones";
import type { getSupabaseAdmin } from "@/lib/supabase";
import type { EstadoVisita, Visita } from "@/lib/visitas";

type Supabase = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

/** Las reservas web anteriores a esta fecha ya están en la tabla de mediciones (cargadas a mano): no se importan. */
export const RESERVAS_DESDE = "2026-12-10";
/** Reservas con la señal pagada: son trabajos de verdad. */
export const RESERVA_ACTIVA = ["reserva_confirmada", "pendiente_de_saldo", "pagado_completo"];
export const RESERVA_ANULADA = ["cancelado", "reprogramado", "pago_caducado"];
/** Máximo de reservas nuevas que se geolocalizan en una misma carga (el resto entra en la siguiente). */
const MAX_NUEVAS = 10;

function cut(value: string | null | undefined, max: number) {
  return (value ?? "").trim().slice(0, max);
}

type VisitaSync = Pick<Visita, "id" | "cliente" | "direccion" | "fecha" | "tecnico" | "notas" | "lat" | "lon">;

/** Campos de la visita que se mantienen iguales en su medición mientras esta siga pendiente de medir. */
export function camposDeVisita(visita: Pick<VisitaSync, "cliente" | "direccion" | "fecha" | "tecnico" | "lat" | "lon">) {
  return {
    cliente: cut(visita.cliente, 120) || null,
    direccion: cut(visita.direccion, 200),
    fecha_medicion: visita.fecha,
    responsables: visita.tecnico ? [visita.tecnico] : [],
    lat: visita.lat,
    lon: visita.lon
  };
}

export function medicionDesdeVisita(visita: VisitaSync) {
  return {
    ...camposDeVisita(visita),
    visita_id: visita.id,
    notas: visita.notas ? cut(visita.notas, 1000) : null
  };
}

export type ReservaSync = {
  id: string;
  customer_name: string;
  full_address: string;
  visit_date: string;
  taxable_base: number | string;
  operational_status?: string;
};

/** Una reserva web pasa a la tabla de mediciones con el cliente y el importe sin IVA (ya con descuento). */
export function medicionDesdeReserva(reserva: ReservaSync, coords: { lat: number | null; lon: number | null }) {
  const importe = Math.round(Number(reserva.taxable_base) * 100) / 100;
  return {
    reserva_id: reserva.id,
    cliente: cut(reserva.customer_name, 120) || null,
    direccion: cut(reserva.full_address, 200),
    fecha_medicion: reserva.visit_date,
    importe: Number.isFinite(importe) && importe >= 0 ? importe : null,
    lat: coords.lat,
    lon: coords.lon
  };
}

/** Al apuntar una visita en la agenda se crea su medición (pendiente de medir y de planos). */
export async function crearMedicionDeVisita(supabase: Supabase, visita: VisitaSync) {
  try {
    await supabase.from("mediciones").insert(medicionDesdeVisita(visita));
  } catch {
    // La visita ya está guardada; la medición se puede añadir a mano.
  }
}

/**
 * Estado que debe tener la medición cuando cambia el estado de su visita, o null si no hay que tocarla.
 * Programada = pendiente de medir; realizada = medida, faltan los planos; cancelada = cancelada.
 * Una medición que ya avanzó más (planos hechos) no retrocede por un cambio en la visita.
 */
export function estadoMedicionParaVisita(visita: EstadoVisita, medicion: EstadoMedicion): EstadoMedicion | null {
  if (visita === "realizada") {
    return medicion === "pendiente_medicion_planos" || medicion === "cancelado" ? "pendiente_planos" : null;
  }
  if (visita === "cancelada") {
    return medicion === "pendiente_medicion_planos" ? "cancelado" : null;
  }
  // programada: se reabre una visita cancelada o marcada como realizada por error.
  return medicion === "pendiente_planos" || medicion === "cancelado" ? "pendiente_medicion_planos" : null;
}

/** Estado de la visita que corresponde a un estado de la medición. */
export function estadoVisitaParaMedicion(medicion: EstadoMedicion): EstadoVisita {
  if (medicion === "pendiente_medicion_planos") return "programada";
  if (medicion === "cancelado") return "cancelada";
  return "realizada";
}

/**
 * Mantiene el bloqueo del horario de reserva web: una visita programada que cae en un horario de reserva
 * lo bloquea; si cambia, se cancela, se realiza o se borra, el bloqueo se quita.
 */
export async function syncBlock(supabase: Supabase, visita: Pick<Visita, "id" | "cliente" | "tecnico" | "fecha" | "hora" | "estado">) {
  await supabase.from("blocked_slots").delete().eq("visita_id", visita.id);
  if (visita.estado !== "programada" || !getAllowedSlots(visita.fecha).includes(visita.hora)) return;

  // Si ya estaba bloqueado por otro motivo el insert falla y no pasa nada: ese horario no se puede reservar igualmente.
  await supabase.from("blocked_slots").insert({
    visit_date: visita.fecha,
    visit_time: visita.hora,
    reason: `Visita: ${visita.cliente}${visita.tecnico ? ` · ${visita.tecnico}` : ""}`.slice(0, 500),
    visita_id: visita.id
  });
}

export type EstadoCambiado = { id: string; estado: string };

/**
 * Si la visita cambia, su medición la sigue. Mientras la medición esté pendiente de medir se mantienen iguales
 * cliente, dirección, fecha, técnico y punto del mapa; al marcar la visita como realizada solo cambia el estado
 * (no se pisa lo que se haya editado en la tabla). Devuelve el estado nuevo de la medición si cambió.
 */
export async function actualizarMedicionDeVisita(
  supabase: Supabase,
  visita: VisitaSync & Pick<Visita, "estado">
): Promise<EstadoCambiado | null> {
  try {
    const { data: medicion } = await supabase.from("mediciones").select("id,estado").eq("visita_id", visita.id).maybeSingle();
    if (!medicion) return null;
    const actual = medicion.estado as EstadoMedicion;
    const estado = estadoMedicionParaVisita(visita.estado, actual);
    const sigueSinMedir = actual === "pendiente_medicion_planos" || (actual === "cancelado" && visita.estado === "programada");
    const campos = sigueSinMedir && visita.estado !== "realizada" ? camposDeVisita(visita) : {};
    if (!estado && Object.keys(campos).length === 0) return null;
    await supabase
      .from("mediciones")
      .update({ ...campos, ...(estado ? { estado } : {}), updated_at: new Date().toISOString() })
      .eq("id", medicion.id);
    return { id: medicion.id as string, estado: estado ?? actual };
  } catch {
    // No bloquea el cambio de la visita.
    return null;
  }
}

/**
 * Si la medición cambia de estado, su visita de la agenda la sigue (y su bloqueo del horario web).
 * Devuelve la visita con su estado nuevo, o null si la medición no viene de una visita o ya coincidía.
 */
export async function actualizarVisitaDeMedicion(
  supabase: Supabase,
  medicionId: string,
  estado: EstadoMedicion
): Promise<EstadoCambiado | null> {
  try {
    const { data: medicion } = await supabase.from("mediciones").select("visita_id").eq("id", medicionId).maybeSingle();
    if (!medicion?.visita_id) return null;
    const nuevo = estadoVisitaParaMedicion(estado);
    const { data: visita } = await supabase
      .from("visitas")
      .update({ estado: nuevo, updated_at: new Date().toISOString() })
      .eq("id", medicion.visita_id)
      .neq("estado", nuevo)
      .select("id,cliente,tecnico,fecha,hora,estado")
      .maybeSingle();
    if (!visita) return null;
    await syncBlock(supabase, visita as Pick<Visita, "id" | "cliente" | "tecnico" | "fecha" | "hora" | "estado">);
    return { id: visita.id as string, estado: nuevo };
  } catch {
    return null;
  }
}

/** Una visita borrada quita su medición si no ha avanzado; si ya avanzó, la medición se queda. */
export async function borrarMedicionDeVisita(supabase: Supabase, visitaId: string) {
  try {
    await supabase.from("mediciones").delete().eq("visita_id", visitaId).eq("estado", "pendiente_medicion_planos");
  } catch {
    // Sin efecto: la visita se borra igualmente.
  }
}

/** Mete en la tabla las reservas web nuevas con señal pagada y anula las de reservas canceladas. */
export async function sincronizarReservas(supabase: Supabase) {
  try {
    const { data: reservas } = await supabase
      .from("reservations")
      .select("id,customer_name,full_address,visit_date,taxable_base,operational_status")
      .gte("created_at", `${RESERVAS_DESDE}T00:00:00Z`)
      .in("operational_status", [...RESERVA_ACTIVA, ...RESERVA_ANULADA])
      .limit(500);
    if (!reservas || reservas.length === 0) return;

    const { data: enlazadas } = await supabase
      .from("mediciones")
      .select("reserva_id,estado")
      .not("reserva_id", "is", null)
      .limit(5000);
    const medicionDe = new Map((enlazadas ?? []).map((item) => [item.reserva_id as string, item.estado as string]));

    const nuevas = reservas.filter((item) => RESERVA_ACTIVA.includes(item.operational_status) && !medicionDe.has(item.id));
    for (const reserva of nuevas.slice(0, MAX_NUEVAS)) {
      const coords = await coordinatesFor(reserva.full_address);
      await supabase.from("mediciones").insert(medicionDesdeReserva(reserva, coords));
    }

    const anuladas = reservas
      .filter((item) => RESERVA_ANULADA.includes(item.operational_status) && medicionDe.get(item.id) === "pendiente_medicion_planos")
      .map((item) => item.id);
    if (anuladas.length > 0) {
      await supabase
        .from("mediciones")
        .update({ estado: "cancelado", updated_at: new Date().toISOString() })
        .in("reserva_id", anuladas)
        .eq("estado", "pendiente_medicion_planos");
    }
  } catch {
    // La tabla se carga igualmente con lo que ya hay.
  }
}
