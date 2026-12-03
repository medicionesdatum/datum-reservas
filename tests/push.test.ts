import { describe, expect, it } from "vitest";
import { getVapidKeys, isAllowedEndpoint } from "@/lib/push";
import type { getSupabaseAdmin } from "@/lib/supabase";

type Supabase = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

/** Base de datos de mentira que guarda push_config en memoria. */
function fakeSupabase() {
  const rows = new Map<string, string>();
  const client = {
    from: () => ({
      select: () => ({
        eq: (_column: string, clave: string) => ({
          maybeSingle: async () => ({ data: rows.has(clave) ? { valor: rows.get(clave) } : null })
        })
      }),
      upsert: async (row: { clave: string; valor: string }, options?: { ignoreDuplicates?: boolean }) => {
        if (!(options?.ignoreDuplicates && rows.has(row.clave))) rows.set(row.clave, row.valor);
        return { error: null };
      }
    })
  };
  return { client: client as unknown as Supabase, rows };
}

describe("isAllowedEndpoint", () => {
  it("acepta los servicios de avisos de los navegadores", () => {
    expect(isAllowedEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isAllowedEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(true);
  });

  it("rechaza direcciones propias, internas o sin https", () => {
    expect(isAllowedEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false);
    expect(isAllowedEndpoint("https://fcm.googleapis.com.evil.com/abc")).toBe(false);
    expect(isAllowedEndpoint("https://localhost/abc")).toBe(false);
    expect(isAllowedEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedEndpoint("no es una url")).toBe(false);
  });
});

describe("getVapidKeys", () => {
  it("crea las claves la primera vez y reutiliza las mismas después", async () => {
    const { client, rows } = fakeSupabase();
    const first = await getVapidKeys(client);
    expect(first.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    expect(first.privateKey).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(rows.size).toBe(1);

    const second = await getVapidKeys(client);
    expect(second).toEqual(first);
  });
});
