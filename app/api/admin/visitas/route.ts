import { NextResponse } from "next/server";
import { getAdminAccess, type AdminAccess } from "@/lib/admin-auth";
import { getAllowedSlots } from "@/lib/availability";
import { coordinatesFor, coordinatesForEdit } from "@/lib/geocode";
import { actualizarMedicionDeVisita, borrarMedicionDeVisita, crearMedicionDeVisita } from "@/lib/mediciones-sync";
import { getSupabaseAdmin } from "@/lib/supabase";
import { parseVisitaInput, visitasSolapan, type Visita } from "@/lib/visitas";

// Datos de clientes: nunca en caché y solo con sesión (propietario o compañero).
const noStore = { "Cache-Control": "no-store" };
const columns = "id,cliente,telefono,direccion,fecha,hora,hora_fin,tecnico,notas,estado,creado_por,lat,lon";
const ID = /^[0-9a-f-]{36}$/i;
const INACTIVE_RESERVATION = "(cancelado,reprogramado,pago_caducado)";

type Supabase = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

function unauthorized() {
  return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
}

function notConfigured() {
  return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
}

function failure(message: string) {
  return NextResponse.json({ error: message }, { status: 500, headers: noStore });
}

/**
 * Mantiene el bloqueo del horario de reserva web: una visita programada que cae en un
 * horario de reserva lo bloquea; si cambia, se cancela o se borra, el bloqueo se quita.
 */
async function syncBlock(supabase: Supabase, visita: Visita) {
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

/** La máquina es una sola: dos mediciones no pueden coincidir, ni visitas apuntadas ni reservas web. */
async function findConflict(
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

/** El propietario gestiona todas las visitas; un compañero, solo las que apuntó él. */
function canManage(access: AdminAccess, visita: Pick<Visita, "creado_por">) {
  return access.role === "admin" || visita.creado_por === access.email;
}

export async function GET(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  // Las dos consultas a la vez. Las reservas son para que el equipo vea qué horas ocupa la web
  // sin exponer datos de los clientes: solo fecha y hora.
  const [{ data, error }, { data: reservas }] = await Promise.all([
    supabase
      .from("visitas")
      .select(columns)
      .order("fecha", { ascending: true })
      .order("hora", { ascending: true })
      .limit(5000),
    supabase
      .from("reservations")
      .select("visit_date,visit_time")
      .not("operational_status", "in", INACTIVE_RESERVATION)
      .limit(5000)
  ]);
  if (error) return failure("No se pudieron cargar las visitas. ¿Está ejecutada la migración de visitas?");

  const ocupadas = (reservas ?? []).map((item) => ({ fecha: item.visit_date, hora: item.visit_time }));
  return NextResponse.json({ visitas: data ?? [], ocupadas, rol: access.role, email: access.email }, { headers: noStore });
}

export async function POST(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();
  const parsed = parseVisitaInput(await request.json().catch(() => null), { create: true });
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const conflict = await findConflict(supabase, {
    fecha: parsed.data.fecha ?? "",
    hora: parsed.data.hora ?? "",
    hora_fin: parsed.data.hora_fin ?? null,
    estado: "programada"
  });
  if (conflict) return NextResponse.json({ error: conflict }, { status: 409, headers: noStore });

  const { data, error } = await supabase
    .from("visitas")
    .insert({
      ...parsed.data,
      ...(typeof parsed.data.direccion === "string" ? await coordinatesFor(parsed.data.direccion) : {}),
      creado_por: access.email
    })
    .select(columns)
    .single();
  if (error) return failure("No se pudo guardar la visita.");
  await syncBlock(supabase, data as Visita);
  // Toda visita apuntada pasa a la tabla de mediciones.
  await crearMedicionDeVisita(supabase, data as Visita);
  return NextResponse.json({ visita: data }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!ID.test(id)) return NextResponse.json({ error: "Visita no válida." }, { status: 400, headers: noStore });

  const parsed = parseVisitaInput(await request.json().catch(() => null));
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400, headers: noStore });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data: current } = await supabase.from("visitas").select(columns).eq("id", id).maybeSingle();
  if (!current) return NextResponse.json({ error: "No se encontró la visita." }, { status: 404, headers: noStore });
  if (!canManage(access, current as Visita)) {
    return NextResponse.json({ error: "Solo puedes cambiar las visitas que apuntaste tú." }, { status: 403, headers: noStore });
  }
  const conflict = await findConflict(supabase, { ...(current as Visita), ...parsed.data });
  if (conflict) return NextResponse.json({ error: conflict }, { status: 409, headers: noStore });

  // Si llega un punto del mapa colocado a mano, manda sobre el que saldría de la dirección.
  const { coords, aviso } = await coordinatesForEdit(parsed.data.direccion, "lat" in parsed.data);
  const { data, error } = await supabase
    .from("visitas")
    .update({
      ...parsed.data,
      ...coords,
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .select(columns)
    .maybeSingle();
  if (error) return failure("No se pudo guardar el cambio.");
  if (!data) return NextResponse.json({ error: "No se encontró la visita." }, { status: 404, headers: noStore });
  await syncBlock(supabase, data as Visita);
  await actualizarMedicionDeVisita(supabase, data as Visita);
  return NextResponse.json({ visita: data, aviso }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!ID.test(id)) return NextResponse.json({ error: "Visita no válida." }, { status: 400, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data: current } = await supabase.from("visitas").select("creado_por").eq("id", id).maybeSingle();
  if (!current) return NextResponse.json({ error: "No se encontró la visita." }, { status: 404, headers: noStore });
  if (!canManage(access, current as Pick<Visita, "creado_por">)) {
    return NextResponse.json({ error: "Solo puedes borrar las visitas que apuntaste tú." }, { status: 403, headers: noStore });
  }

  // Su medición se quita si aún no ha avanzado; el bloqueo asociado se borra solo (on delete cascade).
  await borrarMedicionDeVisita(supabase, id);
  const { error } = await supabase.from("visitas").delete().eq("id", id);
  if (error) return failure("No se pudo borrar la visita.");
  return NextResponse.json({ ok: true }, { headers: noStore });
}
