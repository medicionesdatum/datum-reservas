import { NextResponse } from "next/server";
import { isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { consumeRateLimit } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "no-store" };

// Caja aproximada de Madrid capital (oeste, norte, este, sur) para priorizar resultados.
const MADRID_VIEWBOX = "-3.95,40.66,-3.45,40.30";

/**
 * Convierte una dirección en coordenadas con el buscador de OpenStreetMap (Nominatim).
 * Solo para administradores. La dirección escrita se envía a ese servicio externo.
 */
export async function GET(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }

  const limit = consumeRateLimit(request, { scope: "admin-geocode", limit: 40, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Demasiadas búsquedas. Espera un momento." }, { status: 429, headers: noStore });
  }

  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length < 4 || query.length > 200) {
    return NextResponse.json({ error: "Escribe una dirección (calle y número)." }, { status: 400, headers: noStore });
  }

  const params = new URLSearchParams({
    q: /madrid/i.test(query) ? query : `${query}, Madrid`,
    format: "jsonv2",
    limit: "1",
    countrycodes: "es",
    viewbox: MADRID_VIEWBOX
  });

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { "User-Agent": "datum-mediciones-admin/1.0", "Accept-Language": "es" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const results = (await response.json()) as { lat: string; lon: string; display_name: string }[];
    const first = results[0];
    if (!first) {
      return NextResponse.json({ error: "No se encontró esa dirección." }, { status: 404, headers: noStore });
    }
    return NextResponse.json(
      { lat: Number(first.lat), lon: Number(first.lon), label: first.display_name },
      { headers: noStore }
    );
  } catch {
    return NextResponse.json(
      { error: "No se pudo buscar la dirección. Inténtalo de nuevo." },
      { status: 502, headers: noStore }
    );
  }
}
