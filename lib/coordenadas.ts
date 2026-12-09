/**
 * Punto del mapa que llega en una petición (lat y lon juntos). Sirve para colocar a mano una medición
 * o una visita cuando el buscador de direcciones la deja en otro sitio.
 */
export function readCoords(input: Record<string, unknown>): { value?: { lat: number; lon: number }; error?: string } {
  if (!("lat" in input) && !("lon" in input)) return {};
  const { lat, lon } = input;
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return { error: "El punto del mapa no es válido." };
  }
  return { value: { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 } };
}
