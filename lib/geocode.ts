// Caja aproximada de Madrid capital (oeste, norte, este, sur) para priorizar resultados.
const MADRID_VIEWBOX = "-3.95,40.66,-3.45,40.30";

const PREFIXES: Record<string, string> = {
  cl: "Calle",
  c: "Calle",
  av: "Avenida",
  avda: "Avenida",
  pza: "Plaza",
  pz: "Plaza",
  pl: "Plaza",
  po: "Paseo",
  ps: "Paseo",
  ctra: "Carretera",
  tr: "Travesía",
  trva: "Travesía",
  gta: "Glorieta",
  rda: "Ronda",
  cam: "Camino"
};

const NOT_A_TOWN = /^(acceso|l-?\d|local|gratis|camping|piso|bajo|nave|km|eroski|terraza|planta|portal|escalera|patio)/i;

/**
 * "CL Tomas Breton nº18" → calle "Calle Tomas Breton 18".
 * El municipio se toma de un paréntesis "(Getafe)" o de ", Getafe" tras el número; sin él se asume Madrid capital.
 */
export function parseAddress(raw: string) {
  let town: string | null = null;
  for (const group of raw.matchAll(/\(([^)]*)\)/g)) {
    const candidate = group[1].trim();
    if (candidate.length >= 3 && !NOT_A_TOWN.test(candidate)) {
      town = candidate;
      break;
    }
  }
  let text = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  text = text.replace(/^(\S+?)\.?\s/, (match, word: string) => {
    const full = PREFIXES[word.toLowerCase()];
    return full ? `${full} ` : match;
  });
  text = text.replace(/\s+n[ºo°.]?\s*(?=\d)/gi, " ");
  const withNumber = text.match(/^(.*?\s\d{1,4})(?:\s*[-/]\s*\d+)?(?:\b|$)/);
  if (withNumber) {
    const rest = text.slice(withNumber[0].length);
    const after = rest.match(/^\s*,\s*([A-Za-zÁÉÍÓÚÑáéíóúñ][^,]*)$/);
    if (!town && after && after[1].trim().length >= 3 && !NOT_A_TOWN.test(after[1].trim())) town = after[1].trim();
    text = withNumber[1];
  }
  return { street: text.replace(/\s+/g, " ").trim(), town };
}

/** Solo la calle y el número, sin municipio. */
export function normalizeAddress(raw: string) {
  return parseAddress(raw).street;
}

export type GeocodeResult = { lat: number; lon: number; label: string };

/**
 * Convierte una dirección en coordenadas con Nominatim (OpenStreetMap).
 * Devuelve null si no existe; lanza error si el servicio no responde.
 * La dirección se envía a ese servicio externo.
 */
export async function geocodeAddress(query: string, options: { normalize?: boolean } = {}): Promise<GeocodeResult | null> {
  const parsed = options.normalize ? parseAddress(query) : { street: query.trim(), town: null };
  const params = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "es" });
  if (parsed.town) {
    // Municipio indicado: se busca ahí, esté donde esté.
    params.set("q", `${parsed.street}, ${parsed.town}`);
  } else {
    params.set("q", /madrid/i.test(parsed.street) ? parsed.street : `${parsed.street}, Madrid`);
    params.set("viewbox", MADRID_VIEWBOX);
    if (options.normalize) params.set("bounded", "1");
  }
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { "User-Agent": "datum-mediciones-admin/1.0", "Accept-Language": "es" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const results = (await response.json()) as { lat: string; lon: string; display_name: string }[];
  const first = results[0];
  return first ? { lat: Number(first.lat), lon: Number(first.lon), label: first.display_name } : null;
}

/** Coordenadas de una dirección para el mapa; si no se encuentra o el servicio falla, queda sin punto. */
export async function coordinatesFor(direccion: string): Promise<{ lat: number | null; lon: number | null }> {
  if (direccion.length < 4) return { lat: null, lon: null };
  try {
    const found = await geocodeAddress(direccion, { normalize: true });
    return found ? { lat: found.lat, lon: found.lon } : { lat: null, lon: null };
  } catch {
    return { lat: null, lon: null };
  }
}

/**
 * Punto nuevo cuando se edita la dirección. Si se colocó el punto a mano (`manual`) no se busca nada;
 * si la dirección no se encuentra, el punto anterior se conserva y se avisa.
 */
export async function coordinatesForEdit(direccion: unknown, manual: boolean) {
  const none = { coords: {} as { lat?: number; lon?: number }, aviso: null as string | null };
  if (manual || typeof direccion !== "string" || !direccion.trim()) return none;
  const found = await coordinatesFor(direccion);
  if (found.lat !== null && found.lon !== null) return { coords: found, aviso: null as string | null };
  return {
    coords: none.coords,
    aviso: "No se encontró la nueva dirección en el mapa: el punto se queda donde estaba. Puedes colocarlo a mano."
  };
}
