import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { avisoTexto, avisosPendientes, madridDate, type VisitaAviso } from "@/lib/avisos";
import { getCronSecret, sendPush } from "@/lib/push";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

function sameSecret(received: string, expected: string) {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * La llama Supabase cada 10 minutos (pg_cron) con el secreto guardado en la base de datos.
 * Envía los avisos de "1 día antes" y "1 hora antes" de las visitas programadas.
 */
export async function POST(request: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });

  const secret = await getCronSecret(supabase);
  const received = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !received || !sameSecret(received, secret)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }

  const now = new Date();
  // Solo visitas de ayer, hoy y pasado mañana: cubre cualquier ventana de aviso.
  const from = madridDate(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const to = madridDate(new Date(now.getTime() + 48 * 60 * 60 * 1000));
  const { data: visitas, error } = await supabase
    .from("visitas")
    .select("id,cliente,direccion,fecha,hora,created_at,creado_por")
    .eq("estado", "programada")
    .gte("fecha", from)
    .lte("fecha", to);
  if (error) return NextResponse.json({ error: "No se pudieron cargar las visitas." }, { status: 500, headers: noStore });

  const list = (visitas ?? []) as (VisitaAviso & { creado_por: string | null })[];
  if (list.length === 0) return NextResponse.json({ enviados: 0 }, { headers: noStore });

  const { data: ya } = await supabase
    .from("push_avisos")
    .select("visita_id,tipo")
    .in("visita_id", list.map((item) => item.id));
  const enviados = new Set((ya ?? []).map((item) => `${item.visita_id}:${item.tipo}`));

  let total = 0;
  for (const { visita, tipo } of avisosPendientes(list, now, enviados)) {
    // Se anota antes de enviar: si el programador se solapa, el segundo no repite el aviso.
    const { error: claim } = await supabase.from("push_avisos").insert({ visita_id: visita.id, tipo });
    if (claim) continue;

    const creador = (visita as VisitaAviso & { creado_por: string | null }).creado_por;
    const result = await sendPush(supabase, creador ? [creador] : null, {
      ...avisoTexto(visita, tipo, now),
      url: "/admin/agenda"
    }).catch(() => null);
    // Si el envío falló por un error, se quita la marca para reintentarlo en la siguiente ronda.
    if (!result) await supabase.from("push_avisos").delete().eq("visita_id", visita.id).eq("tipo", tipo);
    total += result?.sent ?? 0;
  }

  return NextResponse.json({ enviados: total }, { headers: noStore });
}
