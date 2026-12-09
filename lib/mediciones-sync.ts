import { coordinatesFor } from "@/lib/geocode";
import type { getSupabaseAdmin } from "@/lib/supabase";
import type { Visita } from "@/lib/visitas";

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

/** Si la visita cambia, su medición la sigue, salvo que ya haya avanzado (medida o con planos). */
export async function actualizarMedicionDeVisita(supabase: Supabase, visita: VisitaSync & Pick<Visita, "estado">) {
  try {
    const { data: medicion } = await supabase.from("mediciones").select("id,estado").eq("visita_id", visita.id).maybeSingle();
    if (!medicion || (medicion.estado !== "pendiente_medicion_planos" && medicion.estado !== "cancelado")) return;
    const estado = visita.estado === "cancelada" ? "cancelado" : "pendiente_medicion_planos";
    await supabase
      .from("mediciones")
      .update({ ...camposDeVisita(visita), estado, updated_at: new Date().toISOString() })
      .eq("id", medicion.id);
  } catch {
    // No bloquea el cambio de la visita.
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
