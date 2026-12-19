import { getAllowedSlots } from "@/lib/availability";
import { coordinatesFor } from "@/lib/geocode";
import type { EstadoMedicion } from "@/lib/mediciones";
import { cambiosParaMedicion, cambiosParaVisita } from "@/lib/visita-medicion-campos";
import type { getSupabaseAdmin } from "@/lib/supabase";
import { visitasSolapan, type Visita } from "@/lib/visitas";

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

const INACTIVE_RESERVATION = "(cancelado,reprogramado,pago_caducado)";

/** La máquina es una sola: dos mediciones no pueden coincidir, ni visitas apuntadas ni reservas web. */
export async function findConflict(
  supabase: Supabase,
  candidate: { id?: string; fecha: string; hora: string; hora_fin?: string | null; estado: string }
): Promise<string | null> {
  if (candidate.estado !== "programada") return null;

  const { data: visitas } = await supabase
    .from("visitas")
    .select("id,cliente,hora,hora_fin,tecnico")
    .eq("fecha", candidate.fecha)
    .eq("estado", "programada");
  const clash = (visitas ?? []).find((item) => item.id !== candidate.id && visitasSolapan(candidate, item));
  if (clash) {
    const span = clash.hora_fin ? `${clash.hora}–${clash.hora_fin}` : `desde las ${clash.hora}`;
    return `La máquina ya está ocupada: ${clash.tecnico ? `${clash.tecnico} tiene` : "hay"} una visita de ${clash.cliente} ${span}.`;
  }

  const { data: reservas } = await supabase
    .from("reservations")
    .select("visit_time")
    .eq("visit_date", candidate.fecha)
    .not("operational_status", "in", INACTIVE_RESERVATION);
  const web = (reservas ?? []).find((item) => visitasSolapan(candidate, { hora: item.visit_time }));
  if (web) return `La máquina ya está ocupada por una reserva web a las ${web.visit_time}.`;
  return null;
}

/**
 * Si se edita una visita, su medición la sigue: cliente, dirección, fecha, técnico, notas, punto del mapa y estado.
 * `cambios` son los campos que se acaban de guardar en la visita. Devuelve lo que cambió en la medición
 * (con su id) para que la pantalla lo refleje, o null si no hay medición o no hacía falta tocarla.
 */
export async function actualizarMedicionDeVisita(
  supabase: Supabase,
  visita: Pick<Visita, "id" | "lat" | "lon">,
  cambios: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  try {
    const { data: medicion } = await supabase
      .from("mediciones")
      .select("id,estado,responsables,responsable_o")
      .eq("visita_id", visita.id)
      .maybeSingle();
    if (!medicion) return null;
    const campos = cambiosParaMedicion(cambios, visita, {
      estado: medicion.estado as EstadoMedicion,
      responsables: (medicion.responsables as string[] | null) ?? [],
      responsable_o: Boolean(medicion.responsable_o)
    });
    if (Object.keys(campos).length === 0) return null;
    const { error } = await supabase
      .from("mediciones")
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq("id", medicion.id);
    if (error) return null;
    return { id: medicion.id as string, ...campos };
  } catch {
    // No bloquea el cambio de la visita.
    return null;
  }
}

const COLUMNAS_VISITA = "id,cliente,telefono,direccion,fecha,hora,hora_fin,tecnico,notas,estado,creado_por,lat,lon";

/**
 * Si se edita una medición que viene de una visita de la agenda, la visita la sigue: los mismos campos,
 * más el bloqueo del horario web. `cambios` son los campos que se acaban de guardar en la medición y
 * `medicion` su fila ya actualizada. Devuelve la visita completa y, si la nueva fecha choca con otra visita
 * o con una reserva web, un aviso (el cambio se hace igualmente: manda lo que se acaba de corregir).
 */
export async function actualizarVisitaDeMedicion(
  supabase: Supabase,
  medicion: { id: string; lat: number | null; lon: number | null; responsables: string[] },
  cambios: Record<string, unknown>
): Promise<{ visita: Visita | null; aviso: string | null }> {
  const vacio = { visita: null, aviso: null };
  try {
    const { data: enlace } = await supabase.from("mediciones").select("visita_id").eq("id", medicion.id).maybeSingle();
    if (!enlace?.visita_id) return vacio;
    const { data: actual } = await supabase.from("visitas").select(COLUMNAS_VISITA).eq("id", enlace.visita_id).maybeSingle();
    if (!actual) return vacio;

    const campos = cambiosParaVisita(cambios, medicion, { tecnico: (actual as Visita).tecnico });
    if (Object.keys(campos).length === 0) return vacio;
    const { data: visita, error } = await supabase
      .from("visitas")
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq("id", enlace.visita_id)
      .select(COLUMNAS_VISITA)
      .maybeSingle();
    if (error || !visita) return vacio;

    await syncBlock(supabase, visita as Visita);
    const aviso = "fecha" in campos || "estado" in campos ? await findConflict(supabase, visita as Visita) : null;
    return { visita: visita as Visita, aviso };
  } catch {
    return vacio;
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
/** Importa las reservas web nuevas y cancela las anuladas. Devuelve true si cambió algo en la tabla. */
export async function sincronizarReservas(supabase: Supabase): Promise<boolean> {
  let cambio = false;
  try {
    const { data: reservas } = await supabase
      .from("reservations")
      .select("id,customer_name,full_address,visit_date,taxable_base,operational_status")
      .gte("created_at", `${RESERVAS_DESDE}T00:00:00Z`)
      .in("operational_status", [...RESERVA_ACTIVA, ...RESERVA_ANULADA])
      .limit(500);
    if (!reservas || reservas.length === 0) return false;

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
      cambio = true;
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
      cambio = true;
    }
  } catch {
    // La tabla se carga igualmente con lo que ya hay.
  }
  return cambio;
}
