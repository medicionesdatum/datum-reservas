import { NextResponse } from "next/server";
import { isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { geocodeAddress } from "@/lib/geocode";
import { parseInmobiliariaBulk, parseInmobiliariaDatos, parseInmobiliariaUpdate } from "@/lib/inmobiliarias";
import { getSupabaseAdmin } from "@/lib/supabase";

// Datos de contacto: nunca en caché y solo con sesión de administrador.
const noStore = { "Cache-Control": "no-store" };
const columns =
  "id,nombre,web,email,email_tipo,telefono,direccion,codigo_postal,distrito,lat,lon,franquicia,fuente,visitada,fecha_visita,notas,folleto_email,fecha_folleto_email";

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
    .select(columns)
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

  const body = await request.json().catch(() => null);
  // Varias agencias a la vez (selección en la lista del mapa).
  if (body && typeof body === "object" && "ids" in body) return updateBulk(body);

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Agencia no válida." }, { status: 400, headers: noStore });
  }

  if (body && typeof body === "object" && "datos" in body) return updateDatos(id, (body as { datos: unknown }).datos);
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

/** Marca varias agencias como visitadas o con el folleto enviado por email, de una vez. */
async function updateBulk(body: unknown) {
  const parsed = parseInmobiliariaBulk(body, new Date().toISOString().slice(0, 10));
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
  }

  let query = supabase
    .from("inmobiliarias")
    .update({ ...parsed.data.update, updated_at: new Date().toISOString() })
    .in("id", parsed.data.ids);
  if (parsed.data.requiresEmail) query = query.not("email", "is", null).neq("email", "");
  const { data, error } = await query.select("id,visitada,fecha_visita,notas,folleto_email,fecha_folleto_email");
  if (error) return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500, headers: noStore });
  const updated = data ?? [];
  return NextResponse.json(
    { inmobiliarias: updated, omitidas: parsed.data.ids.length - updated.length },
    { headers: noStore }
  );
}

/** Busca el punto de una dirección; null si no se encuentra o el servicio no responde. */
async function locate(direccion: string) {
  try {
    return await geocodeAddress(direccion, { normalize: true });
  } catch {
    return null;
  }
}

async function updateDatos(id: string, datos: unknown) {
  const parsed = parseInmobiliariaDatos(datos);
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400, headers: noStore });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
  }

  // Si cambia la dirección se recalcula el punto del mapa; si no se encuentra, se conserva el anterior.
  const update: Record<string, unknown> = { ...parsed.data, updated_at: new Date().toISOString() };
  let aviso: string | null = null;
  if (typeof parsed.data.direccion === "string" && parsed.data.direccion.length >= 4) {
    const found = await locate(parsed.data.direccion);
    if (found) {
      update.lat = found.lat;
      update.lon = found.lon;
    } else {
      aviso = "No se encontró la nueva dirección en el mapa: el punto se queda donde estaba.";
    }
  }

  const { data, error } = await supabase.from("inmobiliarias").update(update).eq("id", id).select(columns).maybeSingle();
  if (error) {
    const duplicated = error.code === "23505";
    return NextResponse.json(
      { error: duplicated ? "Ya existe una inmobiliaria con ese nombre y esa dirección." : "No se pudo guardar." },
      { status: duplicated ? 409 : 500, headers: noStore }
    );
  }
  if (!data) return NextResponse.json({ error: "No se encontró la agencia." }, { status: 404, headers: noStore });
  return NextResponse.json({ inmobiliaria: data, aviso }, { headers: noStore });
}

/** Alta manual de una inmobiliaria: el punto del mapa sale de la dirección. */
export async function POST(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }
  const parsed = parseInmobiliariaDatos(await request.json().catch(() => null), { create: true });
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
  }

  const found = await locate(parsed.data.direccion as string);
  if (!found) {
    return NextResponse.json(
      {
        error:
          "No se encontró esa dirección en el mapa. Revisa la calle y el número; si no es de Madrid capital, añade el municipio (por ejemplo: Calle Mayor 5, Getafe)."
      },
      { status: 422, headers: noStore }
    );
  }

  const { data, error } = await supabase
    .from("inmobiliarias")
    .insert({ ...parsed.data, lat: found.lat, lon: found.lon, fuente: "manual" })
    .select(columns)
    .single();
  if (error) {
    const duplicated = error.code === "23505";
    return NextResponse.json(
      { error: duplicated ? "Ya existe una inmobiliaria con ese nombre y esa dirección." : "No se pudo crear la inmobiliaria." },
      { status: duplicated ? 409 : 500, headers: noStore }
    );
  }
  return NextResponse.json({ inmobiliaria: data }, { status: 201, headers: noStore });
}
