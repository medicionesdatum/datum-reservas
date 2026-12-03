const MADRID = "Europe/Madrid";
const HOUR = 60 * 60 * 1000;

export type TipoAviso = "1d" | "1h";

export type VisitaAviso = {
  id: string;
  cliente: string;
  direccion: string;
  fecha: string;
  hora: string;
  created_at: string;
  tecnico?: string | null;
};

/** Diferencia en minutos entre la hora de Madrid y UTC en un instante dado (60 en invierno, 120 en verano). */
function madridOffsetMinutes(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MADRID,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Instante real de una visita apuntada con la fecha y hora que se ven en Madrid. */
export function visitaInstant(fecha: string, hora: string) {
  const [year, month, day] = fecha.split("-").map(Number);
  const [hours, minutes] = hora.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hours, minutes);
  const first = madridOffsetMinutes(new Date(guess));
  let instant = guess - first * 60000;
  const second = madridOffsetMinutes(new Date(instant));
  if (second !== first) instant = guess - second * 60000;
  return new Date(instant);
}

/** Fecha de hoy en Madrid, "AAAA-MM-DD". */
export function madridDate(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: MADRID }).format(date);
}

/**
 * Avisos que toca enviar ahora y todavía no se enviaron.
 * - "1d": desde 24 h antes y hasta 2 h antes (así aguanta un fallo del programador, pero no avisa de "mañana" tarde).
 * - "1h": desde 1 h antes y hasta la hora de la visita.
 * Una visita apuntada con menos antelación que el aviso no lo recibe: ya lo sabes, la acabas de apuntar.
 */
export function avisosPendientes(visitas: VisitaAviso[], now: Date, yaEnviados: Set<string>) {
  const due: { visita: VisitaAviso; tipo: TipoAviso }[] = [];
  for (const visita of visitas) {
    const start = visitaInstant(visita.fecha, visita.hora).getTime();
    const created = new Date(visita.created_at).getTime();
    const time = now.getTime();

    if (!yaEnviados.has(`${visita.id}:1d`) && time >= start - 24 * HOUR && time < start - 2 * HOUR && created < start - 24 * HOUR) {
      due.push({ visita, tipo: "1d" });
    }
    if (!yaEnviados.has(`${visita.id}:1h`) && time >= start - HOUR && time < start && created < start - HOUR) {
      due.push({ visita, tipo: "1h" });
    }
  }
  return due;
}

/** Texto del aviso. El de "1 día antes" dice Mañana u Hoy según el día real en Madrid en el momento de enviarlo. */
export function avisoTexto(visita: VisitaAviso, tipo: TipoAviso, now: Date) {
  const lugar = visita.direccion ? ` · ${visita.direccion}` : "";
  // Los avisos llegan a todo el equipo: se indica quién lleva la visita.
  const quien = visita.tecnico ? ` · ${visita.tecnico}` : "";
  const body = `${visita.cliente}${lugar}${quien}`;
  if (tipo === "1h") return { title: `Visita en 1 hora (${visita.hora})`, body };
  const dia = madridDate(now) === visita.fecha ? "Hoy" : "Mañana";
  return { title: `${dia} a las ${visita.hora}`, body };
}
