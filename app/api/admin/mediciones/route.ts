import { NextResponse } from "next/server";
import { getAdminIdentity, isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { geocodeAddress } from "@/lib/geocode";
import { parseMedicionInput } from "@/lib/mediciones";
import { getSupabaseAdmin } from "@/lib/supabase";

// Datos de clientes (direcciones y entregas): nunca en caché y solo con sesión.
const noStore = { "Cache-Control": "no-store" };
const columns =
  "id,numero,sufijo,direccion,fecha_medicion,sin_medicion,fecha_entrega_parcial,fecha_entrega,estado,responsables,responsable_o,notas,lat,lon";

/** Coordenadas de la dirección para el mapa; si no se encuentra o el servicio falla, queda sin punto. */
async function coordinatesFor(direccion: string) {
  if (direccion.length < 4) return { lat: null, lon: null };
  try {
    const found = await geocodeAddress(direccion, { normalize: true });
    return found ? { lat: found.lat, lon: found.lon } : { lat: null, lon: null };
  } catch {
    return { lat: null, lon: null };
  }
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
  if (!(await isTeamOrAdminAuthorized(request))) return unauthorized();
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase
    .from("mediciones")
    .select(columns)
    .order("numero", { ascending: false })
    .order("sufijo", { ascending: false })
    .limit(5000);
  if (error) return failure("No se pudieron cargar las mediciones. ¿Está ejecutada la migración mediciones?");
  return NextResponse.json({ mediciones: data ?? [] }, { headers: noStore });
}

/** Crea una medición con el siguiente número libre (lo asigna la base de datos). */
export async function POST(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) return unauthorized();

  const parsed = parseMedicionInput((await request.json().catch(() => null)) ?? {});
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase.from("mediciones").insert({ ...parsed.data, ...(typeof parsed.data.direccion === "string" ? await coordinatesFor(parsed.data.direccion) : {}) }).select(columns).single();
  if (error) return failure("No se pudo crear la medición.");
  return NextResponse.json({ medicion: data }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) return unauthorized();

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Medición no válida." }, { status: 400, headers: noStore });
  }

  const parsed = parseMedicionInput(await request.json().catch(() => null));
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase
    .from("mediciones")
    .update({
      ...parsed.data,
      ...(typeof parsed.data.direccion === "string" ? await coordinatesFor(parsed.data.direccion) : {}),
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .select(columns)
    .maybeSingle();
  if (error) return failure("No se pudo guardar el cambio.");
  if (!data) return NextResponse.json({ error: "No se encontró la medición." }, { status: 404, headers: noStore });
  return NextResponse.json({ medicion: data }, { headers: noStore });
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
