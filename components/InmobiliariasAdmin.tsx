"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import InmobiliariaForm from "@/components/InmobiliariaForm";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Circle, CircleMarker, LayerGroup, LeafletMouseEvent, Map as LeafletMap } from "leaflet";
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
import { enlaceGoogleMaps, planificarRutas, type Ruta } from "@/lib/rutas";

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

/** Campo para corregir la dirección de un punto del mapa y, si el buscador lo deja mal, colocarlo a mano. */
function editorDireccion(initial: string, onSave: (direccion: string) => Promise<string | null>, onPlace: () => void) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "margin-top:10px;padding-top:8px;border-top:1px solid #cbd5e1;font-size:12px";
  const label = document.createElement("label");
  label.append("Dirección");
  const input = document.createElement("input");
  input.value = initial;
  input.maxLength = 200;
  input.style.cssText = "display:block;width:100%;margin-top:2px;padding:4px;font-size:13px;box-sizing:border-box";
  label.append(input);
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:6px";
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Guardar dirección";
  save.style.cssText = "padding:4px 8px;font-size:12px;cursor:pointer";
  const place = document.createElement("button");
  place.type = "button";
  place.textContent = "Colocar a mano en el mapa";
  place.style.cssText = "padding:4px 8px;font-size:12px;cursor:pointer";
  const feedback = document.createElement("div");
  feedback.style.cssText = "margin-top:4px;font-size:12px;color:#b91c1c";
  save.addEventListener("click", () => {
    const value = input.value.trim();
    if (!value || value === initial.trim()) return;
    save.disabled = true;
    feedback.style.color = "#475569";
    feedback.textContent = "Buscando la dirección…";
    void onSave(value).then((error) => {
      save.disabled = false;
      feedback.style.color = "#b91c1c";
      feedback.textContent = error ?? "";
    });
  });
  place.addEventListener("click", onPlace);
  row.append(save, place);
  wrap.append(label, row, feedback);
  return wrap;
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
  const [placing, setPlacing] = useState<{ kind: "med" | "visita"; id: string; label: string } | null>(null);
  const [toast, setToast] = useState("");
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [bulkDate, setBulkDate] = useState(todayValue);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState("");
  const anchorRef = useRef<number | null>(null);
  const [rutasOpen, setRutasOpen] = useState(false);
  const [rutaDistrito, setRutaDistrito] = useState("");
  const [rutaActiva, setRutaActiva] = useState<string | null>(null);
  const rutaLayerRef = useRef<LayerGroup | null>(null);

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

  // Cambia datos de una medición desde su ficha del mapa (misma API que la tabla de mediciones).
  const saveMed = useCallback(async (id: string, patch: Record<string, unknown>): Promise<string | null> => {
    try {
      const response = await fetch(`/api/admin/mediciones?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return payload.error ?? "No se pudo guardar el cambio.";
      setMediciones((current) => current.map((item) => (item.id === id ? (payload.medicion as Medicion) : item)));
      if (payload.aviso) setToast(payload.aviso);
      return null;
    } catch {
      return "No se pudo conectar. Inténtalo de nuevo.";
    }
  }, []);

  // Lo mismo para una visita de la agenda (un compañero solo puede cambiar las suyas).
  const saveVisita = useCallback(async (id: string, patch: Record<string, unknown>): Promise<string | null> => {
    try {
      const response = await fetch(`/api/admin/visitas?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return payload.error ?? "No se pudo guardar el cambio.";
      setVisitas((current) => current.map((item) => (item.id === id ? (payload.visita as Visita) : item)));
      if (payload.aviso) setToast(payload.aviso);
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
          radius: isSelected ? 11 : 7,
          color: isSelected ? "#ffffff" : contact.color,
          weight: isSelected ? 4 : contact.weight,
          dashArray: isSelected ? undefined : contact.dashArray,
          fillColor: item.visitada ? COLOR_VISITED : COLOR_PENDING,
          fillOpacity: 0.75
        }).addTo(map);
        marker.bindTooltip(item.nombre);
        marker.on("click", () => setSelectedId(item.id));
        markersRef.current.set(item.id, marker);
      }
      // Lo importante (visitas y mediciones) se queda por encima de las agencias.
      medMarkersRef.current.forEach((marker) => marker.bringToFront());
      visitMarkersRef.current.forEach((marker) => marker.bringToFront());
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
          void saveMed(m.id, { estado: select.value }).then((error) => {
            select.disabled = false;
            if (error) {
              select.value = m.estado;
              feedback.textContent = error;
            }
          });
        });
        change.append(select);
        box.append(change, feedback);
        box.append(
          editorDireccion(
            m.direccion,
            (direccion) => saveMed(m.id, { direccion }),
            () => {
              map.closePopup();
              setPlacing({ kind: "med", id: m.id, label: `Medición ${formatNumero(m)}` });
            }
          )
        );
        marker.bindPopup(box);
        marker.bindTooltip(`${formatNumero(m)} · ${m.direccion}`);
        medMarkersRef.current.set(m.id, marker);
      }
      visitMarkersRef.current.forEach((marker) => marker.bringToFront());
    });
    return () => {
      cancelled = true;
    };
  }, [visibleMed, mapReady, saveMed]);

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
        box.append(
          editorDireccion(
            v.direccion,
            (direccion) => saveVisita(v.id, { direccion }),
            () => {
              map.closePopup();
              setPlacing({ kind: "visita", id: v.id, label: `Visita de ${v.cliente}` });
            }
          )
        );
        marker.bindPopup(box);
        marker.bindTooltip(`${v.hora} · ${v.cliente} · ${v.tecnico ?? "sin asignar"}`);
        visitMarkersRef.current.set(v.id, marker);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visibleVis, mapReady, saveVisita]);

  // Colocar a mano: el siguiente clic en el mapa fija el punto de la medición o la visita elegida.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !placing) return;
    const container = map.getContainer();
    container.style.cursor = "crosshair";
    const onClick = (event: LeafletMouseEvent) => {
      const patch = { lat: event.latlng.lat, lon: event.latlng.lng };
      const request = placing.kind === "med" ? saveMed(placing.id, patch) : saveVisita(placing.id, patch);
      void request.then((error) => setToast(error ?? "Punto colocado."));
      setPlacing(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlacing(null);
    };
    map.once("click", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      container.style.cursor = "";
      map.off("click", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [placing, mapReady, saveMed, saveVisita]);

  // El aviso de la esquina del mapa se quita solo.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 7000);
    return () => clearTimeout(timer);
  }, [toast]);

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

  // Rutas de reparto a pie: ~1 hora por distrito, solo con agencias aún sin visitar.
  const rutas = useMemo(() => (rutasOpen ? planificarRutas(items, rutaDistrito) : []), [rutasOpen, items, rutaDistrito]);
  const rutaKey = (ruta: Ruta) => `${ruta.distrito}#${ruta.numero}`;
  const rutaSeleccionada = rutas.find((ruta) => rutaKey(ruta) === rutaActiva) ?? null;

  // Dibuja la ruta elegida: línea con las paradas numeradas en orden.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled) return;
      rutaLayerRef.current?.remove();
      rutaLayerRef.current = null;
      if (!rutaSeleccionada) return;
      const puntos = rutaSeleccionada.paradas.map((p) => [p.lat, p.lon] as [number, number]);
      const capas: (import("leaflet").Layer)[] = [L.polyline(puntos, { color: "#f59e0b", weight: 4, opacity: 0.9, dashArray: "6 6" })];
      rutaSeleccionada.paradas.forEach((p, index) => {
        capas.push(
          L.circleMarker([p.lat, p.lon], { radius: 10, color: "#ffffff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1 })
            .bindTooltip(`${index + 1}. ${p.nombre}`, { permanent: true, direction: "top", offset: [0, -8] })
        );
      });
      rutaLayerRef.current = L.layerGroup(capas).addTo(map);
      map.fitBounds(puntos, { padding: [40, 40], maxZoom: 17 });
    });
    return () => {
      cancelled = true;
    };
  }, [rutaSeleccionada, mapReady]);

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

  // Selección de varias agencias de la lista: Ctrl+clic suma una, Mayús+clic suma un tramo.
  const selectedList = useMemo(() => listedItems.filter((item) => checked.has(item.id)), [listedItems, checked]);

  function onRowClick(event: React.MouseEvent, item: Inmobiliaria, index: number) {
    if (event.shiftKey && anchorRef.current !== null) {
      const from = Math.min(anchorRef.current, index);
      const to = Math.max(anchorRef.current, index);
      setChecked((current) => {
        const next = new Set(current);
        for (const entry of listedItems.slice(from, to + 1)) next.add(entry.id);
        return next;
      });
      return;
    }
    anchorRef.current = index;
    if (event.ctrlKey || event.metaKey || selectMode) {
      setChecked((current) => {
        const next = new Set(current);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      return;
    }
    focusItem(item);
  }

  async function applyBulk(change: { visitada: boolean } | { folletoEmail: boolean }, only?: string[]) {
    const ids = only ?? selectedList.map((item) => item.id);
    if (ids.length === 0) return;
    const what =
      "visitada" in change
        ? change.visitada ? "como visitadas" : "como NO visitadas"
        : change.folletoEmail ? "con el folleto enviado por email" : "sin el folleto enviado por email";
    const day = ("visitada" in change ? change.visitada : change.folletoEmail) ? ` (fecha ${formatDate(bulkDate)})` : "";
    if (!window.confirm(`¿Marcar ${ids.length} ${ids.length === 1 ? "agencia" : "agencias"} ${what}${day}?`)) return;
    setBulkBusy(true);
    setBulkMessage("");
    try {
      const response = await fetch("/api/admin/inmobiliarias", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, ...change, fecha: bulkDate })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setBulkMessage(payload.error ?? "No se pudo guardar el cambio.");
        return;
      }
      const updated = (payload.inmobiliarias ?? []) as Pick<Inmobiliaria, "id" | "visitada" | "fecha_visita" | "notas" | "folleto_email" | "fecha_folleto_email">[];
      const byId = new Map(updated.map((entry) => [entry.id, entry]));
      setItems((current) => current.map((item) => (byId.has(item.id) ? { ...item, ...byId.get(item.id) } : item)));
      setChecked(new Set());
      const skipped = Number(payload.omitidas) || 0;
      setBulkMessage(`Hecho: ${updated.length} ${updated.length === 1 ? "agencia marcada" : "agencias marcadas"}.${skipped ? ` ${skipped} sin email: no se marcaron.` : ""}`);
    } catch {
      setBulkMessage("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setBulkBusy(false);
    }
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
          <div className="space-y-2 border-b border-datum-line p-3 text-xs">
            <p className="font-semibold uppercase tracking-wide text-slate-400">Qué ver en el mapa</p>
            <div className="space-y-1">
              <LayerRow checked={showVisitas} color={COLOR_VISIT_CHIP} count={placedVis.length} label="Visitas próximas" onChange={setShowVisitas} />
              <LayerRow checked={showMedPending} color={COLOR_MED_PENDING} count={medCounts.pending} label="Mediciones pendientes" onChange={setShowMedPending} />
              <LayerRow checked={showMedDone} color={COLOR_MED_DONE} count={medCounts.done} label="Mediciones hechas" onChange={setShowMedDone} />
              <LayerRow checked={showAgencias} color={COLOR_PENDING} count={filtered.length} label="Inmobiliarias" onChange={setShowAgencias} />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                className="rounded bg-datum-cyan px-3 py-1.5 font-semibold text-datum-ink"
                onClick={() => { setSelectedId(null); setAdding(true); }}
                type="button"
              >
                + Añadir inmobiliaria
              </button>
              {visibleMed.length > 0 || visibleVis.length > 0 ? (
                <button className="rounded border border-datum-line px-3 py-1.5 text-datum-cyan hover:border-datum-cyan" onClick={fitMediciones} type="button">
                  Ver mediciones y visitas
                </button>
              ) : null}
              {showAgencias ? (
                <button
                  aria-pressed={selectMode}
                  className={`rounded border px-3 py-1.5 ${selectMode ? "border-datum-cyan bg-datum-cyan/10 text-white" : "border-datum-line text-slate-300 hover:border-datum-cyan"}`}
                  onClick={() => setSelectMode((on) => !on)}
                  title="En el ordenador también vale Ctrl+clic o Mayús+clic sobre la lista"
                  type="button"
                >
                  Seleccionar varias
                </button>
              ) : null}
              <button
                aria-pressed={rutasOpen}
                className={`rounded border px-3 py-1.5 ${rutasOpen ? "border-amber-400 bg-amber-400/10 text-white" : "border-datum-line text-slate-300 hover:border-amber-400"}`}
                onClick={() => { setRutasOpen((on) => !on); setRutaActiva(null); }}
                type="button"
              >
                Rutas de reparto
              </button>
            </div>
            {medCounts.unplaced > 0 ? <p className="text-slate-400">{medCounts.unplaced} pendientes sin ubicar en el mapa (dirección sin escribir o no encontrada).</p> : null}
            {upcomingVis.length > placedVis.length ? <p className="text-slate-400">{upcomingVis.length - placedVis.length} visitas próximas sin ubicar en el mapa (sin dirección o no encontrada).</p> : null}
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
          {showAgencias && (selectMode || selectedList.length > 0 || bulkMessage) ? (
            <div className="space-y-2 border-t border-datum-line bg-[#0c2236] p-3 text-xs">
              <p className="text-slate-200">
                <strong className="text-white">{selectedList.length}</strong> {selectedList.length === 1 ? "agencia elegida" : "agencias elegidas"}.
                <span className="text-slate-400"> Ctrl+clic suma una; Mayús+clic suma un tramo.</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="rounded border border-datum-line px-2 py-1 text-slate-200 hover:border-datum-cyan" onClick={() => setChecked(new Set(listedItems.map((item) => item.id)))} type="button">
                  Elegir las {listedItems.length} de la lista
                </button>
                <button className="rounded border border-datum-line px-2 py-1 text-slate-200 hover:border-datum-cyan disabled:opacity-50" disabled={selectedList.length === 0} onClick={() => setChecked(new Set())} type="button">
                  Quitar la selección
                </button>
              </div>
              <label className="flex items-center gap-2 text-slate-300">
                Fecha
                <input
                  className="rounded border border-datum-line bg-[#07111e] px-2 py-1 text-white [color-scheme:dark]"
                  max={todayValue()}
                  onChange={(event) => setBulkDate(event.target.value || todayValue())}
                  type="date"
                  value={bulkDate}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button className="rounded bg-datum-cyan px-2 py-1.5 font-semibold text-datum-ink disabled:opacity-50" disabled={bulkBusy || selectedList.length === 0} onClick={() => void applyBulk({ folletoEmail: true })} type="button">
                  Folleto enviado por email
                </button>
                <button className="rounded bg-emerald-500 px-2 py-1.5 font-semibold text-white disabled:opacity-50" disabled={bulkBusy || selectedList.length === 0} onClick={() => void applyBulk({ visitada: true })} type="button">
                  Visitadas
                </button>
                <button className="rounded border border-datum-line px-2 py-1.5 text-slate-300 disabled:opacity-50" disabled={bulkBusy || selectedList.length === 0} onClick={() => void applyBulk({ folletoEmail: false })} type="button">
                  Quitar «email enviado»
                </button>
                <button className="rounded border border-datum-line px-2 py-1.5 text-slate-300 disabled:opacity-50" disabled={bulkBusy || selectedList.length === 0} onClick={() => void applyBulk({ visitada: false })} type="button">
                  Quitar «visitada»
                </button>
              </div>
              {bulkMessage ? <p className="text-slate-200" role="status">{bulkMessage}</p> : null}
            </div>
          ) : null}
          {rutasOpen ? (
            <div className="space-y-2 border-t border-datum-line bg-[#241a08] p-3 text-xs">
              <p className="text-slate-200">
                Rutas a pie de <strong className="text-white">1 hora</strong> (andar + 5 min por agencia), por distrito y solo con agencias por visitar.
              </p>
              <select
                aria-label="Distrito de las rutas"
                className="w-full rounded border border-datum-line bg-[#07111e] px-2 py-2 text-sm text-white"
                onChange={(event) => { setRutaDistrito(event.target.value); setRutaActiva(null); }}
                value={rutaDistrito}
              >
                <option value="">Todos los distritos</option>
                {districts.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <ul className="max-h-60 space-y-1 overflow-y-auto">
                {rutas.map((ruta) => {
                  const activa = rutaKey(ruta) === rutaActiva;
                  return (
                    <li className={`rounded border ${activa ? "border-amber-400 bg-amber-400/10" : "border-datum-line"}`} key={rutaKey(ruta)}>
                      <button className="block w-full px-2 py-1.5 text-left" onClick={() => setRutaActiva(activa ? null : rutaKey(ruta))} type="button">
                        <span className="block font-semibold text-white">{ruta.distrito} · ruta {ruta.numero}</span>
                        <span className="block text-slate-400">
                          {ruta.paradas.length} {ruta.paradas.length === 1 ? "agencia" : "agencias"} · ~{ruta.minutos} min · {formatDistance(ruta.metros)} andando
                        </span>
                      </button>
                      {activa ? (
                        <div className="space-y-2 border-t border-datum-line px-2 py-2">
                          <ol className="list-decimal space-y-0.5 pl-5 text-slate-200">
                            {ruta.paradas.map((p) => (
                              <li key={p.id}>{p.nombre}<span className="text-slate-400"> · {p.direccion ?? "sin dirección"}</span></li>
                            ))}
                          </ol>
                          <div className="flex flex-wrap gap-2">
                            <a className="rounded bg-amber-400 px-2 py-1.5 font-semibold text-datum-ink" href={enlaceGoogleMaps(ruta.paradas)} rel="noreferrer" target="_blank">
                              Abrir en Google Maps
                            </a>
                            <button
                              className="rounded bg-emerald-500 px-2 py-1.5 font-semibold text-white disabled:opacity-50"
                              disabled={bulkBusy}
                              onClick={() => void applyBulk({ visitada: true }, ruta.paradas.map((p) => p.id))}
                              type="button"
                            >
                              Ruta hecha: marcar visitadas
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
                {rutas.length === 0 ? <li className="text-slate-400">No quedan agencias por visitar{rutaDistrito ? " en este distrito" : ""}.</li> : null}
              </ul>
              {bulkMessage ? <p className="text-slate-200" role="status">{bulkMessage}</p> : null}
            </div>
          ) : null}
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
            {listedItems.map((item, index) => (
              <li key={item.id}>
                <button
                  className={`flex w-full select-none items-start gap-2 border-b border-datum-line px-3 py-2 text-left text-sm hover:bg-white/5 ${checked.has(item.id) ? "bg-datum-cyan/15" : item.id === selectedId ? "bg-white/10" : ""}`}
                  onClick={(event) => onRowClick(event, item, index)}
                  type="button"
                >
                  {selectMode || checked.size > 0 ? (
                    <span aria-hidden="true" className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[11px] ${checked.has(item.id) ? "border-datum-cyan bg-datum-cyan text-datum-ink" : "border-slate-500"}`}>
                      {checked.has(item.id) ? "✓" : ""}
                    </span>
                  ) : null}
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
          {placing ? (
            <div className="absolute left-1/2 top-3 z-[1000] flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded border border-datum-cyan bg-[#091827] px-4 py-2 text-sm text-white shadow-xl" role="status">
              <span>Haz clic en el mapa donde está: <strong>{placing.label}</strong></span>
              <button className="text-datum-cyan" onClick={() => setPlacing(null)} type="button">Cancelar</button>
            </div>
          ) : toast ? (
            <div className="absolute left-1/2 top-3 z-[1000] flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded border border-datum-line bg-[#091827] px-4 py-2 text-sm text-slate-100 shadow-xl" role="status">
              <span>{toast}</span>
              <button aria-label="Cerrar aviso" className="text-slate-400" onClick={() => setToast("")} type="button">✕</button>
            </div>
          ) : null}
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

function LayerRow({ checked, color, count, label, onChange }: { checked: boolean; color: string; count: number; label: string; onChange: (value: boolean) => void }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 rounded border px-3 py-1.5 ${checked ? "border-datum-cyan/60 bg-datum-cyan/10 text-white" : "border-datum-line text-slate-400"}`}>
      <input checked={checked} className="sr-only" onChange={(event) => onChange(event.target.checked)} type="checkbox" />
      <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: checked ? color : "transparent", border: `2px solid ${color}` }} />
      <span className="flex-1">{label}</span>
      <span className="tabular-nums text-slate-400">{count}</span>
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
          <p className="text-lg font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span> <span className="text-sm font-normal tracking-normal text-slate-300">Mapa</span></p>
        </div>
        <nav className="flex items-center gap-4">
          <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin/mediciones">Mediciones</Link>
          <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin/agenda">Agenda</Link>
          {role === "equipo" ? (
            <>
              <Link className="text-xs text-slate-400 hover:text-datum-cyan" href="/admin">Calendario y blog</Link>
              <button className="text-xs text-slate-400 hover:text-datum-cyan" onClick={logout} type="button">Cerrar sesión</button>
            </>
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
