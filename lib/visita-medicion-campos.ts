import type { EstadoMedicion } from "@/lib/mediciones";
import { TECNICOS_VISITA, type EstadoVisita } from "@/lib/visitas";

// Una visita de la agenda y su medición son el mismo trabajo: lo que se corrige en una se corrige en la otra.
// Estas funciones, puras, deciden qué campos de la otra mitad cambian a partir de lo que se acaba de editar
// (las claves de `cambios` son las de la base de datos, como las devuelven los analizadores de cada API).

type Cambios = Record<string, unknown>;

const tecnicos = TECNICOS_VISITA as readonly string[];

/**
 * Estado que debe tener la medición cuando cambia el estado de su visita, o null si no hay que tocarla.
 * Programada = pendiente de medir; realizada = medida, faltan los planos; cancelada = cancelada.
 * Una medición que ya avanzó más (planos hechos) no retrocede por un cambio en la visita.
 */
export function estadoMedicionParaVisita(visita: EstadoVisita, medicion: EstadoMedicion): EstadoMedicion | null {
  if (visita === "realizada") {
    return medicion === "pendiente_medicion_planos" || medicion === "cancelado" ? "pendiente_planos" : null;
  }
  if (visita === "cancelada") {
    return medicion === "pendiente_medicion_planos" ? "cancelado" : null;
  }
  // programada: se reabre una visita cancelada o marcada como realizada por error.
  return medicion === "pendiente_planos" || medicion === "cancelado" ? "pendiente_medicion_planos" : null;
}

/** Estado de la visita que corresponde a un estado de la medición. */
export function estadoVisitaParaMedicion(medicion: EstadoMedicion): EstadoVisita {
  if (medicion === "pendiente_medicion_planos") return "programada";
  if (medicion === "cancelado") return "cancelada";
  return "realizada";
}

/** Técnico de la visita que corresponde a los responsables de la medición (solo Dani y Jonathan llevan visitas). */
export function tecnicoParaResponsables(responsables: string[], tecnicoActual: string | null): string | null {
  const posibles = responsables.filter((name) => tecnicos.includes(name));
  if (posibles.length === 0) return null;
  if (tecnicoActual && posibles.includes(tecnicoActual)) return tecnicoActual;
  return posibles[0];
}

/** Responsables de la medición tras cambiar el técnico de la visita: se respeta un reparto entre varios que ya lo incluya. */
export function responsablesParaTecnico(tecnico: string, responsablesActuales: string[]): string[] {
  return responsablesActuales.length > 1 && responsablesActuales.includes(tecnico) ? responsablesActuales : [tecnico];
}

function tocaUbicacion(cambios: Cambios) {
  return "direccion" in cambios || "lat" in cambios;
}

/** Campos de la medición que cambian cuando se edita su visita. */
export function cambiosParaMedicion(
  cambios: Cambios,
  visita: { lat: number | null; lon: number | null },
  medicion: { estado: EstadoMedicion; responsables: string[]; responsable_o: boolean }
): Cambios {
  const out: Cambios = {};
  if (typeof cambios.cliente === "string" && cambios.cliente) out.cliente = cambios.cliente;
  if (typeof cambios.direccion === "string") out.direccion = cambios.direccion;
  if (typeof cambios.fecha === "string") out.fecha_medicion = cambios.fecha;
  if (typeof cambios.tecnico === "string" && cambios.tecnico) {
    const responsables = responsablesParaTecnico(cambios.tecnico, medicion.responsables);
    out.responsables = responsables;
    if (responsables.length < 2) out.responsable_o = false;
  }
  if ("notas" in cambios) out.notas = typeof cambios.notas === "string" && cambios.notas ? cambios.notas.slice(0, 1000) : null;
  if (tocaUbicacion(cambios)) {
    out.lat = visita.lat;
    out.lon = visita.lon;
  }
  if (typeof cambios.estado === "string") {
    const estado = estadoMedicionParaVisita(cambios.estado as EstadoVisita, medicion.estado);
    if (estado) out.estado = estado;
  }
  return out;
}

/** Campos de la visita que cambian cuando se edita su medición. */
export function cambiosParaVisita(
  cambios: Cambios,
  medicion: { lat: number | null; lon: number | null; responsables: string[] },
  visita: { tecnico: string | null }
): Cambios {
  const out: Cambios = {};
  if (typeof cambios.cliente === "string" && cambios.cliente) out.cliente = cambios.cliente;
  if (typeof cambios.direccion === "string") out.direccion = cambios.direccion;
  if (typeof cambios.fecha_medicion === "string" && cambios.fecha_medicion) out.fecha = cambios.fecha_medicion;
  if (Array.isArray(cambios.responsables)) {
    const tecnico = tecnicoParaResponsables(medicion.responsables, visita.tecnico);
    if (tecnico && tecnico !== visita.tecnico) out.tecnico = tecnico;
  }
  if ("notas" in cambios) out.notas = typeof cambios.notas === "string" && cambios.notas ? cambios.notas.slice(0, 1000) : null;
  if (tocaUbicacion(cambios)) {
    out.lat = medicion.lat;
    out.lon = medicion.lon;
  }
  if (typeof cambios.estado === "string") out.estado = estadoVisitaParaMedicion(cambios.estado as EstadoMedicion);
  return out;
}
