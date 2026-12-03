import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-auth";
import { getVapidKeys, isAllowedEndpoint, sendPush } from "@/lib/push";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

// Dispositivos de los usuarios: nunca en caché y solo con sesión (propietario o compañero).
const noStore = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

/** Clave pública para suscribirse. */
export async function GET(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return json({ error: "No autorizado" }, 401);
  const supabase = getSupabaseAdmin();
  if (!supabase) return json({ error: "La base de datos no está configurada." }, 503);

  try {
    const { publicKey } = await getVapidKeys(supabase);
    return json({ publicKey });
  } catch {
    return json({ error: "No se pudo preparar los avisos. ¿Está ejecutada la migración de avisos?" }, 500);
  }
}

/** Guarda el dispositivo del usuario; con `?test=1` le envía un aviso de prueba. */
export async function POST(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return json({ error: "No autorizado" }, 401);
  const supabase = getSupabaseAdmin();
  if (!supabase) return json({ error: "La base de datos no está configurada." }, 503);

  if (new URL(request.url).searchParams.get("test") === "1") {
    try {
      const result = await sendPush(supabase, [access.email], {
        title: "Avisos activados",
        body: "Así te llegarán los avisos de tus visitas: un día antes y una hora antes."
      });
      if (result.devices === 0) return json({ error: "Este usuario no tiene dispositivos con avisos activados." }, 404);
      if (result.sent === 0) return json({ error: "No se pudo enviar el aviso. Desactiva y vuelve a activar los avisos." }, 502);
      return json({ ok: true, enviados: result.sent });
    } catch {
      return json({ error: "No se pudo enviar el aviso de prueba." }, 500);
    }
  }

  const body = (await request.json().catch(() => null)) as {
    subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  } | null;
  const endpoint = body?.subscription?.endpoint;
  const p256dh = body?.subscription?.keys?.p256dh;
  const auth = body?.subscription?.keys?.auth;
  if (
    typeof endpoint !== "string" ||
    typeof p256dh !== "string" ||
    typeof auth !== "string" ||
    p256dh.length > 200 ||
    auth.length > 100 ||
    !isAllowedEndpoint(endpoint)
  ) {
    return json({ error: "Dispositivo no válido." }, 400);
  }

  const { error } = await supabase.from("push_suscripciones").upsert(
    {
      email: access.email,
      endpoint,
      p256dh,
      auth,
      user_agent: (request.headers.get("user-agent") ?? "").slice(0, 300)
    },
    { onConflict: "endpoint" }
  );
  if (error) return json({ error: "No se pudo activar los avisos." }, 500);
  return json({ ok: true }, 201);
}

/** Quita el dispositivo del usuario. */
export async function DELETE(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return json({ error: "No autorizado" }, 401);
  const supabase = getSupabaseAdmin();
  if (!supabase) return json({ error: "La base de datos no está configurada." }, 503);

  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return json({ error: "Dispositivo no válido." }, 400);

  // Solo se pueden quitar los dispositivos propios.
  await supabase.from("push_suscripciones").delete().eq("endpoint", body.endpoint).eq("email", access.email);
  return json({ ok: true });
}
