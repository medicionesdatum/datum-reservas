import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { getSupabaseAdmin } from "@/lib/supabase";
import { site } from "@/lib/site-content";

type Supabase = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

export type PushPayload = { title: string; body: string; url?: string };

/** Solo se aceptan los servicios de avisos de los navegadores: el servidor llama a esa dirección. */
const PUSH_HOSTS = /(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com)$/;

export function isAllowedEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && PUSH_HOSTS.test(url.hostname) && endpoint.length <= 1000;
  } catch {
    return false;
  }
}

async function readConfig(supabase: Supabase, clave: string) {
  const { data } = await supabase.from("push_config").select("valor").eq("clave", clave).maybeSingle();
  return (data?.valor as string | undefined) ?? null;
}

/**
 * Claves VAPID de la web. Se crean la primera vez que hacen falta y se guardan en la base de datos
 * (solo accesible con la clave de servicio), así no hay que configurar nada en Vercel.
 */
export async function getVapidKeys(supabase: Supabase): Promise<{ publicKey: string; privateKey: string }> {
  const parse = (value: string | null) => {
    try {
      const keys = value ? JSON.parse(value) : null;
      return keys?.publicKey && keys?.privateKey ? (keys as { publicKey: string; privateKey: string }) : null;
    } catch {
      return null;
    }
  };

  const existing = parse(await readConfig(supabase, "vapid"));
  if (existing) return existing;

  // Las dos claves van juntas en una sola fila. Si dos peticiones llegan a la vez, gana la primera
  // y la otra lee las suyas.
  await supabase
    .from("push_config")
    .upsert({ clave: "vapid", valor: JSON.stringify(generateVAPIDKeys()) }, { onConflict: "clave", ignoreDuplicates: true });
  const saved = parse(await readConfig(supabase, "vapid"));
  if (!saved) throw new Error("No se pudieron guardar las claves de avisos.");
  return saved;
}

export async function getCronSecret(supabase: Supabase) {
  return readConfig(supabase, "cron_secret");
}

/**
 * Envía un aviso a todos los dispositivos de esos correos (o de todos si `emails` es null).
 * Quita los dispositivos que ya no existen. Devuelve cuántos se enviaron y cuántos fallaron.
 */
export async function sendPush(supabase: Supabase, emails: string[] | null, payload: PushPayload) {
  const { publicKey, privateKey } = await getVapidKeys(supabase);
  setVapidDetails(`mailto:${site.email}`, publicKey, privateKey);

  let query = supabase.from("push_suscripciones").select("id,endpoint,p256dh,auth");
  if (emails) query = query.in("email", emails);
  const { data } = await query.limit(500);
  const subscriptions = data ?? [];

  const body = JSON.stringify({ title: payload.title, body: payload.body, url: payload.url ?? "/admin/agenda" });
  let sent = 0;
  let failed = 0;
  const gone: string[] = [];

  await Promise.all(
    subscriptions.map(async (item) => {
      try {
        await sendNotification(
          { endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } },
          body,
          { TTL: 60 * 60 }
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(item.id);
      }
    })
  );

  if (gone.length > 0) await supabase.from("push_suscripciones").delete().in("id", gone);
  return { sent, failed, devices: subscriptions.length };
}
