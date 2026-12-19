import { NextResponse } from "next/server";
import { clearAdminAuthCache, getAdminIdentity, getOwnerEmails } from "@/lib/admin-auth";
import { normalizeTeamEmail, parseTeamMemberCreate, parseTeamMemberUpdate } from "@/lib/admin-equipo";
import { hashAdminPassword } from "@/lib/admin-password";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

// Gestión de compañeros: solo el propietario (getAdminIdentity nunca acepta a un compañero).
const noStore = { "Cache-Control": "no-store" };
const columns = "email,nombre,activo,created_at,updated_at";

function unauthorized() {
  return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
}

function notConfigured() {
  return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
}

function tableError() {
  return NextResponse.json(
    { error: "No se pudo guardar. Revisa que la migración admin_equipo esté ejecutada en Supabase." },
    { status: 500, headers: noStore }
  );
}

export async function GET(request: Request) {
  if (!(await getAdminIdentity(request))) return unauthorized();
  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data, error } = await supabase.from("admin_equipo").select(columns).order("created_at", { ascending: true });
  if (error) return NextResponse.json({ members: [], tableMissing: true }, { headers: noStore });
  return NextResponse.json({ members: data ?? [] }, { headers: noStore });
}

export async function POST(request: Request) {
  if (!(await getAdminIdentity(request))) return unauthorized();

  const rateLimit = consumeRateLimit(request, { scope: "admin-team-write", limit: 20, windowMs: 15 * 60 * 1000 });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera unos minutos." },
      { status: 429, headers: { ...noStore, "Retry-After": String(rateLimit.retryAfterSeconds) } }
    );
  }

  const parsed = parseTeamMemberCreate(await request.json().catch(() => null), getOwnerEmails());
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { data: existing } = await supabase.from("admin_equipo").select("email").eq("email", parsed.value.email).maybeSingle();
  if (existing) {
    return NextResponse.json({ error: "Ya existe un compañero con ese correo." }, { status: 409, headers: noStore });
  }

  const { data, error } = await supabase
    .from("admin_equipo")
    .insert({
      email: parsed.value.email,
      nombre: parsed.value.nombre,
      password_hash: await hashAdminPassword(parsed.value.password)
    })
    .select(columns)
    .single();
  if (error) return tableError();
  clearAdminAuthCache();
  return NextResponse.json({ member: data }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  if (!(await getAdminIdentity(request))) return unauthorized();

  const email = normalizeTeamEmail(new URL(request.url).searchParams.get("email"));
  if (!email) return NextResponse.json({ error: "Falta el correo." }, { status: 400, headers: noStore });

  const parsed = parseTeamMemberUpdate(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.value.activo !== undefined) update.activo = parsed.value.activo;
  if (parsed.value.nombre !== undefined) update.nombre = parsed.value.nombre;
  // Al cambiar la clave, las sesiones abiertas de ese compañero dejan de valer.
  if (parsed.value.password) update.password_hash = await hashAdminPassword(parsed.value.password);

  const { data, error } = await supabase.from("admin_equipo").update(update).eq("email", email).select(columns).maybeSingle();
  if (error) return tableError();
  if (!data) return NextResponse.json({ error: "No existe ese compañero." }, { status: 404, headers: noStore });
  clearAdminAuthCache();
  return NextResponse.json({ member: data }, { headers: noStore });
}

export async function DELETE(request: Request) {
  if (!(await getAdminIdentity(request))) return unauthorized();

  const email = normalizeTeamEmail(new URL(request.url).searchParams.get("email"));
  if (!email) return NextResponse.json({ error: "Falta el correo." }, { status: 400, headers: noStore });

  const supabase = getSupabaseAdmin();
  if (!supabase) return notConfigured();

  const { error } = await supabase.from("admin_equipo").delete().eq("email", email);
  if (error) return tableError();
  clearAdminAuthCache();
  return NextResponse.json({ ok: true }, { headers: noStore });
}
