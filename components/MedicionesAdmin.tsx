"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ESTADOS,
  ESTADO_LABELS,
  RESPONSABLES,
  formatNumero,
  isOverdue,
  isPending,
  type EstadoMedicion,
  type Medicion
} from "@/lib/mediciones";
import MedicionesStats from "@/components/MedicionesStats";

type Status = "loading" | "ready" | "unauthorized" | "error";
type Patch = Record<string, unknown>;

const rowTone: Record<EstadoMedicion, string> = {
  hecho: "bg-emerald-500/[0.07]",
  pendiente_planos: "bg-amber-500/[0.09]",
  pendiente_medicion_planos: "bg-rose-500/[0.09]",
  cancelado: "bg-slate-500/10 text-slate-400"
};

const inputClass =
  "w-full rounded border border-datum-line/60 bg-[#07111e] px-2 py-1.5 text-sm text-white outline-none [color-scheme:dark] placeholder:text-slate-500 hover:border-datum-line focus:border-datum-cyan md:border-transparent md:bg-transparent md:focus:bg-[#07111e]";

function todayLocal() {
  return new Date().toLocaleDateString("sv-SE");
}

export default function MedicionesAdmin() {
  const [items, setItems] = useState<Medicion[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<"pendientes" | "todas" | EstadoMedicion>("pendientes");
  const [who, setWho] = useState("");
  const [query, setQuery] = useState("");
  const [today] = useState(todayLocal);
  const [view, setView] = useState<"tabla" | "estadisticas">("tabla");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const response = await fetch("/api/admin/mediciones", { cache: "no-store" });
      if (response.status === 401) {
        setStatus("unauthorized");
        return;
      }
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "No se pudieron cargar las mediciones.");
        setStatus("error");
        return;
      }
      setItems(payload.mediciones ?? []);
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

  async function save(id: string, patch: Patch) {
    setMessage("");
    const response = await fetch(`/api/admin/mediciones?id=${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload.error ?? "No se pudo guardar el cambio.");
      return;
    }
    setItems((current) => current.map((item) => (item.id === id ? (payload.medicion as Medicion) : item)));
  }

  async function create() {
    setCreating(true);
    setMessage("");
    const response = await fetch("/api/admin/mediciones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const payload = await response.json().catch(() => ({}));
    setCreating(false);
    if (!response.ok) {
      setMessage(payload.error ?? "No se pudo crear la medición.");
      return;
    }
    setItems((current) => [payload.medicion as Medicion, ...current]);
    setFilter((current) => (current === "cancelado" || current === "hecho" ? "todas" : current));
  }

  const nextNumber = useMemo(() => Math.max(0, ...items.map((item) => item.numero)) + 1, [items]);
  const counts = useMemo(
    () => ({
      pendientes: items.filter((item) => isPending(item.estado)).length,
      vencidas: items.filter((item) => isOverdue(item, today)).length,
      hechas: items.filter((item) => item.estado === "hecho").length
    }),
    [items, today]
  );

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "pendientes" && !isPending(item.estado)) return false;
      if (filter !== "pendientes" && filter !== "todas" && item.estado !== filter) return false;
      if (who && !item.responsables.includes(who)) return false;
      if (text && !`${formatNumero(item)} ${item.cliente ?? ""} ${item.direccion} ${item.notas ?? ""}`.toLowerCase().includes(text)) return false;
      return true;
    });
  }, [items, filter, who, query]);

  const clientes = useMemo(
    () => Array.from(new Set(items.map((item) => item.cliente?.trim()).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b)),
    [items]
  );

  if (status === "loading") return <Shell><p className="p-6 text-slate-300">Cargando mediciones…</p></Shell>;

  if (status === "unauthorized") {
    return (
      <Shell>
        <div className="p-6">
          <p className="text-slate-200">Necesitas iniciar sesión para ver las mediciones.</p>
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
          <p className="text-red-200">{message || "No se pudieron cargar las mediciones."}</p>
          <button className="mt-3 rounded border border-datum-line px-4 py-2 text-sm hover:border-datum-cyan" onClick={() => void load()} type="button">Reintentar</button>
        </div>
      </Shell>
    );
  }

  if (view === "estadisticas") {
    return (
      <Shell>
        <Tabs onChange={setView} view={view} />
        <MedicionesStats items={items} />
      </Shell>
    );
  }

  return (
    <Shell>
      <Tabs onChange={setView} view={view} />
      <div className="flex flex-wrap items-center gap-2 border-b border-datum-line px-4 py-3 text-sm md:gap-3">
        <button className="rounded bg-datum-cyan px-4 py-2 font-semibold text-datum-ink disabled:opacity-50" disabled={creating} onClick={create} type="button">
          {creating ? "Creando…" : `+ Nueva medición (${String(nextNumber).padStart(3, "0")})`}
        </button>
        <select aria-label="Filtrar por estado" className="min-w-0 flex-1 rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white [color-scheme:dark] md:flex-none" onChange={(event) => setFilter(event.target.value as typeof filter)} value={filter}>
          <option value="pendientes">Pendientes</option>
          <option value="todas">Todas</option>
          {ESTADOS.map((estado) => <option key={estado} value={estado}>{ESTADO_LABELS[estado]}</option>)}
        </select>
        <select aria-label="Filtrar por responsable" className="min-w-0 flex-1 rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white [color-scheme:dark] md:flex-none" onChange={(event) => setWho(event.target.value)} value={who}>
          <option value="">Todos los responsables</option>
          {RESPONSABLES.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <input aria-label="Buscar" className="w-full min-w-48 flex-1 rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white outline-none placeholder:text-slate-500 focus:border-datum-cyan" onChange={(event) => setQuery(event.target.value)} placeholder="Buscar número, cliente, dirección o nota" value={query} />
        <p className="text-xs text-slate-400">
          {counts.pendientes} pendientes · <span className={counts.vencidas ? "font-semibold text-red-300" : ""}>{counts.vencidas} con entrega vencida</span> · {counts.hechas} hechas
        </p>
      </div>
      {message ? <p className="border-b border-datum-line bg-red-500/10 px-4 py-2 text-sm text-red-200" role="alert">{message}</p> : null}

      <div className="min-h-0 flex-1 overflow-auto">
        <datalist id="clientes-mediciones">
          {clientes.map((name) => <option key={name} value={name} />)}
        </datalist>
        <table className="block w-full border-collapse text-left text-sm md:table md:min-w-[1350px]">
          <thead className="sticky top-0 z-10 hidden bg-[#091827] text-xs uppercase tracking-wide text-slate-400 md:table-header-group">
            <tr>
              <th className="w-20 px-3 py-2">Nº</th>
              <th className="min-w-72 px-3 py-2">Dirección</th>
              <th className="min-w-56 px-3 py-2">Cliente</th>
              <th className="w-44 px-3 py-2">Fecha medición</th>
              <th className="w-44 px-3 py-2">Fecha entrega</th>
              <th className="w-56 px-3 py-2">Estado</th>
              <th className="min-w-64 px-3 py-2">Responsable</th>
              <th className="min-w-56 px-3 py-2">Notas</th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {visible.length === 0 ? (
              <tr className="block md:table-row"><td className="block px-3 py-8 text-center text-slate-400 md:table-cell" colSpan={8}>No hay mediciones con este filtro.</td></tr>
            ) : null}
            {visible.map((item) => (
              <Row item={item} key={item.id} onSave={(patch) => save(item.id, patch)} today={today} />
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}

function Row({ item, onSave, today }: { item: Medicion; onSave: (patch: Patch) => void; today: string }) {
  const overdue = isOverdue(item, today);
  const [showPartial, setShowPartial] = useState(false);
  const cancelled = item.estado === "cancelado";

  function toggleWho(name: string) {
    const next = item.responsables.includes(name) ? item.responsables.filter((value) => value !== name) : [...item.responsables, name];
    onSave({ responsables: next, ...(next.length < 2 ? { responsableO: false } : {}) });
  }

  return (
    <tr className={`mx-3 my-3 block rounded-lg border border-datum-line/60 p-2 align-top md:m-0 md:table-row md:rounded-none md:border-0 md:border-b md:p-0 ${rowTone[item.estado]}`}>
      <td className="block px-3 py-1 font-mono text-base font-semibold text-datum-cyan md:table-cell md:py-2 md:text-sm">{formatNumero(item)}</td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Dirección</Lbl>
        <TextCell className={cancelled ? "line-through" : ""} maxLength={200} onCommit={(value) => onSave({ direccion: value })} placeholder="Dirección (pendiente)" value={item.direccion} />
      </td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Cliente</Lbl>
        <TextCell list="clientes-mediciones" maxLength={120} onCommit={(value) => onSave({ cliente: value })} placeholder="Cliente (p. ej. DIEMAR)" value={item.cliente ?? ""} />
        <TextCell inputMode="decimal" maxLength={12} onCommit={(value) => onSave({ importe: value })} placeholder="Importe € sin IVA" value={item.importe === null ? "" : String(item.importe)} />
      </td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Fecha medición</Lbl>
        <input aria-label="Fecha de medición" className={inputClass} disabled={item.sin_medicion} onChange={(event) => onSave({ fechaMedicion: event.target.value || null })} type="date" value={item.fecha_medicion ?? ""} />
        <label className="mt-1 flex items-center gap-2 px-2 text-xs text-slate-400">
          <input checked={item.sin_medicion} onChange={(event) => onSave({ sinMedicion: event.target.checked })} type="checkbox" />
          Sin medición
        </label>
      </td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Fecha entrega</Lbl>
        <input aria-label="Fecha de entrega" className={`${inputClass} ${overdue ? "!border-red-400/60 font-semibold text-red-300" : ""}`} onChange={(event) => onSave({ fechaEntrega: event.target.value || null })} type="date" value={item.fecha_entrega ?? ""} />
        {overdue ? <p className="px-2 text-[11px] text-red-300">Entrega vencida</p> : null}
        {item.fecha_entrega_parcial || showPartial ? (
          <div className="mt-1">
            <p className="px-2 text-[11px] text-slate-400">Entrega parcial (p. ej. planta)</p>
            <input aria-label="Fecha de entrega parcial" className={inputClass} onChange={(event) => onSave({ fechaEntregaParcial: event.target.value || null })} type="date" value={item.fecha_entrega_parcial ?? ""} />
          </div>
        ) : (
          <button className="mt-1 px-2 text-[11px] text-slate-400 hover:text-datum-cyan" onClick={() => setShowPartial(true)} type="button">+ entrega parcial</button>
        )}
      </td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Estado</Lbl>
        <select aria-label="Estado" className={inputClass} onChange={(event) => onSave({ estado: event.target.value })} value={item.estado}>
          {ESTADOS.map((estado) => <option key={estado} value={estado}>{ESTADO_LABELS[estado]}</option>)}
        </select>
      </td>
      <td className="block px-2 py-2 md:table-cell">
        <Lbl>Responsable</Lbl>
        <div className="flex flex-wrap gap-1">
          {RESPONSABLES.map((name) => (
            <button
              aria-pressed={item.responsables.includes(name)}
              className={`rounded-full border px-2.5 py-1 text-xs ${item.responsables.includes(name) ? "border-datum-cyan bg-datum-cyan/20 text-datum-cyan" : "border-datum-line text-slate-400 hover:border-slate-400"}`}
              key={name}
              onClick={() => toggleWho(name)}
              type="button"
            >
              {name}
            </button>
          ))}
        </div>
        {item.responsables.length > 1 ? (
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            <input checked={item.responsable_o} onChange={(event) => onSave({ responsableO: event.target.checked })} type="checkbox" />
            Cualquiera de los dos (“o”)
          </label>
        ) : null}
      </td>
      <td className="block px-1 py-1 md:table-cell">
        <Lbl>Notas</Lbl>
        <TextCell maxLength={1000} onCommit={(value) => onSave({ notas: value })} placeholder="Notas" value={item.notas ?? ""} />
      </td>
    </tr>
  );
}

/** Etiqueta del campo, solo visible en móvil (en escritorio ya hay cabecera de tabla). */
function Lbl({ children }: { children: React.ReactNode }) {
  return <span className="mb-0.5 block px-2 text-[11px] uppercase tracking-wide text-slate-400 md:hidden">{children}</span>;
}

/** Texto editable que guarda al salir del campo, solo si cambió. */
function TextCell({ value, onCommit, placeholder, maxLength, className = "", list, inputMode }: { value: string; onCommit: (value: string) => void; placeholder: string; maxLength: number; className?: string; list?: string; inputMode?: "decimal" }) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    // El servidor devolvió otro valor: se adopta.
    setSynced(value);
    setDraft(value);
  }
  return (
    <input
      className={`${inputClass} ${className}`}
      inputMode={inputMode}
      list={list}
      maxLength={maxLength}
      onBlur={() => { if (draft.trim() !== value.trim()) onCommit(draft); }}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
      placeholder={placeholder}
      value={draft}
    />
  );
}

function Tabs({ view, onChange }: { view: "tabla" | "estadisticas"; onChange: (view: "tabla" | "estadisticas") => void }) {
  const tabs = [["tabla", "Tabla"], ["estadisticas", "Estadísticas"]] as const;
  return (
    <div className="flex gap-1 border-b border-datum-line px-4 pt-2 text-sm" role="tablist">
      {tabs.map(([id, label]) => (
        <button
          aria-selected={view === id}
          className={`rounded-t border-b-2 px-4 py-2 ${view === id ? "border-datum-cyan font-semibold text-white" : "border-transparent text-slate-400 hover:text-white"}`}
          key={id}
          onClick={() => onChange(id)}
          role="tab"
          type="button"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => {
    // Un compañero con acceso limitado no tiene panel al que volver: solo puede cerrar sesión.
    fetch("/api/admin/session", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setRole(payload?.role ?? null))
      .catch(() => undefined);
  }, []);

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/admin";
  }

  return (
    <div className="flex h-dvh flex-col bg-[#07111e] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-datum-line bg-[#091827] px-4 py-3">
        <p className="text-lg font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span> <span className="text-sm font-normal tracking-normal text-slate-300">Mediciones</span></p>
        <nav className="flex items-center gap-4 text-xs">
          <Link className="text-slate-400 hover:text-datum-cyan" href="/admin/inmobiliarias">Mapa</Link>
          <Link className="text-slate-400 hover:text-datum-cyan" href="/admin/agenda">Agenda</Link>
          {role === "equipo" ? (
            <>
              <Link className="text-slate-400 hover:text-datum-cyan" href="/admin">Calendario y blog</Link>
              <button className="text-slate-300 hover:text-datum-cyan" onClick={logout} type="button">Cerrar sesión</button>
            </>
          ) : (
            <Link className="text-slate-400 hover:text-datum-cyan" href="/admin">← Volver al panel</Link>
          )}
        </nav>
      </header>
      {children}
    </div>
  );
}
