import { NextResponse } from "next/server";
import { getAdminAccess, getAdminIdentity } from "@/lib/admin-auth";
import { coordinatesFor, coordinatesForEdit } from "@/lib/geocode";
import { parseMedicionInput } from "@/lib/mediciones";
import { actualizarVisitaDeMedicion, sincronizarReservas } from "@/lib/mediciones-sync";
import { getSupabaseAdmin } from "@/lib/supabase";

// Datos de clientes (direcciones y entregas): nunca en caché y solo con sesión.
const noStore = { "Cache-Control": "no-store" };
const columns =
  "id,numero,sufijo,direccion,fecha_medicion,sin_medicion,fecha_entrega_parcial,fecha_entrega,estado,responsables,responsable_o,notas,lat,lon,cliente,importe";

/** El importe es del propietario: el equipo técnico nunca lo recibe ni lo puede cambiar. */
function maskImporte<T extends { importe?: unknown }>(row: T, role: string): T {
  return role === "admin" ? row : { ...row, importe: null };
}

function unauthorized() {
  return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
}

function notConfigured() {
  return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
}

function failure(message: string) {
  return NextResponse.json({ error: message }, { status: 500, headers: noStore });
}

export async function GET(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const leer = () =>
    supabase
      .from("mediciones")
      .select(columns)
      .order("numero", { ascending: false })
      .order("sufijo", { ascending: false })
      .limit(5000);
  // Las reservas web nuevas con señal pagada entran solas en la tabla. Se sincroniza a la vez que se lee
  // (antes se esperaba a la sincronización): solo si entró algo nuevo se vuelve a leer.
  const [sincronizado, primera] = await Promise.all([sincronizarReservas(supabase), leer()]);
  const { data, error } = sincronizado && !primera.error ? await leer() : primera;
  if (error) return failure("No se pudieron cargar las mediciones. ¿Está ejecutada la migración mediciones?");
  return NextResponse.json({ mediciones: (data ?? []).map((row) => maskImporte(row, access.role)), rol: access.role }, { headers: noStore });
}

/** Crea una medición con el siguiente número libre (lo asigna la base de datos). */
export async function POST(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();

  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (access.role !== "admin") delete body.importe;
  const parsed = parseMedicionInput(body);
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase.from("mediciones").insert({ ...parsed.data, ...(typeof parsed.data.direccion === "string" ? await coordinatesFor(parsed.data.direccion) : {}) }).select(columns).single();
  if (error) return failure("No se pudo crear la medición.");
  return NextResponse.json({ medicion: maskImporte(data, access.role) }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return unauthorized();

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Medición no válida." }, { status: 400, headers: noStore });
  }

  const patchBody = await request.json().catch(() => null);
  if (access.role !== "admin" && patchBody && typeof patchBody === "object") delete (patchBody as Record<string, unknown>).importe;
  const parsed = parseMedicionInput(patchBody);
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  // Si llega un punto del mapa colocado a mano, manda sobre el que saldría de la dirección.
  const { coords, aviso } = await coordinatesForEdit(parsed.data.direccion, "lat" in parsed.data);
  const { data, error } = await supabase
    .from("mediciones")
    .update({
      ...parsed.data,
      ...coords,
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .select(columns)
    .maybeSingle();
  if (error) return failure("No se pudo guardar el cambio.");
  if (!data) return NextResponse.json({ error: "No se encontró la medición." }, { status: 404, headers: noStore });
  // La visita de la agenda de la que viene la medición la sigue: estado, fecha, dirección, cliente, técnico y notas.
  const enlazada = await actualizarVisitaDeMedicion(
    supabase,
    { id, lat: data.lat as number | null, lon: data.lon as number | null, responsables: (data.responsables as string[] | null) ?? [] },
    { ...parsed.data, ...coords }
  );
  return NextResponse.json(
    { medicion: maskImporte(data, access.role), aviso: aviso ?? enlazada.aviso, visita: enlazada.visita },
    { headers: noStore }
  );
}

/** Borrar es solo del propietario; lo normal es marcarla como cancelada. */
export async function DELETE(request: Request) {
  if (!(await getAdminIdentity(request))) return unauthorized();

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Medición no válida." }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { error } = await supabase.from("mediciones").delete().eq("id", id);
  if (error) return failure("No se pudo borrar la medición.");
  return NextResponse.json({ ok: true }, { headers: noStore });
}
