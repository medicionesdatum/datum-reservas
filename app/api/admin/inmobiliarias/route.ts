import { NextResponse } from "next/server";
import { isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { parseInmobiliariaUpdate } from "@/lib/inmobiliarias";
import { getSupabaseAdmin } from "@/lib/supabase";

// Datos de contacto: nunca en caché y solo con sesión de administrador.
const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "La base de datos no está configurada." },
      { status: 503, headers: noStore }
    );
  }

  const { data, error } = await supabase
    .from("inmobiliarias")
    .select(
      "id,nombre,web,email,email_tipo,telefono,direccion,codigo_postal,distrito,lat,lon,franquicia,fuente,visitada,fecha_visita,notas,folleto_email,fecha_folleto_email"
    )
    .order("nombre", { ascending: true })
    .limit(2000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: noStore });
  }
  return NextResponse.json({ inmobiliarias: data }, { headers: noStore });
}

/** Marca una agencia como visitada (o no) y guarda fecha y notas. */
export async function PATCH(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Agencia no válida." }, { status: 400, headers: noStore });
  }

  const body = await request.json().catch(() => null);
  const today = new Date().toISOString().slice(0, 10);
  const parsed = parseInmobiliariaUpdate(body, today);
  if (!parsed.data) {
    return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "La base de datos no está configurada." },
      { status: 503, headers: noStore }
    );
  }

  const { data, error } = await supabase
    .from("inmobiliarias")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id,visitada,fecha_visita,notas,folleto_email,fecha_folleto_email")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: noStore });
  }
  if (!data) {
    return NextResponse.json({ error: "No se encontró la agencia." }, { status: 404, headers: noStore });
  }
  return NextResponse.json({ inmobiliaria: data }, { headers: noStore });
}
