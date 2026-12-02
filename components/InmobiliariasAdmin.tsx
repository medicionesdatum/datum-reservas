"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import { MAX_NOTAS_LENGTH, type Inmobiliaria } from "@/lib/inmobiliarias";

type Filter = "todas" | "pendientes" | "visitadas";
type Status = "loading" | "unauthorized" | "error" | "ready";

const COLOR_PENDING = "#f0a020";
const COLOR_VISITED = "#1fb35a";
const MADRID_CENTER: [number, number] = [40.4168, -3.7038];

function todayValue() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value: string | null) {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

export default function InmobiliariasAdmin() {
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [items, setItems] = useState<Inmobiliaria[]>([]);
  const [filter, setFilter] = useState<Filter>("todas");
  const [district, setDistrict] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const mapElement = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<Map<string, CircleMarker>>(new Map());
  const [mapReady, setMapReady] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const response = await fetch("/api/admin/inmobiliarias", { cache: "no-store" });
      if (response.status === 401) {
        setStatus("unauthorized");
        return;
      }
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error ?? "No se pudieron cargar las agencias.");
        setStatus("error");
        return;
      }
      setItems(payload.inmobiliarias ?? []);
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

  const districts = useMemo(
    () => Array.from(new Set(items.map((item) => item.distrito).filter(Boolean) as string[])).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "pendientes" && item.visitada) return false;
      if (filter === "visitadas" && !item.visitada) return false;
      if (district && item.distrito !== district) return false;
      if (!text) return true;
      return [item.nombre, item.direccion, item.distrito, item.codigo_postal]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(text));
    });
  }, [items, filter, district, query]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const visitedCount = items.filter((item) => item.visitada).length;

  // Crea el mapa una sola vez, cuando ya hay datos (Leaflet solo se descarga en esta página).
  useEffect(() => {
    if (status !== "ready" || mapRef.current || !mapElement.current) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !mapElement.current || mapRef.current) return;
      const map = L.map(mapElement.current).setView(MADRID_CENTER, 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap"
      }).addTo(map);
      mapRef.current = map;
      setMapReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [status]);

  useEffect(
    () => () => {
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current.clear();
    },
    []
  );

  // Redibuja los puntos cuando cambian los filtros o los estados.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled) return;
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current.clear();
      for (const item of filtered) {
        const marker = L.circleMarker([item.lat, item.lon], {
          radius: item.id === selectedId ? 10 : 7,
          color: "#ffffff",
          weight: item.id === selectedId ? 3 : 1,
          fillColor: item.visitada ? COLOR_VISITED : COLOR_PENDING,
          fillOpacity: 0.95
        }).addTo(map);
        marker.bindTooltip(item.nombre);
        marker.on("click", () => setSelectedId(item.id));
        markersRef.current.set(item.id, marker);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [filtered, mapReady, selectedId]);

  function focusItem(item: Inmobiliaria) {
    setSelectedId(item.id);
    mapRef.current?.setView([item.lat, item.lon], Math.max(mapRef.current.getZoom(), 16));
  }

  function applyUpdate(updated: Pick<Inmobiliaria, "id" | "visitada" | "fecha_visita" | "notas">) {
    setItems((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
  }

  if (status === "loading") {
    return <Shell><p className="p-6 text-slate-300">Cargando agencias…</p></Shell>;
  }

  if (status === "unauthorized") {
    return (
      <Shell>
        <div className="p-6">
          <p className="text-slate-200">Necesitas iniciar sesión como administrador.</p>
          <Link className="mt-3 inline-block text-datum-cyan" href="/admin">Ir al acceso de administración</Link>
          <p className="mt-2 text-xs text-slate-400">Después vuelve a esta página.</p>
        </div>
      </Shell>
    );
  }

  if (status === "error") {
    return (
      <Shell>
        <div className="p-6">
          <p className="text-red-300">{message}</p>
          <p className="mt-2 text-xs text-slate-400">
            Si es la primera vez, comprueba que la tabla «inmobiliarias» está creada en Supabase.
          </p>
          <button className="mt-3 text-datum-cyan" onClick={() => void load()} type="button">Reintentar</button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="flex max-h-[55vh] w-full flex-col border-b border-datum-line bg-[#091827] lg:max-h-none lg:w-[360px] lg:border-b-0 lg:border-r">
          <div className="space-y-2 p-3">
            <p className="text-xs text-slate-400">
              {visitedCount} de {items.length} visitadas · {filtered.length} en pantalla
            </p>
            <input
              aria-label="Buscar agencia"
              className="w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-sm text-white"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por nombre, calle o código postal"
              value={query}
            />
            <div className="flex gap-2">
              <select
                aria-label="Estado"
                className="flex-1 rounded border border-datum-line bg-[#07111e] px-2 py-2 text-sm text-white"
                onChange={(event) => setFilter(event.target.value as Filter)}
                value={filter}
              >
                <option value="todas">Todas</option>
                <option value="pendientes">Por visitar</option>
                <option value="visitadas">Visitadas</option>
              </select>
              <select
                aria-label="Distrito"
                className="flex-1 rounded border border-datum-line bg-[#07111e] px-2 py-2 text-sm text-white"
                onChange={(event) => setDistrict(event.target.value)}
                value={district}
              >
                <option value="">Todos los distritos</option>
                {districts.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COLOR_PENDING }} />Por visitar</span>
              <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COLOR_VISITED }} />Visitada</span>
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto border-t border-datum-line">
            {filtered.map((item) => (
              <li key={item.id}>
                <button
                  className={`flex w-full items-start gap-2 border-b border-datum-line px-3 py-2 text-left text-sm hover:bg-white/5 ${item.id === selectedId ? "bg-white/10" : ""}`}
                  onClick={() => focusItem(item)}
                  type="button"
                >
                  <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: item.visitada ? COLOR_VISITED : COLOR_PENDING }} />
                  <span>
                    <span className="block font-semibold text-white">{item.nombre}</span>
                    <span className="block text-xs text-slate-400">
                      {[item.direccion, item.distrito].filter(Boolean).join(" · ")}
                    </span>
                    {item.visitada ? <span className="block text-xs text-emerald-300">Visitada {formatDate(item.fecha_visita)}</span> : null}
                  </span>
                </button>
              </li>
            ))}
            {filtered.length === 0 ? <li className="p-4 text-sm text-slate-400">No hay agencias con ese filtro.</li> : null}
          </ul>
        </aside>
        <div className="relative min-h-[320px] flex-1">
          <div className="absolute inset-0" ref={mapElement} />
          {selected ? (
            <DetailPanel
              key={selected.id}
              item={selected}
              onClose={() => setSelectedId(null)}
              onSaved={applyUpdate}
            />
          ) : null}
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col bg-[#07111e] text-white">
      <header className="flex items-center justify-between border-b border-datum-line bg-[#091827] px-4 py-3">
        <div>
          <p className="text-lg font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span> <span className="text-sm font-normal tracking-normal text-slate-300">Inmobiliarias</span></p>
        </div>
        <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin">← Volver al panel</Link>
      </header>
      {children}
    </div>
  );
}

function DetailPanel({
  item,
  onClose,
  onSaved
}: {
  item: Inmobiliaria;
  onClose: () => void;
  onSaved: (updated: Pick<Inmobiliaria, "id" | "visitada" | "fecha_visita" | "notas">) => void;
}) {
  const [visitada, setVisitada] = useState(item.visitada);
  const [fecha, setFecha] = useState(item.fecha_visita ?? todayValue());
  const [notas, setNotas] = useState(item.notas ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function save() {
    setSaving(true);
    setFeedback("");
    try {
      const response = await fetch(`/api/admin/inmobiliarias?id=${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitada, fechaVisita: visitada ? fecha : null, notas })
      });
      const payload = await response.json();
      if (!response.ok) {
        setFeedback(payload.error ?? "No se pudo guardar.");
        return;
      }
      onSaved(payload.inmobiliaria);
      setFeedback("Guardado.");
    } catch {
      setFeedback("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  const directions = `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lon}`;

  return (
    <div className="absolute inset-x-2 bottom-2 z-[1000] max-h-[70%] overflow-y-auto rounded border border-datum-line bg-[#091827] p-4 shadow-xl lg:inset-x-auto lg:right-3 lg:top-3 lg:bottom-auto lg:w-[340px]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-white">{item.nombre}</p>
          <p className="text-xs text-slate-400">{[item.direccion, item.codigo_postal, item.distrito].filter(Boolean).join(" · ")}</p>
        </div>
        <button aria-label="Cerrar" className="text-slate-400 hover:text-white" onClick={onClose} type="button">✕</button>
      </div>
      <dl className="mt-3 space-y-1 text-sm text-slate-300">
        {item.telefono ? <div><dt className="inline text-slate-500">Tel: </dt><dd className="inline"><a className="text-datum-cyan" href={`tel:${item.telefono}`}>{item.telefono}</a></dd></div> : null}
        {item.email ? <div><dt className="inline text-slate-500">Email{item.email_tipo === "personal" ? " (de persona)" : ""}: </dt><dd className="inline break-all">{item.email}</dd></div> : null}
        {item.web ? <div><dt className="inline text-slate-500">Web: </dt><dd className="inline break-all">{item.web}</dd></div> : null}
        {item.franquicia ? <div className="text-xs text-slate-400">Franquicia</div> : null}
      </dl>
      <a className="mt-3 inline-block text-sm text-datum-cyan" href={directions} rel="noreferrer" target="_blank">Cómo llegar</a>

      <div className="mt-4 space-y-3 border-t border-datum-line pt-3">
        <label className="flex items-center gap-2 text-sm">
          <input checked={visitada} onChange={(event) => setVisitada(event.target.checked)} type="checkbox" />
          Visitada (folleto entregado)
        </label>
        {visitada ? (
          <label className="block text-sm">
            <span className="text-slate-400">Fecha de visita</span>
            <input
              className="mt-1 block w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white"
              max={todayValue()}
              onChange={(event) => setFecha(event.target.value)}
              type="date"
              value={fecha}
            />
          </label>
        ) : null}
        <label className="block text-sm">
          <span className="text-slate-400">Notas</span>
          <textarea
            className="mt-1 block w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white"
            maxLength={MAX_NOTAS_LENGTH}
            onChange={(event) => setNotas(event.target.value)}
            rows={3}
            value={notas}
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            className="rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink disabled:opacity-60"
            disabled={saving}
            onClick={() => void save()}
            type="button"
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
          {feedback ? <span className="text-xs text-slate-300" role="status">{feedback}</span> : null}
        </div>
      </div>
    </div>
  );
}
