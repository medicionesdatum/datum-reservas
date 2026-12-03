"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import InmobiliariaForm from "@/components/InmobiliariaForm";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Circle, CircleMarker, LayerGroup, Map as LeafletMap } from "leaflet";
import {
  MAX_NOTAS_LENGTH,
  contactInfo,
  formatDistance,
  nearbyInmobiliarias,
  type ContactLevel,
  type Inmobiliaria
} from "@/lib/inmobiliarias";
import { ESTADOS, ESTADO_LABELS, estadoText, formatNumero, isPending, type Medicion } from "@/lib/mediciones";
import { tecnicoEstilo, type Visita } from "@/lib/visitas";

type Filter = "todas" | "pendientes" | "visitadas";
type ContactFilter = "todos" | "ninguno" | "sin_telefono" | "sin_email";
type MailFilter = "todos" | "enviado" | "pendiente";
type Place = { lat: number; lon: number; label: string };
type Status = "loading" | "unauthorized" | "error" | "ready";

const COLOR_PENDING = "#f0a020";
const COLOR_VISITED = "#1fb35a";
const COLOR_MED_PENDING = "#c026d3";
const COLOR_MED_DONE = "#14b8a6";
const COLOR_VISIT_CHIP = "#60a5fa";
const MADRID_CENTER: [number, number] = [40.4168, -3.7038];
const RADIUS_OPTIONS = [500, 1000, 2000, 3000];

// Borde del punto según los datos de contacto que tenemos.
const CONTACT_STYLE: Record<ContactLevel, { color: string; weight: number; dashArray?: string; label: string }> = {
  completo: { color: "#00C8FF", weight: 3, label: "Teléfono y email" },
  parcial: { color: "#ffffff", weight: 2, label: "Solo uno de los dos" },
  ninguno: { color: "#ff4d4d", weight: 3, dashArray: "3 3", label: "Sin teléfono ni email" }
};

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
  const [filtersOpen, setFiltersOpen] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Inmobiliaria[]>([]);
  const [filter, setFilter] = useState<Filter>("todas");
  const [district, setDistrict] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactFilter, setContactFilter] = useState<ContactFilter>("todos");
  const [mailFilter, setMailFilter] = useState<MailFilter>("todos");
  const [addressQuery, setAddressQuery] = useState("");
  const [radius, setRadius] = useState(1000);
  const [place, setPlace] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const placeLayerRef = useRef<LayerGroup | null>(null);
  const radiusCircleRef = useRef<Circle | null>(null);

  const mapElement = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<Map<string, CircleMarker>>(new Map());
  const medMarkersRef = useRef<Map<string, CircleMarker>>(new Map());
  const visitMarkersRef = useRef<Map<string, CircleMarker>>(new Map());
  const [mediciones, setMediciones] = useState<Medicion[]>([]);
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [showVisitas, setShowVisitas] = useState(true);
  const [today] = useState(() => new Date().toLocaleDateString("sv-SE"));
  const [showAgencias, setShowAgencias] = useState(true);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const [showMedPending, setShowMedPending] = useState(true);
  const [showMedDone, setShowMedDone] = useState(true);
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
    // Las mediciones son una capa opcional: si fallan, el mapa de agencias sigue funcionando.
    fetch("/api/admin/mediciones", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setMediciones(payload?.mediciones ?? []))
      .catch(() => undefined);
    // Igual con las visitas apuntadas en la agenda.
    fetch("/api/admin/visitas", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setVisitas(payload?.visitas ?? []))
      .catch(() => undefined);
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

  const { filtered, distances } = useMemo(() => {
    const text = query.trim().toLowerCase();
    const matches = (item: Inmobiliaria) => {
      if (filter === "pendientes" && item.visitada) return false;
      if (filter === "visitadas" && !item.visitada) return false;
      if (district && item.distrito !== district) return false;
      const contact = contactInfo(item);
      if (contactFilter === "ninguno" && contact.level !== "ninguno") return false;
      if (contactFilter === "sin_telefono" && contact.hasPhone) return false;
      if (contactFilter === "sin_email" && contact.hasEmail) return false;
      if (mailFilter === "enviado" && !item.folleto_email) return false;
      // Pendiente de enviar: tiene email y aún no se le ha mandado el folleto.
      if (mailFilter === "pendiente" && (!contact.hasEmail || item.folleto_email)) return false;
      if (!text) return true;
      return [item.nombre, item.direccion, item.distrito, item.codigo_postal]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(text));
    };
    if (!place) return { filtered: items.filter(matches), distances: new Map<string, number>() };
    // Con una dirección buscada: solo las agencias cercanas, de la más próxima a la más lejana.
    const near = nearbyInmobiliarias(items, place.lat, place.lon, radius).filter((entry) => matches(entry.item));
    return {
      filtered: near.map((entry) => entry.item),
      distances: new Map(near.map((entry) => [entry.item.id, entry.distance]))
    };
  }, [items, filter, district, query, contactFilter, mailFilter, place, radius]);

  async function searchAddress() {
    const text = addressQuery.trim();
    if (text.length < 4) {
      setSearchError("Escribe una dirección (calle y número).");
      return;
    }
    setSearching(true);
    setSearchError("");
    try {
      const response = await fetch(`/api/admin/geocode?q=${encodeURIComponent(text)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        setSearchError(payload.error ?? "No se pudo buscar la dirección.");
        return;
      }
      setSelectedId(null);
      setPlace({ lat: payload.lat, lon: payload.lon, label: payload.label });
    } catch {
      setSearchError("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setSearching(false);
    }
  }

  function clearPlace() {
    setPlace(null);
    setSearchError("");
  }

  // Cambia el estado de una medición desde su ficha del mapa (misma API que la tabla de mediciones).
  const saveMedEstado = useCallback(async (id: string, estado: string): Promise<string | null> => {
    try {
      const response = await fetch(`/api/admin/mediciones?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return payload.error ?? "No se pudo guardar el cambio.";
      setMediciones((current) => current.map((item) => (item.id === id ? (payload.medicion as Medicion) : item)));
      return null;
    } catch {
      return "No se pudo conectar. Inténtalo de nuevo.";
    }
  }, []);

  const placedMed = useMemo(
    () => mediciones.filter((m) => m.lat !== null && m.lon !== null && m.estado !== "cancelado"),
    [mediciones]
  );
  const visibleMed = useMemo(
    () => placedMed.filter((m) => (isPending(m.estado) ? showMedPending : showMedDone)),
    [placedMed, showMedPending, showMedDone]
  );
  const medCounts = useMemo(
    () => ({
      pending: placedMed.filter((m) => isPending(m.estado)).length,
      done: placedMed.filter((m) => !isPending(m.estado)).length,
      unplaced: mediciones.filter((m) => m.lat === null && isPending(m.estado)).length
    }),
    [placedMed, mediciones]
  );
  // Visitas de la agenda que aún no han pasado y siguen programadas.
  const upcomingVis = useMemo(
    () => visitas.filter((v) => v.estado === "programada" && v.fecha >= today),
    [visitas, today]
  );
  const placedVis = useMemo(() => upcomingVis.filter((v) => v.lat !== null && v.lon !== null), [upcomingVis]);
  const visibleVis = useMemo(() => (showVisitas ? placedVis : []), [showVisitas, placedVis]);
  const listedItems = useMemo(() => (showAgencias ? filtered : []), [showAgencias, filtered]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const visitedCount = items.filter((item) => item.visitada).length;

  // Crea el mapa una sola vez, cuando ya hay datos (Leaflet solo se descarga en esta página).
  useEffect(() => {
    if (status !== "ready" || mapRef.current || !mapElement.current) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !mapElement.current || mapRef.current) return;
      const map = L.map(mapElement.current, { preferCanvas: true }).setView(MADRID_CENTER, 12);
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
      medMarkersRef.current.clear();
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
      for (const item of listedItems) {
        const contact = CONTACT_STYLE[contactInfo(item).level];
        const isSelected = item.id === selectedId;
        const marker = L.circleMarker([item.lat, item.lon], {
          radius: isSelected ? 11 : 8,
          color: isSelected ? "#ffffff" : contact.color,
          weight: isSelected ? 4 : contact.weight,
          dashArray: isSelected ? undefined : contact.dashArray,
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
  }, [listedItems, mapReady, selectedId]);

  // Capa de mediciones: lila las pendientes, verdeazulado las hechas.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled) return;
      medMarkersRef.current.forEach((marker) => marker.remove());
      medMarkersRef.current.clear();
      for (const m of visibleMed) {
        const pending = isPending(m.estado);
        const marker = L.circleMarker([m.lat as number, m.lon as number], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: pending ? COLOR_MED_PENDING : COLOR_MED_DONE,
          fillOpacity: 0.95
        }).addTo(map);
        const box = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = `Medición ${formatNumero(m)}`;
        const address = document.createElement("div");
        address.textContent = m.direccion;
        const state = document.createElement("div");
        state.textContent = estadoText(m);
        box.append(title, address, state);
        if (m.fecha_entrega) {
          const due = document.createElement("div");
          due.textContent = `Entrega: ${formatDate(m.fecha_entrega)}`;
          box.append(due);
        }
        const change = document.createElement("label");
        change.style.cssText = "display:block;margin-top:8px;font-size:12px";
        change.append("Cambiar estado");
        const select = document.createElement("select");
        select.style.cssText = "display:block;width:100%;margin-top:2px;padding:4px;font-size:13px";
        for (const estado of ESTADOS) {
          const option = document.createElement("option");
          option.value = estado;
          option.textContent = ESTADO_LABELS[estado];
          option.selected = estado === m.estado;
          select.append(option);
        }
        const feedback = document.createElement("div");
        feedback.style.cssText = "margin-top:4px;font-size:12px;color:#b91c1c";
        select.addEventListener("change", () => {
          select.disabled = true;
          feedback.textContent = "";
          void saveMedEstado(m.id, select.value).then((error) => {
            select.disabled = false;
            if (error) {
              select.value = m.estado;
              feedback.textContent = error;
            }
          });
        });
        change.append(select);
        box.append(change, feedback);
        marker.bindPopup(box);
        marker.bindTooltip(`${formatNumero(m)} · ${m.direccion}`);
        medMarkersRef.current.set(m.id, marker);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visibleMed, mapReady, saveMedEstado]);

  // Capa de visitas apuntadas en la agenda: el color es el de quien la lleva.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled) return;
      visitMarkersRef.current.forEach((marker) => marker.remove());
      visitMarkersRef.current.clear();
      for (const v of visibleVis) {
        const marker = L.circleMarker([v.lat as number, v.lon as number], {
          radius: 11,
          color: "#ffffff",
          weight: 3,
          fillColor: tecnicoEstilo(v.tecnico).hex,
          fillOpacity: 1
        }).addTo(map);
        const box = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = `Visita · ${formatDate(v.fecha)} ${v.hora}`;
        const client = document.createElement("div");
        client.textContent = v.cliente;
        const address = document.createElement("div");
        address.textContent = v.direccion;
        const who = document.createElement("div");
        who.style.cssText = "margin-top:4px;font-weight:600";
        who.textContent = `Lleva: ${v.tecnico ?? "sin asignar"}`;
        box.append(title, client, address, who);
        if (v.telefono) {
          const phone = document.createElement("a");
          phone.href = `tel:${v.telefono}`;
          phone.textContent = v.telefono;
          phone.style.display = "block";
          box.append(phone);
        }
        const agenda = document.createElement("a");
        agenda.href = "/admin/agenda";
        agenda.textContent = "Abrir la agenda";
        agenda.style.cssText = "display:block;margin-top:6px";
        box.append(agenda);
        marker.bindPopup(box);
        marker.bindTooltip(`${v.hora} · ${v.cliente} · ${v.tecnico ?? "sin asignar"}`);
        visitMarkersRef.current.set(v.id, marker);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visibleVis, mapReady]);

  // Pinta la dirección buscada y el radio; ajusta el mapa para ver las agencias cercanas.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled) return;
      placeLayerRef.current?.remove();
      placeLayerRef.current = null;
      radiusCircleRef.current = null;
      if (!place) return;
      const circle = L.circle([place.lat, place.lon], {
        radius,
        color: "#4da3ff",
        weight: 2,
        fillColor: "#4da3ff",
        fillOpacity: 0.08
      });
      const pin = L.circleMarker([place.lat, place.lon], {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1
      }).bindTooltip(place.label, { permanent: false });
      placeLayerRef.current = L.layerGroup([circle, pin]).addTo(map);
      radiusCircleRef.current = circle;
      map.fitBounds(circle.getBounds(), { padding: [30, 30] });
    });
    return () => {
      cancelled = true;
    };
  }, [place, radius, mapReady]);

  // Encuadra todas las mediciones y visitas visibles, estén donde estén (también fuera de Madrid).
  function fitMediciones() {
    const map = mapRef.current;
    const points = [
      ...visibleMed.map((m) => [m.lat as number, m.lon as number] as [number, number]),
      ...visibleVis.map((v) => [v.lat as number, v.lon as number] as [number, number])
    ];
    if (!map || points.length === 0) return;
    map.fitBounds(points, { padding: [30, 30], maxZoom: 15 });
  }

  function focusItem(item: Inmobiliaria) {
    setSelectedId(item.id);
    mapRef.current?.setView([item.lat, item.lon], Math.max(mapRef.current.getZoom(), 16));
  }

  // Tras editar o crear una agencia: se sustituye/añade en la lista y se centra el mapa en ella.
  function applySaved(saved: Inmobiliaria, aviso: string | null) {
    setItems((current) => (current.some((item) => item.id === saved.id) ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
    setAdding(false);
    setNotice(aviso ?? "");
    setSelectedId(saved.id);
    mapRef.current?.setView([saved.lat, saved.lon], Math.max(mapRef.current.getZoom(), 16));
  }

  function applyUpdate(updated: Pick<Inmobiliaria, "id" | "visitada" | "fecha_visita" | "notas" | "folleto_email" | "fecha_folleto_email">) {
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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" ref={scroller}>
        <button
          aria-expanded={filtersOpen}
          className="sticky top-0 z-[1200] flex w-full shrink-0 items-center justify-between border-b border-datum-line bg-[#0c2236] px-4 py-3 text-sm font-semibold text-white lg:hidden"
          onClick={() => { setFiltersOpen((open) => !open); scroller.current?.scrollTo({ top: 0 }); }}
          type="button"
        >
          <span>Filtros y búsqueda <span className="font-normal text-slate-400">· {filtered.length} agencias</span></span>
          <span aria-hidden="true">{filtersOpen ? "▲" : "▼"}</span>
        </button>
        <aside className="flex w-full shrink-0 flex-col lg:shrink border-b border-datum-line bg-[#091827] lg:max-h-none lg:w-[360px] lg:border-b-0 lg:border-r">
          <div className="flex flex-wrap items-center gap-2 border-b border-datum-line p-3 text-xs">
            <span className="text-slate-400">Capas:</span>
            <LayerChip checked={showAgencias} color={COLOR_PENDING} label="Inmobiliarias" onChange={setShowAgencias} />
            <LayerChip checked={showMedPending} color={COLOR_MED_PENDING} label={`Mediciones pendientes (${medCounts.pending})`} onChange={setShowMedPending} />
            <LayerChip checked={showMedDone} color={COLOR_MED_DONE} label={`Mediciones hechas (${medCounts.done})`} onChange={setShowMedDone} />
            <LayerChip checked={showVisitas} color={COLOR_VISIT_CHIP} label={`Visitas próximas (${placedVis.length})`} onChange={setShowVisitas} />
            <button
              className="rounded-full bg-datum-cyan px-3 py-1.5 font-semibold text-datum-ink"
              onClick={() => { setSelectedId(null); setAdding(true); }}
              type="button"
            >
              + Añadir inmobiliaria
            </button>
            {visibleMed.length > 0 || visibleVis.length > 0 ? (
              <button className="rounded-full border border-datum-line px-3 py-1.5 text-datum-cyan hover:border-datum-cyan" onClick={fitMediciones} type="button">
                Ver mediciones y visitas
              </button>
            ) : null}
            {medCounts.unplaced > 0 ? <span className="w-full text-slate-400">{medCounts.unplaced} pendientes sin ubicar en el mapa (dirección sin escribir o no encontrada).</span> : null}
            {upcomingVis.length > placedVis.length ? <span className="w-full text-slate-400">{upcomingVis.length - placedVis.length} visitas próximas sin ubicar en el mapa (sin dirección o no encontrada).</span> : null}
          </div>
          <div className={`${filtersOpen ? "" : "hidden"} space-y-2 p-3 lg:block`}>
            <p className="text-xs text-slate-400">
              {visitedCount} de {items.length} visitadas · {filtered.length} en pantalla
            </p>
            <div className="rounded border border-datum-line bg-[#07111e] p-2">
              <label className="block text-xs text-slate-400" htmlFor="direccion-cercanas">
                Agencias cerca de una dirección
              </label>
              <form
                className="mt-1 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void searchAddress();
                }}
              >
                <input
                  className="min-w-0 flex-1 rounded border border-datum-line bg-[#091827] px-2 py-2 text-sm text-white"
                  id="direccion-cercanas"
                  onChange={(event) => setAddressQuery(event.target.value)}
                  placeholder="Calle y número (Madrid)"
                  value={addressQuery}
                />
                <button
                  className="rounded bg-datum-cyan px-3 py-2 text-sm font-semibold text-datum-ink disabled:opacity-60"
                  disabled={searching}
                  type="submit"
                >
                  {searching ? "…" : "Buscar"}
                </button>
              </form>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                <label htmlFor="radio-cercanas">Radio</label>
                <select
                  className="rounded border border-datum-line bg-[#091827] px-2 py-1 text-white"
                  id="radio-cercanas"
                  onChange={(event) => setRadius(Number(event.target.value))}
                  value={radius}
                >
                  {RADIUS_OPTIONS.map((meters) => (
                    <option key={meters} value={meters}>{meters < 1000 ? `${meters} m` : `${meters / 1000} km`}</option>
                  ))}
                </select>
                {place ? <button className="ml-auto text-datum-cyan" onClick={clearPlace} type="button">Quitar búsqueda</button> : null}
              </div>
              {searchError ? <p className="mt-1 text-xs text-red-300" role="alert">{searchError}</p> : null}
              {place ? (
                <p className="mt-1 text-xs text-slate-400">
                  {filtered.length} {filtered.length === 1 ? "agencia" : "agencias"} a menos de {radius < 1000 ? `${radius} m` : `${radius / 1000} km`} de: {place.label}
                </p>
              ) : null}
            </div>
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
            <select
              aria-label="Datos de contacto"
              className="w-full rounded border border-datum-line bg-[#07111e] px-2 py-2 text-sm text-white"
              onChange={(event) => setContactFilter(event.target.value as ContactFilter)}
              value={contactFilter}
            >
              <option value="todos">Todos los datos de contacto</option>
              <option value="ninguno">Sin teléfono ni email (pedirlos)</option>
              <option value="sin_telefono">Sin teléfono</option>
              <option value="sin_email">Sin email</option>
            </select>
            <select
              aria-label="Folleto por email"
              className="w-full rounded border border-datum-line bg-[#07111e] px-2 py-2 text-sm text-white"
              onChange={(event) => setMailFilter(event.target.value as MailFilter)}
              value={mailFilter}
            >
              <option value="todos">Folleto por email: todos</option>
              <option value="pendiente">Con email y folleto sin enviar</option>
              <option value="enviado">Folleto enviado por email</option>
            </select>
            <div className="space-y-1 text-xs text-slate-300">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COLOR_PENDING }} />Por visitar</span>
                <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COLOR_VISITED }} />Visitada</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400">Borde:</span>
                {(Object.keys(CONTACT_STYLE) as ContactLevel[]).map((level) => (
                  <span className="flex items-center gap-1" key={level}>
                    <span
                      className="inline-block h-3 w-3 rounded-full bg-slate-600"
                      style={{ border: `2px ${CONTACT_STYLE[level].dashArray ? "dashed" : "solid"} ${CONTACT_STYLE[level].color}` }}
                    />
                    {CONTACT_STYLE[level].label}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <ul className="max-h-80 min-h-0 overflow-y-auto border-t lg:max-h-none lg:flex-1 border-datum-line">
            {!showAgencias
              ? visibleVis.map((v) => (
                  <li key={v.id}>
                    <button
                      className="flex w-full items-start gap-2 border-b border-datum-line px-3 py-2 text-left text-sm hover:bg-white/5"
                      onClick={() => {
                        mapRef.current?.setView([v.lat as number, v.lon as number], Math.max(mapRef.current.getZoom(), 16));
                        visitMarkersRef.current.get(v.id)?.openPopup();
                      }}
                      type="button"
                    >
                      <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: tecnicoEstilo(v.tecnico).hex }} />
                      <span>
                        <span className="block font-semibold text-white">Visita {formatDate(v.fecha)} {v.hora} · {v.cliente}</span>
                        <span className="block text-xs text-slate-400">{v.direccion} · Lleva: {v.tecnico ?? "sin asignar"}</span>
                      </span>
                    </button>
                  </li>
                ))
              : null}
            {!showAgencias
              ? visibleMed.map((m) => (
                  <li key={m.id}>
                    <button
                      className="flex w-full items-start gap-2 border-b border-datum-line px-3 py-2 text-left text-sm hover:bg-white/5"
                      onClick={() => {
                        mapRef.current?.setView([m.lat as number, m.lon as number], Math.max(mapRef.current.getZoom(), 16));
                        medMarkersRef.current.get(m.id)?.openPopup();
                      }}
                      type="button"
                    >
                      <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: isPending(m.estado) ? COLOR_MED_PENDING : COLOR_MED_DONE }} />
                      <span>
                        <span className="block font-semibold text-white">{formatNumero(m)} · {m.direccion}</span>
                        <span className="block text-xs text-slate-400">{ESTADO_LABELS[m.estado]}{m.fecha_entrega ? ` · entrega ${formatDate(m.fecha_entrega)}` : ""}</span>
                      </span>
                    </button>
                  </li>
                ))
              : null}
            {listedItems.map((item) => (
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
                    <ContactBadges item={item} distance={distances.get(item.id)} />
                    {item.visitada ? <span className="block text-xs text-emerald-300">Visitada {formatDate(item.fecha_visita)}</span> : null}
                  </span>
                </button>
              </li>
            ))}
            {showAgencias && filtered.length === 0 ? <li className="p-4 text-sm text-slate-400">No hay agencias con ese filtro.</li> : null}
            {!showAgencias && visibleMed.length === 0 && visibleVis.length === 0 ? <li className="p-4 text-sm text-slate-400">No hay mediciones ni visitas en las capas activadas.</li> : null}
          </ul>
        </aside>
        <div className="relative h-[65vh] min-h-[320px] shrink-0 lg:h-auto lg:flex-1 lg:shrink">
          <div className="absolute inset-0" ref={mapElement} />
          {adding ? (
            <div className="absolute inset-x-2 bottom-2 z-[1000] max-h-[85%] overflow-y-auto rounded border border-datum-line bg-[#091827] p-4 shadow-xl lg:inset-x-auto lg:right-3 lg:top-3 lg:bottom-auto lg:w-[340px]">
              <p className="mb-3 font-semibold text-white">Añadir inmobiliaria</p>
              <InmobiliariaForm onCancel={() => setAdding(false)} onSaved={applySaved} />
            </div>
          ) : selected ? (
            <DetailPanel
              key={selected.id}
              item={selected}
              notice={notice}
              onClose={() => { setSelectedId(null); setNotice(""); }}
              onEdited={applySaved}
              onSaved={applyUpdate}
            />
          ) : null}
        </div>
      </div>
    </Shell>
  );
}

function LayerChip({ checked, color, label, onChange }: { checked: boolean; color: string; label: string; onChange: (value: boolean) => void }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 ${checked ? "border-datum-cyan bg-datum-cyan/10 text-white" : "border-datum-line text-slate-400"}`}>
      <input checked={checked} className="sr-only" onChange={(event) => onChange(event.target.checked)} type="checkbox" />
      <span className="inline-block h-3 w-3 rounded-full" style={{ background: checked ? color : "transparent", border: `2px solid ${color}` }} />
      {label}
    </label>
  );
}

function ContactBadges({ item, distance }: { item: Inmobiliaria; distance?: number }) {
  const contact = contactInfo(item);
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
      {distance !== undefined ? <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-200">{formatDistance(distance)}</span> : null}
      {contact.hasPhone ? <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">Tel</span> : null}
      {contact.hasEmail ? <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">Email</span> : null}
      {item.folleto_email ? <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">Folleto enviado</span> : null}
      {contact.level === "ninguno" ? <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-200">Sin datos: pedirlos</span> : null}
      {contact.level === "parcial" ? <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">Falta {contact.hasPhone ? "email" : "teléfono"}</span> : null}
    </span>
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
      <header className="flex items-center justify-between border-b border-datum-line bg-[#091827] px-4 py-3">
        <div>
          <p className="text-lg font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span> <span className="text-sm font-normal tracking-normal text-slate-300">Inmobiliarias</span></p>
        </div>
        <nav className="flex items-center gap-4">
          <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin/mediciones">Mediciones</Link>
          <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin/agenda">Agenda</Link>
          {role === "equipo" ? (
            <button className="text-xs text-slate-400 hover:text-datum-cyan" onClick={logout} type="button">Cerrar sesión</button>
          ) : (
            <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin">← Volver al panel</Link>
          )}
        </nav>
      </header>
      {children}
    </div>
  );
}

function DetailPanel({
  item,
  notice,
  onClose,
  onEdited,
  onSaved
}: {
  item: Inmobiliaria;
  notice: string;
  onClose: () => void;
  onEdited: (saved: Inmobiliaria, aviso: string | null) => void;
  onSaved: (updated: Pick<Inmobiliaria, "id" | "visitada" | "fecha_visita" | "notas" | "folleto_email" | "fecha_folleto_email">) => void;
}) {
  const [visitada, setVisitada] = useState(item.visitada);
  const [fecha, setFecha] = useState(item.fecha_visita ?? todayValue());
  const [notas, setNotas] = useState(item.notas ?? "");
  const [folletoEmail, setFolletoEmail] = useState(item.folleto_email);
  const [fechaEmail, setFechaEmail] = useState(item.fecha_folleto_email ?? todayValue());
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(false);

  async function save() {
    setSaving(true);
    setFeedback("");
    try {
      const response = await fetch(`/api/admin/inmobiliarias?id=${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitada,
          fechaVisita: visitada ? fecha : null,
          notas,
          folletoEmail,
          fechaFolletoEmail: folletoEmail ? fechaEmail : null
        })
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
      {editing ? (
        <div className="mt-3 border-t border-datum-line pt-3">
          <InmobiliariaForm item={item} onCancel={() => setEditing(false)} onSaved={(saved, aviso) => { setEditing(false); onEdited(saved, aviso); }} />
        </div>
      ) : (
      <>
      {notice ? <p className="mt-2 rounded bg-amber-500/10 px-2 py-1 text-xs text-amber-200" role="status">{notice}</p> : null}
      <dl className="mt-3 space-y-1 text-sm text-slate-300">
        {item.telefono ? <div><dt className="inline text-slate-500">Tel: </dt><dd className="inline"><a className="text-datum-cyan" href={`tel:${item.telefono}`}>{item.telefono}</a></dd></div> : null}
        {item.email ? <div><dt className="inline text-slate-500">Email{item.email_tipo === "personal" ? " (de persona)" : ""}: </dt><dd className="inline break-all">{item.email}</dd></div> : null}
        {item.web ? <div><dt className="inline text-slate-500">Web: </dt><dd className="inline break-all">{item.web}</dd></div> : null}
        {item.franquicia ? <div className="text-xs text-slate-400">Franquicia</div> : null}
      </dl>
      <div className="mt-3 flex items-center gap-4 text-sm">
        <a className="text-datum-cyan" href={directions} rel="noreferrer" target="_blank">Cómo llegar</a>
        <button className="text-datum-cyan" onClick={() => setEditing(true)} type="button">Editar datos</button>
      </div>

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
        <label className={`flex items-center gap-2 text-sm ${item.email ? "" : "opacity-60"}`}>
          <input
            checked={folletoEmail}
            disabled={!item.email}
            onChange={(event) => setFolletoEmail(event.target.checked)}
            type="checkbox"
          />
          Folleto enviado por email
        </label>
        {!item.email ? <p className="-mt-2 text-xs text-slate-500">Sin email: no se puede enviar por correo.</p> : null}
        {folletoEmail && item.email ? (
          <label className="block text-sm">
            <span className="text-slate-400">Fecha de envío</span>
            <input
              className="mt-1 block w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-white"
              max={todayValue()}
              onChange={(event) => setFechaEmail(event.target.value)}
              type="date"
              value={fechaEmail}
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
      </>
      )}
    </div>
  );
}
