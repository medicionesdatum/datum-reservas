import { NextResponse } from "next/server";
import { isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { geocodeAddress } from "@/lib/geocode";
import { consumeRateLimit } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "no-store" };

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

  try {
    const found = await geocodeAddress(query);
    if (!found) {
      return NextResponse.json({ error: "No se encontró esa dirección." }, { status: 404, headers: noStore });
    }
    return NextResponse.json(found, { headers: noStore });
  } catch {
    return NextResponse.json(
      { error: "No se pudo buscar la dirección. Inténtalo de nuevo." },
      { status: 502, headers: noStore }
    );
  }
}
