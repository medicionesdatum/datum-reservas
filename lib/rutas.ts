import { distanceMeters, type Inmobiliaria } from "@/lib/inmobiliarias";

/** Ritmo andando: 4,5 km/h = 75 m por minuto. */
export const METROS_POR_MINUTO = 75;
/** La calle no es una línea recta: se alarga la distancia en línea recta un 30 %. */
export const FACTOR_RODEO = 1.3;
/** Lo que se tarda en entrar, saludar y dejar el folleto. */
export const MINUTOS_POR_PARADA = 5;
export const MINUTOS_RUTA = 60;
/** Google Maps admite origen + destino + 8 paradas intermedias en el enlace. */
export const MAX_PARADAS = 10;
export const SIN_DISTRITO = "Sin distrito";

export type RutaItem = Pick<Inmobiliaria, "id" | "nombre" | "direccion" | "distrito" | "lat" | "lon">;

export type Ruta<T extends RutaItem = RutaItem> = {
  /** Número dentro de su distrito (empieza en 1). */
  numero: number;
  distrito: string;
  paradas: T[];
  /** Metros andando (ya con el rodeo de las calles). */
  metros: number;
  /** Minutos totales: andar + paradas. */
  minutos: number;
};

function metrosAndando(a: RutaItem, b: RutaItem) {
  return distanceMeters(a.lat, a.lon, b.lat, b.lon) * FACTOR_RODEO;
}

export function minutosDe(metros: number, paradas: number) {
  return Math.round(metros / METROS_POR_MINUTO + paradas * MINUTOS_POR_PARADA);
}

/** Parte las agencias de UN distrito en rutas de ~1 hora, siempre al vecino más cercano. */
export function planificarDistrito<T extends RutaItem>(
  distrito: string,
  agencias: T[],
  limiteMinutos = MINUTOS_RUTA
): Ruta<T>[] {
  const restantes = [...agencias];
  const rutas: Ruta<T>[] = [];

  while (restantes.length > 0) {
    // Se empieza por el punto más alejado del centro de lo que queda: así no se dejan agencias sueltas por los bordes.
    const cLat = restantes.reduce((sum, item) => sum + item.lat, 0) / restantes.length;
    const cLon = restantes.reduce((sum, item) => sum + item.lon, 0) / restantes.length;
    let inicio = 0;
    let lejos = -1;
    restantes.forEach((item, index) => {
      const d = distanceMeters(cLat, cLon, item.lat, item.lon);
      if (d > lejos) {
        lejos = d;
        inicio = index;
      }
    });

    const paradas: T[] = [restantes.splice(inicio, 1)[0]];
    let metros = 0;
    while (restantes.length > 0 && paradas.length < MAX_PARADAS) {
      const ultima = paradas[paradas.length - 1];
      let mejor = 0;
      let mejorMetros = Infinity;
      restantes.forEach((item, index) => {
        const m = metrosAndando(ultima, item);
        if (m < mejorMetros) {
          mejorMetros = m;
          mejor = index;
        }
      });
      if (minutosDe(metros + mejorMetros, paradas.length + 1) > limiteMinutos) break;
      metros += mejorMetros;
      paradas.push(restantes.splice(mejor, 1)[0]);
    }

    rutas.push({ numero: rutas.length + 1, distrito, paradas, metros: Math.round(metros), minutos: minutosDe(metros, paradas.length) });
  }
  return rutas;
}

/** Rutas de las agencias aún sin visitar, agrupadas por distrito (en orden alfabético). */
export function planificarRutas<T extends RutaItem & Pick<Inmobiliaria, "visitada">>(
  items: T[],
  distrito = "",
  limiteMinutos = MINUTOS_RUTA
): Ruta<T>[] {
  const grupos = new Map<string, T[]>();
  for (const item of items) {
    if (item.visitada) continue;
    const nombre = item.distrito?.trim() || SIN_DISTRITO;
    if (distrito && nombre !== distrito) continue;
    grupos.set(nombre, [...(grupos.get(nombre) ?? []), item]);
  }
  return [...grupos.keys()]
    .sort((a, b) => a.localeCompare(b, "es"))
    .flatMap((nombre) => planificarDistrito(nombre, grupos.get(nombre) ?? [], limiteMinutos));
}

/** Enlace de Google Maps a pie, con las paradas en el orden de la ruta. */
export function enlaceGoogleMaps(paradas: Pick<RutaItem, "lat" | "lon">[]) {
  if (paradas.length === 0) return "";
  const punto = (p: Pick<RutaItem, "lat" | "lon">) => `${p.lat},${p.lon}`;
  const params = new URLSearchParams({ api: "1", travelmode: "walking", origin: punto(paradas[0]), destination: punto(paradas[paradas.length - 1]) });
  const medio = paradas.slice(1, -1).slice(0, MAX_PARADAS - 2);
  if (medio.length > 0) params.set("waypoints", medio.map(punto).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
