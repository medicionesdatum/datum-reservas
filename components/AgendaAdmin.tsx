"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import PushAvisos from "@/components/PushAvisos";
import { services } from "@/lib/pricing";
import { ESTADOS_VISITA, ESTADO_VISITA_LABELS, TECNICOS_VISITA, tecnicoEstilo, type EstadoVisita, type Visita } from "@/lib/visitas";

type Status = "loading" | "ready" | "unauthorized" | "error";

type WebReservation = {
  id: string;
  customer_name: string;
  phone: string;
  full_address: string;
  service_id: string;
  visit_date: string;
  visit_time: string;
  operational_status: string;
};

type Entry =
  | { kind: "reserva"; id: string; fecha: string; hora: string; reserva: WebReservation }
  | { kind: "ocupada"; id: string; fecha: string; hora: string }
  | { kind: "visita"; id: string; fecha: string; hora: string; visita: Visita };

const INACTIVE = ["cancelado", "reprogramado", "pago_caducado"];

const field =
  "mt-1 block w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-sm text-white outline-none [color-scheme:dark] placeholder:text-slate-500 focus:border-datum-cyan";

function todayLocal() {
  return new Date().toLocaleDateString("sv-SE");
}

function dayLabel(date: string, today: string) {
  const diff = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  const base = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`));
  if (diff === 0) return `Hoy · ${base}`;
  if (diff === 1) return `Mañana · ${base}`;
  return base;
}

export default function AgendaAdmin() {
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [reservas, setReservas] = useState<WebReservation[]>([]);
  const [ocupadas, setOcupadas] = useState<{ fecha: string; hora: string }[]>([]);
  const [rol, setRol] = useState<"admin" | "equipo">("admin");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [formFor, setFormFor] = useState<Visita | "nueva" | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [today] = useState(todayLocal);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      // Las dos peticiones salen a la vez; las reservas completas solo las acepta el propietario.
      const reservasRequest = fetch("/api/admin/reservations", { cache: "no-store" }).catch(() => null);
      const visitasResponse = await fetch("/api/admin/visitas", { cache: "no-store" });
      if (visitasResponse.status === 401) {
        setStatus("unauthorized");
        return;
      }
      const visitasPayload = await visitasResponse.json();
      if (!visitasResponse.ok) {
        setMessage(visitasPayload.error ?? "No se pudieron cargar las visitas.");
        setStatus("error");
        return;
      }
      // Los datos de las reservas web son solo del propietario; el equipo ve únicamente las horas ocupadas.
      const owner = visitasPayload.rol === "admin";
      const reservasResponse = owner ? await reservasRequest : null;
      const reservasPayload = reservasResponse?.ok ? await reservasResponse.json() : { reservations: [] };
      setRol(owner ? "admin" : "equipo");
      setEmail(visitasPayload.email ?? "");
      setVisitas(visitasPayload.visitas ?? []);
      setOcupadas(owner ? [] : (visitasPayload.ocupadas ?? []));
      setReservas(reservasPayload.reservations ?? []);
      setStatus("ready");
    } catch {
      setMessage("No se pudo conectar. Inténtalo de nuevo.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // Carga inicial de datos desde la API protegida.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function request(url: string, method: string, body?: unknown) {
    setMessage("");
    setNotice("");
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload.error ?? "No se pudo guardar.");
      return null;
    }
    if (payload.aviso) setNotice(payload.aviso);
    return payload;
  }

  async function saveVisita(datos: Record<string, unknown>, existing: Visita | null) {
    const payload = existing
      ? await request(`/api/admin/visitas?id=${existing.id}`, "PATCH", datos)
      : await request("/api/admin/visitas", "POST", datos);
    if (!payload) return false;
    const saved = payload.visita as Visita;
    setVisitas((current) => (existing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
    setFormFor(null);
    return true;
  }

  async function changeEstado(visita: Visita, estado: EstadoVisita) {
    const payload = await request(`/api/admin/visitas?id=${visita.id}`, "PATCH", { estado });
    if (payload) setVisitas((current) => current.map((item) => (item.id === visita.id ? (payload.visita as Visita) : item)));
  }

  async function remove(visita: Visita) {
    if (!window.confirm(`¿Borrar la visita de ${visita.cliente}? No se puede deshacer.`)) return;
    const payload = await request(`/api/admin/visitas?id=${visita.id}`, "DELETE");
    if (payload) setVisitas((current) => current.filter((item) => item.id !== visita.id));
  }

  const days = useMemo(() => {
    const entries: Entry[] = [
      ...visitas.map((visita): Entry => ({ kind: "visita", id: visita.id, fecha: visita.fecha, hora: visita.hora, visita })),
      ...reservas
        .filter((reserva) => !INACTIVE.includes(reserva.operational_status))
        .map((reserva): Entry => ({ kind: "reserva", id: reserva.id, fecha: reserva.visit_date, hora: reserva.visit_time, reserva })),
      ...ocupadas.map((item, index): Entry => ({ kind: "ocupada", id: `${item.fecha}-${item.hora}-${index}`, fecha: item.fecha, hora: item.hora }))
    ].filter((entry) => (showPast ? entry.fecha < today : entry.fecha >= today));
    entries.sort((a, b) => (showPast ? -1 : 1) * `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
    const grouped = new Map<string, Entry[]>();
    for (const entry of entries) grouped.set(entry.fecha, [...(grouped.get(entry.fecha) ?? []), entry]);
    return Array.from(grouped.entries());
  }, [visitas, reservas, ocupadas, showPast, today]);

  if (status === "loading") return <Shell><p className="p-6 text-slate-300">Cargando agenda…</p></Shell>;
  if (status === "unauthorized") {
    return (
      <Shell>
        <div className="p-6">
          <p className="text-slate-200">Necesitas iniciar sesión.</p>
          <Link className="mt-3 inline-block text-datum-cyan" href="/admin">Ir al acceso</Link>
          <p className="mt-2 text-xs text-slate-400">Después vuelve a esta página.</p>
        </div>
      </Shell>
    );
  }
  if (status === "error") {
    return (
      <Shell>
        <div className="p-6">
          <p className="text-red-200">{message || "No se pudo cargar la agenda."}</p>
          <button className="mt-3 rounded border border-datum-line px-4 py-2 text-sm hover:border-datum-cyan" onClick={() => void load()} type="button">Reintentar</button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell rol={rol}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <button className="rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink" onClick={() => setFormFor("nueva")} type="button">+ Nueva visita</button>
            <button className="text-sm text-slate-300 hover:text-datum-cyan" onClick={() => setShowPast((value) => !value)} type="button">
              {showPast ? "Ver próximas" : "Ver pasadas"}
            </button>
            <p className="flex items-center gap-3 text-xs text-slate-400">
              <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-datum-cyan" />Reserva web</span>
              <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-fuchsia-400" />Visita apuntada</span>
            </p>
          </div>
          <PushAvisos />
          {message ? <p className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{message}</p> : null}
          {notice ? <p className="rounded bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="status">{notice}</p> : null}

          {formFor ? (
            <VisitaForm
              existing={formFor === "nueva" ? null : formFor}
              key={formFor === "nueva" ? "nueva" : formFor.id}
              onCancel={() => setFormFor(null)}
              onSave={saveVisita}
              today={today}
            />
          ) : null}

          {days.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">{showPast ? "No hay visitas pasadas." : "No hay visitas próximas. Pulsa «Nueva visita» para apuntar una."}</p>
          ) : null}

          {days.map(([date, entries]) => (
            <section key={date}>
              <h2 className="sticky top-0 z-10 bg-[#07111e] py-2 text-sm font-semibold capitalize text-slate-300">{dayLabel(date, today)}</h2>
              <ul className="space-y-2">
                {entries.map((entry) =>
                  entry.kind === "ocupada" ? (
                    <li className="rounded border border-datum-cyan/30 bg-datum-cyan/10 p-3" key={`o-${entry.id}`}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-datum-cyan">Reserva web · {entry.hora}</p>
                      <p className="mt-1 text-sm text-slate-300">Máquina ocupada</p>
                    </li>
                  ) : entry.kind === "reserva" ? (
                    <li className="rounded border border-datum-cyan/30 bg-datum-cyan/10 p-3" key={`r-${entry.id}`}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-datum-cyan">Reserva web · {entry.hora}</p>
                      <p className="mt-1 font-semibold text-white">{entry.reserva.customer_name}</p>
                      <p className="text-sm text-slate-300">{entry.reserva.full_address}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {services[entry.reserva.service_id as keyof typeof services]?.shortName ?? entry.reserva.service_id}
                        {entry.reserva.phone ? <> · <a className="text-datum-cyan" href={`tel:${entry.reserva.phone}`}>{entry.reserva.phone}</a></> : null}
                      </p>
                    </li>
                  ) : (
                    <li className={`rounded border p-3 ${entry.visita.estado === "cancelada" ? "border-datum-line bg-white/[0.02] opacity-60" : "border-fuchsia-400/30 bg-fuchsia-400/10"}`} key={`v-${entry.id}`}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-fuchsia-300">
                        Visita · {entry.visita.hora}{entry.visita.hora_fin ? `–${entry.visita.hora_fin}` : ""}
                        {entry.visita.estado !== "programada" ? ` · ${ESTADO_VISITA_LABELS[entry.visita.estado]}` : ""}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-white">
                        {entry.visita.cliente}
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${tecnicoEstilo(entry.visita.tecnico).badge}`}>
                          Lleva: {entry.visita.tecnico ?? "sin asignar"}
                        </span>
                      </p>
                      {entry.visita.direccion ? <p className="text-sm text-slate-300">{entry.visita.direccion}</p> : null}
                      <p className="mt-1 text-xs text-slate-400">
                        {entry.visita.notas}
                        {entry.visita.telefono ? <>{entry.visita.notas ? " · " : ""}<a className="text-datum-cyan" href={`tel:${entry.visita.telefono}`}>{entry.visita.telefono}</a></> : null}
                      </p>
                      {rol === "admin" || entry.visita.creado_por === email ? (
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
                        <button className="text-datum-cyan" onClick={() => setFormFor(entry.visita)} type="button">Editar</button>
                        <select aria-label="Estado de la visita" className="rounded border border-datum-line bg-[#07111e] px-2 py-1 text-white [color-scheme:dark]" onChange={(event) => void changeEstado(entry.visita, event.target.value as EstadoVisita)} value={entry.visita.estado}>
                          {ESTADOS_VISITA.map((estado) => <option key={estado} value={estado}>{ESTADO_VISITA_LABELS[estado]}</option>)}
                        </select>
                        <button className="text-red-300 hover:text-red-200" onClick={() => void remove(entry.visita)} type="button">Borrar</button>
                      </div>
                      ) : null}
                    </li>
                  )
                )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}

function VisitaForm({
  existing,
  onSave,
  onCancel,
  today
}: {
  existing: Visita | null;
  onSave: (datos: Record<string, unknown>, existing: Visita | null) => Promise<boolean>;
  onCancel: () => void;
  today: string;
}) {
  const [cliente, setCliente] = useState(existing?.cliente ?? "");
  const [telefono, setTelefono] = useState(existing?.telefono ?? "");
  const [direccion, setDireccion] = useState(existing?.direccion ?? "");
  const [fecha, setFecha] = useState(existing?.fecha ?? today);
  const [hora, setHora] = useState(existing?.hora ?? "10:00");
  const [horaFin, setHoraFin] = useState(existing?.hora_fin ?? "");
  const [tecnico, setTecnico] = useState(existing?.tecnico ?? "");
  const [notas, setNotas] = useState(existing?.notas ?? "");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="space-y-3 rounded border border-datum-line bg-[#091827] p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        await onSave({ cliente, telefono, direccion, fecha, hora, horaFin, tecnico, notas }, existing);
        setSaving(false);
      }}
    >
      <p className="font-semibold text-white">{existing ? "Editar visita" : "Nueva visita"}</p>
      <label className="block text-sm">
        <span className="text-slate-400">Cliente</span>
        <input className={field} maxLength={120} onChange={(event) => setCliente(event.target.value)} required value={cliente} />
      </label>
      <label className="block text-sm">
        <span className="text-slate-400">Dirección</span>
        <input className={field} maxLength={200} onChange={(event) => setDireccion(event.target.value)} value={direccion} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="col-span-3 block text-sm sm:col-span-1">
          <span className="text-slate-400">Fecha</span>
          <input className={field} onChange={(event) => setFecha(event.target.value)} required type="date" value={fecha} />
        </label>
        <label className="col-span-3 block text-sm sm:col-span-1">
          <span className="text-slate-400">Hora</span>
          <input className={field} onChange={(event) => setHora(event.target.value)} required type="time" value={hora} />
        </label>
        <label className="col-span-3 block text-sm sm:col-span-1">
          <span className="text-slate-400">Hora fin (opcional)</span>
          <input className={field} onChange={(event) => setHoraFin(event.target.value)} type="time" value={horaFin} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          <span className="text-slate-400">Teléfono</span>
          <input className={field} inputMode="tel" maxLength={40} onChange={(event) => setTelefono(event.target.value)} value={telefono} />
        </label>
        <label className="block text-sm">
          <span className="text-slate-400">¿Quién la lleva?</span>
          <select className={field} onChange={(event) => setTecnico(event.target.value)} required value={tecnico}>
            <option value="">Elige quién…</option>
            {TECNICOS_VISITA.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm">
        <span className="text-slate-400">Notas</span>
        <textarea className={field} maxLength={1000} onChange={(event) => setNotas(event.target.value)} rows={2} value={notas} />
      </label>
      <div className="flex items-center gap-3">
        <button className="rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink disabled:opacity-60" disabled={saving} type="submit">
          {saving ? "Guardando…" : existing ? "Guardar cambios" : "Apuntar visita"}
        </button>
        <button className="text-sm text-slate-300 hover:text-white" onClick={onCancel} type="button">Cancelar</button>
      </div>
    </form>
  );
}

function Shell({ children, rol = "admin" }: { children: React.ReactNode; rol?: "admin" | "equipo" }) {
  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/admin";
  }

  return (
    <div className="flex h-dvh flex-col bg-[#07111e] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-datum-line bg-[#091827] px-4 py-3">
        <p className="text-lg font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span> <span className="text-sm font-normal tracking-normal text-slate-300">Agenda</span></p>
        <nav className="flex items-center gap-4 text-xs">
          <Link className="text-slate-300 hover:text-datum-cyan" href="/admin/inmobiliarias">Inmobiliarias</Link>
          <Link className="text-slate-300 hover:text-datum-cyan" href="/admin/mediciones">Mediciones</Link>
          {rol === "equipo" ? (
            <button className="text-slate-300 hover:text-datum-cyan" onClick={logout} type="button">Cerrar sesión</button>
          ) : (
            <Link className="text-slate-300 hover:text-datum-cyan" href="/admin">← Panel</Link>
          )}
        </nav>
      </header>
      {children}
    </div>
  );
}
