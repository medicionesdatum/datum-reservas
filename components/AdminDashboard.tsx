"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BlogPost } from "@/lib/blog-shared";
import { formatCurrency, hasRepresentation, services } from "@/lib/pricing";
import { getAllowedSlots } from "@/lib/availability";
import { buildReservationsCsv } from "@/lib/reservations-csv";

const AdminReviewsView = dynamic(() =>
  import("@/components/AdminReviewsView").then((module) => module.AdminReviewsView)
);
const AdminBlogView = dynamic(() =>
  import("@/components/AdminBlogView").then((module) => module.AdminBlogView)
);

type ReservationRow = {
  id: string;
  created_at: string;
  customer_name: string;
  email: string;
  phone: string;
  full_address: string;
  postal_code: string;
  property_floors?: number;
  requires_invoice?: boolean;
  billing_name?: string;
  billing_tax_id?: string;
  billing_address?: string;
  billing_postal_code?: string;
  billing_city?: string;
  service_id: keyof typeof services;
  surface: number;
  range_label: string;
  additional_plans: number;
  additional_sections: number;
  additional_elevations: number;
  representation: string;
  visit_date: string;
  visit_time: string;
  taxable_base: number;
  vat: number;
  total: number;
  deposit: number;
  pending_balance: number;
  payment_status: string;
  operational_status: string;
  deposit_payment_link?: string;
  final_payment_link?: string;
  adjusted_balance?: number | null;
  balance_adjustment_reason?: string | null;
  adjustment_payment_link?: string | null;
  notes?: string;
  internal_notes?: string;
  accepts_marketing?: boolean;
};

type BlockedSlot = {
  id: string;
  visit_date: string;
  visit_time: string;
  reason?: string;
  created_at?: string;
};

type DiscountCode = {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number;
  active: boolean;
  expires_at?: string | null;
  max_uses?: number | null;
  times_used: number;
  one_per_email?: boolean | null;
  min_taxable_base: number;
  created_at?: string;
};

type AdminView = "resumen" | "calendario" | "reservas" | "clientes" | "descuentos" | "blog" | "resenas" | "equipo" | "seguridad";

const statuses = [
  "nueva_solicitud", "pendiente_de_pago", "deposito_pagado", "reserva_confirmada",
  "visita_programada", "medicion_realizada", "en_procesamiento", "pendiente_de_saldo",
    "pagado_completo", "entregado", "pago_caducado", "cancelado", "reprogramado"
];

const statusLabels: Record<string, string> = {
  nueva_solicitud: "Nueva solicitud", pendiente_de_pago: "Pendiente de pago",
  deposito_pagado: "Depósito pagado", reserva_confirmada: "Reserva confirmada",
  visita_programada: "Visita programada", medicion_realizada: "Medición realizada",
  en_procesamiento: "En procesamiento", pendiente_de_saldo: "Pendiente de saldo",
  pagado_completo: "Pagado por completo", entregado: "Entregado", cancelado: "Cancelado",
    reprogramado: "Reprogramado", pendiente: "Pendiente", pago_caducado: "Pago caducado"
};

const viewTitles: Record<AdminView, string> = {
  resumen: "Resumen", calendario: "Calendario", reservas: "Reservas", clientes: "Clientes",
  descuentos: "Descuentos", blog: "Blog", resenas: "Reseñas", equipo: "Equipo", seguridad: "Cambiar clave"
};

type AdminRoleName = "admin" | "equipo";
type NavItem = { label: string } & ({ view: AdminView } | { href: string });
type NavGroup = { title: string; adminOnly?: boolean; items: NavItem[] };

// Menú lateral agrupado. El equipo técnico (rol "equipo") solo ve el primer grupo.
const navGroups: NavGroup[] = [
  {
    title: "Trabajo técnico",
    items: [
      { label: "Mapa", href: "/admin/inmobiliarias" },
      { label: "Agenda de visitas", href: "/admin/agenda" },
      { label: "Mediciones", href: "/admin/mediciones" },
      { label: "Calendario", view: "calendario" },
      { label: "Blog", view: "blog" },
      { label: "Reseñas", view: "resenas" }
    ]
  },
  {
    title: "Administración",
    adminOnly: true,
    items: [
      { label: "Resumen", view: "resumen" },
      { label: "Reservas", view: "reservas" },
      { label: "Clientes", view: "clientes" },
      { label: "Descuentos", view: "descuentos" }
    ]
  },
  {
    title: "Ajustes",
    adminOnly: true,
    items: [
      { label: "Equipo", view: "equipo" },
      { label: "Cambiar clave", view: "seguridad" }
    ]
  }
];

function formatStatus(status: string) {
  return statusLabels[status] ?? status.replaceAll("_", " ");
}

function todayValue() {
  return toDateValue(new Date());
}

export default function AdminDashboard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [discountCodes, setDiscountCodes] = useState<DiscountCode[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [view, setView] = useState<AdminView>("resumen");
  const [role, setRole] = useState<AdminRoleName>("admin");
  const [selectedId, setSelectedId] = useState("");

  async function loadDashboard(viaSession = false, sessionRole: AdminRoleName = "admin") {
    setIsLoading(true);
    setMessage("");
    const headers: Record<string, string> = viaSession ? {} : { "x-admin-email": email, "x-admin-password": password };
    let currentRole = sessionRole;
    if (!viaSession) {
      const login = await fetch("/api/admin/session", { method: "POST", headers }).catch(() => null);
      const info = login?.ok ? await login.json().catch(() => null) : null;
      if (info?.role === "equipo") currentRole = "equipo";
    }
    setRole(currentRole);

    // El equipo técnico solo carga lo suyo: bloqueos del calendario y blog. Reservas, cobros y descuentos son del propietario.
    if (currentRole === "equipo") {
      const [blockResponse, blogResponse] = await Promise.all([
        fetch("/api/admin/blocked-slots", { headers }),
        fetch("/api/admin/blog", { headers })
      ]);
      const blockPayload = await blockResponse.json();
      const blogPayload = await blogResponse.json();
      setIsLoading(false);
      if (!blockResponse.ok || !blogResponse.ok) {
        setMessage(blockPayload.error ?? blogPayload.error ?? "No se pudo acceder al panel.");
        return;
      }
      setReservations([]);
      setDiscountCodes([]);
      setBlockedSlots(blockPayload.blockedSlots ?? []);
      setBlogPosts(blogPayload.blogPosts ?? []);
      setView("calendario");
      setIsLoaded(true);
      return;
    }

    const [reservationResponse, blockResponse, discountResponse, blogResponse] = await Promise.all([
      fetch("/api/admin/reservations", { headers }),
      fetch("/api/admin/blocked-slots", { headers }),
      fetch("/api/admin/discount-codes", { headers }),
      fetch("/api/admin/blog", { headers })
    ]);
    const reservationPayload = await reservationResponse.json();
    const blockPayload = await blockResponse.json();
    const discountPayload = await discountResponse.json();
    const blogPayload = await blogResponse.json();
    setIsLoading(false);

    if (!reservationResponse.ok || !blockResponse.ok || !discountResponse.ok || !blogResponse.ok) {
      setMessage(reservationPayload.error ?? blockPayload.error ?? discountPayload.error ?? blogPayload.error ?? "No se pudo acceder al panel.");
      return;
    }

    setReservations(reservationPayload.reservations ?? []);
    setBlockedSlots(blockPayload.blockedSlots ?? []);
    setDiscountCodes(discountPayload.discountCodes ?? []);
    setBlogPosts(blogPayload.blogPosts ?? []);
    setSelectedId(reservationPayload.reservations?.[0]?.id ?? "");
    setIsLoaded(true);
    if (!viaSession) {
      // Deja una cookie de sesión para no volver a pedir la clave al recargar.
      await fetch("/api/admin/session", { method: "POST", headers }).catch(() => undefined);
    }
    if (reservationPayload.demo) {
      setMessage("Modo de demostración: conecta Supabase para guardar reservas y bloqueos reales.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/session")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.email) return;
        setEmail(payload.email);
        return loadDashboard(true, payload.role === "equipo" ? "equipo" : "admin");
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
    // Solo al abrir la página: restaura la sesión si la cookie sigue vigente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    setIsLoaded(false);
    setPassword("");
    setMessage("");
    setView("resumen");
    setRole("admin");
  }

  async function updateReservation(update: Partial<ReservationRow>) {
    const selected = reservations.find((reservation) => reservation.id === selectedId);
    if (!selected) return;
    const next = { ...selected, ...update };
    setReservations((current) => current.map((item) => item.id === next.id ? next : item));
    const response = await fetch("/api/admin/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password },
      body: JSON.stringify({
        id: next.id,
        operationalStatus: next.operational_status,
        paymentStatus: next.payment_status,
        internalNotes: next.internal_notes
      })
    });
    setMessage(response.ok ? "Cambios guardados." : "No se pudieron guardar los cambios.");
  }

  async function addBlock(visitDate: string, visitTime: string, reason: string) {
    const response = await fetch("/api/admin/blocked-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password },
      body: JSON.stringify({ visitDate, visitTime, reason })
    });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "No se pudo bloquear el horario.");
      return false;
    }
    setBlockedSlots((current) => [...current, payload.blockedSlot]);
    setMessage("Horario bloqueado correctamente.");
    return true;
  }

  async function removeBlock(id: string) {
    const response = await fetch(`/api/admin/blocked-slots?id=${id}`, {
      method: "DELETE",
      headers: { "x-admin-email": email, "x-admin-password": password }
    });
    if (!response.ok) {
      setMessage("No se pudo liberar el horario.");
      return;
    }
    setBlockedSlots((current) => current.filter((slot) => slot.id !== id));
    setMessage("Horario disponible de nuevo.");
  }

  async function createDiscountCode(input: {
    code: string;
    type: "percentage" | "fixed";
    value: number;
    expiresAt?: string;
    maxUses?: number;
    onePerEmail?: boolean;
    minTaxableBase?: number;
  }): Promise<string | null> {
    const response = await fetch("/api/admin/discount-codes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password },
      body: JSON.stringify(input)
    });
    const payload = await response.json();
    if (!response.ok) {
      const error = payload.error ?? "No se pudo crear el código.";
      setMessage(error);
      return error;
    }
    setDiscountCodes((current) => [payload.discountCode, ...current]);
    setMessage("Código de descuento creado.");
    return null;
  }

  async function updateDiscountCode(id: string, update: Record<string, unknown>): Promise<string | null> {
    const response = await fetch("/api/admin/discount-codes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password },
      body: JSON.stringify({ id, ...update })
    });
    const payload = await response.json();
    if (!response.ok) {
      const error = payload.error ?? "No se pudo actualizar el código.";
      setMessage(error);
      return error;
    }
    setDiscountCodes((current) => current.map((item) => item.id === id ? payload.discountCode : item));
    setMessage("Código actualizado.");
    return null;
  }

  async function deleteDiscountCode(id: string) {
    const response = await fetch(`/api/admin/discount-codes?id=${id}`, {
      method: "DELETE",
      headers: { "x-admin-email": email, "x-admin-password": password }
    });
    if (!response.ok) {
      setMessage("No se pudo eliminar el código.");
      return;
    }
    setDiscountCodes((current) => current.filter((item) => item.id !== id));
    setMessage("Código eliminado.");
  }

  if (isCheckingSession) {
    return <main className="grid min-h-screen place-items-center text-sm text-slate-400">Cargando...</main>;
  }

  if (!isLoaded) {
    return <AdminLogin email={email} password={password} message={message} isLoading={isLoading} onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={() => loadDashboard()} />;
  }

  return (
    <div className="min-h-screen bg-[#07111e] text-white lg:grid lg:grid-cols-[230px_1fr]">
      <aside className="border-b border-datum-line bg-[#091827] lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-5 lg:block lg:px-6 lg:py-7">
          <div>
            <p className="text-xl font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span></p>
            <p className="mt-1 text-xs text-slate-400">Centro de operaciones</p>
          </div>
          <div className="text-right lg:mt-8 lg:text-left">
            <Link className="block text-xs text-slate-400 hover:text-datum-cyan" href="/">Ver reservas públicas</Link>
            <button className="mt-2 text-xs text-slate-400 hover:text-datum-cyan" onClick={logout} type="button">Cerrar sesión</button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 lg:block lg:space-y-1 lg:px-4">
          {navGroups.filter((group) => !group.adminOnly || role === "admin").map((group) => (
            <div className="flex gap-1 lg:block lg:space-y-1" key={group.title}>
              <p className="hidden px-4 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 lg:block">{group.title}</p>
              {group.items.map((item) => {
                const base = "flex min-w-max items-center rounded px-4 py-3 text-sm transition lg:w-full";
                const idle = "text-slate-300 hover:bg-white/5 hover:text-white";
                if ("href" in item) {
                  return <Link className={`${base} ${idle}`} href={item.href} key={item.label}>{item.label}</Link>;
                }
                return (
                  <button
                    className={`${base} ${view === item.view ? "bg-datum-cyan text-datum-ink" : idle}`}
                    key={item.label}
                    onClick={() => setView(item.view)}
                    type="button"
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 px-4 py-6 md:px-8 lg:px-10 lg:py-8">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-datum-cyan">Administración</p>
            <h1 className="mt-2 text-3xl font-semibold">{viewTitles[view]}</h1>
          </div>
          <p className="text-sm capitalize text-slate-400">{new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</p>
        </header>

        {message ? <div className="mb-6 flex items-center justify-between gap-3 rounded border border-datum-line bg-datum-panel px-4 py-3 text-sm text-slate-200"><span>{message}</span><button aria-label="Cerrar mensaje" className="text-slate-400 hover:text-white" onClick={() => setMessage("")} type="button">×</button></div> : null}

        {view === "resumen" ? <Overview reservations={reservations} blockedSlots={blockedSlots} onOpenCalendar={() => setView("calendario")} /> : null}
        {view === "calendario" ? <AdminCalendar blockedSlots={blockedSlots} onAddBlock={addBlock} onRemoveBlock={removeBlock} /> : null}
        {view === "reservas" ? <ReservationsView reservations={reservations} selectedId={selectedId} onSelect={setSelectedId} onUpdate={updateReservation} email={email} password={password} setMessage={setMessage} /> : null}
        {view === "clientes" ? <ClientsView reservations={reservations} onOpenReservation={(id) => { setSelectedId(id); setView("reservas"); }} /> : null}
        {view === "descuentos" ? <DiscountCodesView discountCodes={discountCodes} onCreate={createDiscountCode} onUpdate={updateDiscountCode} onDelete={deleteDiscountCode} /> : null}
        {view === "blog" ? <AdminBlogView posts={blogPosts} email={email} password={password} onPostsChange={setBlogPosts} setMessage={setMessage} /> : null}
        {view === "resenas" ? <AdminReviewsView email={email} password={password} setMessage={setMessage} /> : null}
        {view === "equipo" ? <TeamView email={email} password={password} setMessage={setMessage} /> : null}
        {view === "seguridad" ? <PasswordChangeView email={email} password={password} onPasswordChanged={setPassword} /> : null}
      </main>
    </div>
  );
}

function AdminLogin({ email, password, message, isLoading, onEmailChange, onPasswordChange, onSubmit }: { email: string; password: string; message: string; isLoading: boolean; onEmailChange: (value: string) => void; onPasswordChange: (value: string) => void; onSubmit: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <section className="w-full max-w-sm">
        <p className="text-2xl font-semibold tracking-[0.12em]">DATUM<span className="text-datum-cyan">.</span></p>
        <p className="mt-2 text-sm text-slate-400">Centro de operaciones</p>
        <h1 className="mt-10 text-3xl font-semibold">Acceso administrativo</h1>
        <label className="mt-7 block">
          <span className="text-sm text-slate-300">Correo electrónico</span>
          <input autoComplete="username" className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3" onChange={(event) => onEmailChange(event.target.value)} type="email" value={email} />
        </label>
        <label className="mt-4 block">
          <span className="text-sm text-slate-300">Clave de administración</span>
          <PasswordInput autoComplete="current-password" onChange={onPasswordChange} onEnter={onSubmit} value={password} />
        </label>
        <button className="mt-4 w-full rounded bg-datum-cyan px-5 py-3 font-semibold text-datum-ink disabled:opacity-50" disabled={isLoading} onClick={onSubmit} type="button">{isLoading ? "Cargando..." : "Entrar"}</button>
        {message ? <p className="mt-4 text-sm text-red-200">{message}</p> : null}
      </section>
    </main>
  );
}

function PasswordInput({ value, onChange, onEnter, autoComplete }: { value: string; onChange: (value: string) => void; onEnter?: () => void; autoComplete: "current-password" | "new-password" }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative mt-2">
      <input autoComplete={autoComplete} className="focus-ring w-full rounded border border-datum-line bg-white py-3 pl-4 pr-12" onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => event.key === "Enter" && onEnter?.()} type={visible ? "text" : "password"} value={value} />
      <button aria-label={visible ? "Ocultar clave" : "Mostrar clave"} aria-pressed={visible} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-900" onClick={() => setVisible((current) => !current)} type="button">
        <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
          {visible ? (
            <>
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <path d="m1 1 22 22" />
            </>
          ) : (
            <>
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}

function PasswordChangeView({ email, password, onPasswordChanged }: { email: string; password: string; onPasswordChanged: (value: string) => void }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit() {
    if (newPassword !== confirmation) {
      setFeedback({ ok: false, text: "Las dos claves nuevas no coinciden." });
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    const response = await fetch("/api/admin/password", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password },
      body: JSON.stringify({ newPassword })
    });
    const payload = await response.json().catch(() => ({}));
    setIsSaving(false);

    if (!response.ok) {
      setFeedback({ ok: false, text: payload.error ?? "No se pudo cambiar la clave." });
      return;
    }
    onPasswordChanged(newPassword);
    setNewPassword("");
    setConfirmation("");
    setFeedback({ ok: true, text: "Clave actualizada. Úsala en tu próximo acceso." });
  }

  return (
    <section className="max-w-md rounded border border-datum-line bg-datum-panel p-6">
      <h2 className="text-xl font-semibold">Cambiar clave de administración</h2>
      <p className="mt-2 text-sm text-slate-400">Mínimo 12 caracteres. La clave nueva sustituye a la actual para todo el equipo con acceso al portal.</p>
      <label className="mt-6 block">
        <span className="text-sm text-slate-300">Nueva clave</span>
        <PasswordInput autoComplete="new-password" onChange={setNewPassword} value={newPassword} />
      </label>
      <label className="mt-4 block">
        <span className="text-sm text-slate-300">Repite la nueva clave</span>
        <PasswordInput autoComplete="new-password" onChange={setConfirmation} onEnter={submit} value={confirmation} />
      </label>
      <button className="mt-5 w-full rounded bg-datum-cyan px-5 py-3 font-semibold text-datum-ink disabled:opacity-50" disabled={isSaving || !newPassword || !confirmation} onClick={submit} type="button">{isSaving ? "Guardando..." : "Guardar nueva clave"}</button>
      {feedback ? <p className={`mt-4 text-sm ${feedback.ok ? "text-emerald-300" : "text-red-200"}`} role="status">{feedback.text}</p> : null}
    </section>
  );
}

function TeamView({ email, password, setMessage }: { email: string; password: string; setMessage: (message: string) => void }) {
  type Member = { email: string; nombre: string; activo: boolean; created_at: string };
  const headers = { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password };
  const [members, setMembers] = useState<Member[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetFor, setResetFor] = useState("");
  const [resetPassword, setResetPassword] = useState("");

  async function reload() {
    const response = await fetch("/api/admin/equipo", { headers, cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) {
      setMembers(payload.members ?? []);
      setTableMissing(Boolean(payload.tableMissing));
    }
    setLoaded(true);
  }

  useEffect(() => {
    // Carga inicial de la lista de compañeros.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    setIsSaving(true);
    setFeedback(null);
    const response = await fetch("/api/admin/equipo", { method: "POST", headers, body: JSON.stringify({ email: newEmail, nombre: newName, password: newPassword }) });
    const payload = await response.json().catch(() => ({}));
    setIsSaving(false);
    if (!response.ok) {
      setFeedback({ ok: false, text: payload.error ?? "No se pudo crear el acceso." });
      return;
    }
    setFeedback({ ok: true, text: `Acceso creado para ${newEmail.trim().toLowerCase()}. Pásale la clave por un canal privado.` });
    setNewEmail("");
    setNewName("");
    setNewPassword("");
    await reload();
  }

  async function patch(memberEmail: string, body: Record<string, unknown>, okText: string) {
    const response = await fetch(`/api/admin/equipo?email=${encodeURIComponent(memberEmail)}`, { method: "PATCH", headers, body: JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload.error ?? "No se pudo guardar el cambio.");
      return false;
    }
    setMessage(okText);
    await reload();
    return true;
  }

  async function remove(memberEmail: string) {
    if (!window.confirm(`¿Eliminar el acceso de ${memberEmail}? Dejará de poder entrar.`)) return;
    const response = await fetch(`/api/admin/equipo?email=${encodeURIComponent(memberEmail)}`, { method: "DELETE", headers });
    if (!response.ok) {
      setMessage("No se pudo eliminar el acceso.");
      return;
    }
    setMessage(`Acceso de ${memberEmail} eliminado.`);
    await reload();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <section className="rounded border border-datum-line bg-datum-panel p-6">
        <h2 className="text-xl font-semibold">Compañeros con acceso limitado</h2>
        <p className="mt-2 text-sm text-slate-400">Pueden usar el mapa de inmobiliarias, la agenda de visitas, las mediciones, el calendario, el blog y las reseñas. No ven reservas, cobros ni descuentos, ni gestionan el equipo.</p>
        {tableMissing ? <p className="mt-4 rounded border border-amber-400/40 p-3 text-sm text-amber-200">Falta ejecutar la migración admin_equipo en Supabase.</p> : null}
        <ul className="mt-5 divide-y divide-datum-line">
          {loaded && members.length === 0 ? <li className="py-4 text-sm text-slate-400">Todavía no hay compañeros.</li> : null}
          {members.map((member) => (
            <li className="py-4" key={member.email}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{member.nombre || member.email}</p>
                  <p className="text-xs text-slate-400">{member.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded px-2 py-1 ${member.activo ? "bg-emerald-400/15 text-emerald-200" : "bg-red-400/15 text-red-200"}`}>{member.activo ? "Activo" : "Desactivado"}</span>
                  <button className="rounded border border-datum-line px-3 py-1.5 text-slate-200 hover:border-datum-cyan" onClick={() => patch(member.email, { activo: !member.activo }, member.activo ? "Acceso desactivado." : "Acceso activado.")} type="button">{member.activo ? "Desactivar" : "Activar"}</button>
                  <button className="rounded border border-datum-line px-3 py-1.5 text-slate-200 hover:border-datum-cyan" onClick={() => { setResetFor(resetFor === member.email ? "" : member.email); setResetPassword(""); }} type="button">Nueva clave</button>
                  <button className="rounded border border-red-400/40 px-3 py-1.5 text-red-200 hover:bg-red-400/10" onClick={() => remove(member.email)} type="button">Eliminar</button>
                </div>
              </div>
              {resetFor === member.email ? (
                <div className="mt-3 max-w-sm">
                  <PasswordInput autoComplete="new-password" onChange={setResetPassword} value={resetPassword} />
                  <button className="mt-3 rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink disabled:opacity-50" disabled={resetPassword.length < 12} onClick={async () => { if (await patch(member.email, { password: resetPassword }, "Clave cambiada. Sus sesiones abiertas se han cerrado.")) { setResetFor(""); setResetPassword(""); } }} type="button">Guardar clave</button>
                  <p className="mt-2 text-xs text-slate-400">Mínimo 12 caracteres.</p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="h-fit rounded border border-datum-line bg-datum-panel p-6">
        <h2 className="text-xl font-semibold">Crear acceso</h2>
        <p className="mt-2 text-sm text-slate-400">Entra desde la misma página de acceso del panel con su correo y esta clave.</p>
        <label className="mt-5 block">
          <span className="text-sm text-slate-300">Nombre</span>
          <input className="mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 outline-none focus:border-datum-cyan" maxLength={80} onChange={(event) => setNewName(event.target.value)} value={newName} />
        </label>
        <label className="mt-4 block">
          <span className="text-sm text-slate-300">Correo</span>
          <input autoComplete="off" className="mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 outline-none focus:border-datum-cyan" onChange={(event) => setNewEmail(event.target.value)} type="email" value={newEmail} />
        </label>
        <label className="mt-4 block">
          <span className="text-sm text-slate-300">Clave (mínimo 12 caracteres)</span>
          <PasswordInput autoComplete="new-password" onChange={setNewPassword} onEnter={create} value={newPassword} />
          {newPassword.length > 0 && newPassword.length < 12 ? (
            <span className="mt-2 block text-xs text-amber-200" role="status">
              Faltan {12 - newPassword.length} {12 - newPassword.length === 1 ? "carácter" : "caracteres"} para llegar al mínimo de 12.
            </span>
          ) : null}
        </label>
        <button className="mt-5 w-full rounded bg-datum-cyan px-5 py-3 font-semibold text-datum-ink disabled:opacity-50" disabled={isSaving || !newEmail || newPassword.length < 12} onClick={create} type="button">{isSaving ? "Creando..." : "Crear acceso"}</button>
        {feedback ? <p className={`mt-4 text-sm ${feedback.ok ? "text-emerald-300" : "text-red-200"}`} role="status">{feedback.text}</p> : null}
      </section>
    </div>
  );
}

function Overview({ reservations, blockedSlots, onOpenCalendar }: { reservations: ReservationRow[]; blockedSlots: BlockedSlot[]; onOpenCalendar: () => void }) {
  const today = todayValue();
  const active = reservations.filter((item) => !["cancelado", "reprogramado", "pago_caducado"].includes(item.operational_status));
  const todayAppointments = active.filter((item) => item.visit_date === today);
  const upcoming = active.filter((item) => item.visit_date >= today).sort(sortByVisit).slice(0, 6);
  const revenue = reservations.filter((item) => item.payment_status === "pagado_completo").reduce((sum, item) => sum + Number(item.total), 0);
  const deposits = reservations.filter((item) => ["deposito_pagado", "pagado_completo"].includes(item.payment_status)).reduce((sum, item) => sum + Number(item.deposit), 0);
  const pending = active.filter((item) => item.payment_status === "pendiente").length;
  const conversion = active.length ? Math.round((active.filter((item) => item.payment_status !== "pendiente").length / active.length) * 100) : 0;

  return (
    <div className="space-y-7">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Citas de hoy" value={String(todayAppointments.length)} hint={`${upcoming.length} próximas`} />
        <Metric label="Reservas totales" value={String(reservations.length)} hint={`${active.length} activas`} />
        <Metric label="Depósitos cobrados" value={formatCurrency(deposits)} hint={`${pending} pendientes`} />
        <Metric label="Ingresos completados" value={formatCurrency(revenue)} hint="Pagos completos" />
        <Metric label="Confirmación" value={`${conversion}%`} hint="Reservas con pago" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="border-t border-datum-line pt-5">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Próximas citas</h2><button className="text-sm text-datum-cyan" onClick={onOpenCalendar} type="button">Abrir calendario</button></div>
          <div className="mt-4 divide-y divide-datum-line">
            {upcoming.map((item) => <AppointmentRow key={item.id} reservation={item} />)}
            {!upcoming.length ? <Empty text="Todavía no hay citas próximas." /> : null}
          </div>
        </div>
        <div className="border-t border-datum-line pt-5">
          <h2 className="text-lg font-semibold">Actividad operativa</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <DataLine label="Horarios bloqueados" value={String(blockedSlots.filter((item) => item.visit_date >= today).length)} />
            <DataLine label="Saldos pendientes" value={formatCurrency(active.reduce((sum, item) => item.payment_status === "pagado_completo" ? sum : sum + Number(item.pending_balance), 0))} />
            <DataLine label="Mediciones realizadas" value={String(reservations.filter((item) => ["medicion_realizada", "en_procesamiento", "entregado"].includes(item.operational_status)).length)} />
            <DataLine label="Trabajos entregados" value={String(reservations.filter((item) => item.operational_status === "entregado").length)} />
          </dl>
        </div>
      </section>
    </div>
  );
}

type CalendarReservation = Pick<ReservationRow, "id" | "customer_name" | "service_id" | "full_address" | "visit_date" | "visit_time" | "operational_status">;
type CalendarVisita = { id: string; cliente: string; direccion: string | null; fecha: string; hora: string; hora_fin: string | null; tecnico: string | null };

function AdminCalendar({ blockedSlots, onAddBlock, onRemoveBlock }: { blockedSlots: BlockedSlot[]; onAddBlock: (date: string, time: string, reason: string) => Promise<boolean>; onRemoveBlock: (id: string) => void }) {
  const [reservations, setReservations] = useState<CalendarReservation[]>([]);
  const [visitas, setVisitas] = useState<CalendarVisita[]>([]);
  const [loadError, setLoadError] = useState("");
  const [selectedDate, setSelectedDate] = useState(todayValue());

  // Reservas web y visitas de la agenda: se vuelven a pedir al abrir el calendario y cuando cambian los bloqueos.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/calendario", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("No se pudo cargar el calendario."))))
      .then((payload) => {
        if (cancelled) return;
        setReservations(payload.reservations ?? []);
        setVisitas(payload.visitas ?? []);
        setLoadError("");
      })
      .catch((error: Error) => {
        if (!cancelled) setLoadError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [blockedSlots]);

  const [blockTime, setBlockTime] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [isBlocking, setIsBlocking] = useState(false);
  const initial = new Date(`${selectedDate}T12:00:00`);
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const days = getCalendarDays(month);
  const dayReservations = reservations.filter((item) => item.visit_date === selectedDate && !["cancelado", "reprogramado", "pago_caducado"].includes(item.operational_status)).sort(sortByVisit);
  const dayVisits = visitas.filter((item) => item.fecha === selectedDate).sort((a, b) => a.hora.localeCompare(b.hora));
  const dayBlocks = blockedSlots.filter((item) => item.visit_date === selectedDate).sort((a, b) => a.visit_time.localeCompare(b.visit_time));
  const monthLabel = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(month);
  const slots = getAllowedSlots(selectedDate);

  function openBlockForm(time: string) {
    setBlockTime(time);
    setBlockReason("");
  }

  function closeBlockForm() {
    if (isBlocking) return;
    setBlockTime("");
    setBlockReason("");
  }

  async function submitBlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockTime) return;

    setIsBlocking(true);
    const created = await onAddBlock(selectedDate, blockTime, blockReason.trim());
    setIsBlocking(false);
    if (created) closeBlockForm();
  }

  return (
    <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section>
        <div className="flex items-center justify-between gap-4 border-b border-datum-line pb-4">
          <button aria-label="Mes anterior" className="calendar-arrow" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))} type="button">‹</button>
          <h2 className="font-semibold capitalize">{monthLabel}</h2>
          <button aria-label="Mes siguiente" className="calendar-arrow" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))} type="button">›</button>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-px overflow-hidden rounded border border-datum-line bg-datum-line">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((label) => <div className="bg-[#0a1726] py-3 text-center text-xs font-semibold text-slate-400" key={label}>{label}</div>)}
          {days.map((day) => {
            const value = toDateValue(day);
            const current = day.getMonth() === month.getMonth();
            const appointments = reservations.filter((item) => item.visit_date === value && !["cancelado", "reprogramado", "pago_caducado"].includes(item.operational_status)).length;
            const blocks = blockedSlots.filter((item) => item.visit_date === value).length;
            const agendaVisits = visitas.filter((item) => item.fecha === value).length;
            return (
              <button className={`min-h-24 bg-[#0b1929] p-2 text-left transition hover:bg-[#10243a] ${selectedDate === value ? "ring-2 ring-inset ring-datum-cyan" : ""} ${current ? "" : "opacity-35"}`} key={value} onClick={() => setSelectedDate(value)} type="button">
                <span className={`flex size-7 items-center justify-center rounded text-sm ${value === todayValue() ? "bg-datum-cyan font-bold text-datum-ink" : "text-slate-300"}`}>{day.getDate()}</span>
                {appointments ? <span className="mt-2 block rounded bg-cyan-400/15 px-2 py-1 text-xs text-cyan-200">{appointments} {appointments === 1 ? "cita" : "citas"}</span> : null}
                {agendaVisits ? <span className="mt-1 block rounded bg-emerald-400/10 px-2 py-1 text-xs text-emerald-200">{agendaVisits} {agendaVisits === 1 ? "visita" : "visitas"}</span> : null}
                {blocks ? <span className="mt-1 block rounded bg-rose-400/10 px-2 py-1 text-xs text-rose-200">{blocks} {blocks === 1 ? "bloqueo" : "bloqueos"}</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <aside className="border-t border-datum-line pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-datum-cyan">Agenda del día</p>
        <h2 className="mt-2 text-xl font-semibold capitalize">{formatLongDate(selectedDate)}</h2>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
          <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-datum-cyan" />Reserva</span>
          <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-emerald-300" />Visita de la agenda</span>
          <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-rose-300" />Bloqueo</span>
          <span className="flex items-center gap-2"><i className="size-2 rounded-full border border-slate-500" />Libre</span>
        </div>

        {slots.length ? (
          <div className="mt-5 overflow-hidden rounded border border-datum-line">
            {slots.map((slot) => {
              const reservation = dayReservations.find((item) => item.visit_time === slot);
              const blocked = dayBlocks.find((item) => item.visit_time === slot);

              if (reservation) {
                return (
                  <div className="grid min-h-20 grid-cols-[64px_1fr] border-b border-datum-line bg-datum-cyan/10 last:border-b-0" key={slot}>
                    <time className="border-r border-datum-line px-3 py-4 text-sm font-semibold text-datum-cyan">{slot}</time>
                    <div className="px-4 py-3">
                      <p className="font-semibold text-white">{reservation.customer_name}</p>
                      <p className="mt-1 text-xs text-slate-400">{services[reservation.service_id]?.shortName} · {reservation.full_address}</p>
                    </div>
                  </div>
                );
              }

              if (blocked) {
                return (
                  <div className="grid min-h-20 grid-cols-[64px_1fr] border-b border-datum-line bg-rose-400/10 last:border-b-0" key={slot}>
                    <time className="border-r border-datum-line px-3 py-4 text-sm font-semibold text-rose-200">{slot}</time>
                    <div className="flex items-start justify-between gap-3 px-4 py-3">
                      <div><p className="font-semibold text-rose-100">Bloqueado</p><p className="mt-1 text-xs text-slate-400">{blocked.reason || "No disponible"}</p></div>
                      <button className="text-xs font-semibold text-rose-200 hover:text-white" onClick={() => onRemoveBlock(blocked.id)} type="button">Liberar</button>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  aria-label={`Bloquear ${slot}`}
                  className="grid min-h-20 w-full grid-cols-[64px_1fr] border-b border-datum-line bg-white/[0.015] text-left transition last:border-b-0 hover:bg-white/[0.06]"
                  key={slot}
                  onClick={() => openBlockForm(slot)}
                  type="button"
                >
                  <time className="h-full border-r border-datum-line px-3 py-4 text-sm font-semibold text-slate-300">{slot}</time>
                  <span className="px-4 py-4 text-sm text-slate-500">Libre · Pulsar para bloquear</span>
                </button>
              );
            })}
          </div>
        ) : <p className="mt-6 rounded border border-datum-line py-8 text-center text-sm text-slate-500">Este día no tiene horario de atención.</p>}

        {loadError ? <p className="mt-4 text-sm text-red-200" role="alert">{loadError}</p> : null}

        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">Visitas de la agenda</p>
          {dayVisits.length ? (
            <ul className="mt-3 overflow-hidden rounded border border-datum-line">
              {dayVisits.map((visit) => (
                <li className="grid grid-cols-[88px_1fr] border-b border-datum-line bg-emerald-400/5 last:border-b-0" key={visit.id}>
                  <time className="border-r border-datum-line px-3 py-3 text-sm font-semibold text-emerald-200">{visit.hora}{visit.hora_fin ? `–${visit.hora_fin}` : ""}</time>
                  <div className="px-4 py-3">
                    <p className="font-semibold text-white">{visit.cliente}</p>
                    <p className="mt-1 text-xs text-slate-400">{[visit.direccion, visit.tecnico].filter(Boolean).join(" · ")}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-slate-500">Ninguna visita programada este día.</p>}
        </div>
      </aside>

      {blockTime ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#020812]/80 px-4" onMouseDown={(event) => event.target === event.currentTarget && closeBlockForm()}>
          <section aria-labelledby="block-form-title" aria-modal="true" className="w-full max-w-md rounded border border-datum-line bg-[#0b1929] p-6 shadow-2xl" role="dialog">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-datum-cyan">Nuevo bloqueo</p>
            <h2 className="mt-2 text-xl font-semibold" id="block-form-title">{formatLongDate(selectedDate)} · {blockTime}</h2>
            <form className="mt-5" onSubmit={submitBlock}>
              <label className="block">
                <span className="text-sm text-slate-300">Razón del bloqueo</span>
                <textarea
                  autoFocus
                  className="focus-ring mt-2 min-h-28 w-full rounded border border-datum-line bg-white px-3 py-3 text-datum-ink"
                  maxLength={500}
                  onChange={(event) => setBlockReason(event.target.value)}
                  placeholder="Ej.: reunión interna, festivo o mantenimiento"
                  value={blockReason}
                />
              </label>
              <p className="mt-2 text-xs text-slate-500">La razón será visible en la agenda administrativa.</p>
              <div className="mt-6 flex justify-end gap-3">
                <button className="rounded border border-datum-line px-4 py-2 text-sm text-slate-300 hover:text-white disabled:opacity-50" disabled={isBlocking} onClick={closeBlockForm} type="button">Cancelar</button>
                <button className="rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink disabled:opacity-50" disabled={isBlocking} type="submit">{isBlocking ? "Bloqueando..." : "Confirmar bloqueo"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function ReservationsView({ reservations, selectedId, onSelect, onUpdate, email, password, setMessage }: { reservations: ReservationRow[]; selectedId: string; onSelect: (id: string) => void; onUpdate: (update: Partial<ReservationRow>) => void; email: string; password: string; setMessage: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("todos");
  const filtered = reservations.filter((item) => (filter === "todos" || item.operational_status === filter) && `${item.customer_name} ${item.email} ${item.phone}`.toLowerCase().includes(query.toLowerCase()));
  const selected = reservations.find((item) => item.id === selectedId) ?? filtered[0];

  async function generateFinalPayment() {
    if (!selected) return;
    // La pestaña se abre al pulsar para que el navegador no la bloquee; después se redirige al enlace de Square.
    const checkoutWindow = window.open("about:blank", "_blank");
    try {
      const response = await fetch("/api/admin/final-payment", { method: "POST", headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password }, body: JSON.stringify({ id: selected.id }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.checkoutUrl !== "string") {
        checkoutWindow?.close();
        return setMessage(payload.error ?? "No se pudo generar el enlace.");
      }
      onUpdate({ final_payment_link: payload.checkoutUrl, operational_status: "pendiente_de_saldo" });
      if (checkoutWindow) {
        checkoutWindow.opener = null;
        checkoutWindow.location.href = payload.checkoutUrl;
      } else {
        setMessage("Enlace generado. Ábrelo con «Abrir enlace del saldo».");
      }
    } catch {
      checkoutWindow?.close();
      setMessage("No se pudo generar el enlace.");
    }
  }

  async function clearAdjustment() {
    if (!selected) return;
    if (!window.confirm(`¿Borrar el ajuste de ${selected.customer_name}? Se cerrará su enlace de Square y el cobro volverá al saldo pendiente (${formatCurrency(Number(selected.pending_balance))}).`)) return;
    const response = await fetch("/api/admin/balance-adjustment", { method: "DELETE", headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password }, body: JSON.stringify({ id: selected.id }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return setMessage(payload.error ?? "No se pudo borrar el ajuste.");
    await onUpdate({ adjusted_balance: null, balance_adjustment_reason: null, adjustment_payment_link: null, ...(payload.clearedFinalLink ? { final_payment_link: undefined } : {}) });
    setMessage(`Ajuste borrado. El cobro vuelve al saldo pendiente (${formatCurrency(Number(selected.pending_balance))}).`);
  }

  async function adjustBalance(amount: number, reason: string) {
    if (!selected) return false;
    // Se abre al pulsar para que el navegador no bloquee la pestaña; después se redirige al enlace del ajuste.
    const checkoutWindow = window.open("about:blank", "_blank");
    try {
      const response = await fetch("/api/admin/balance-adjustment", { method: "POST", headers: { "Content-Type": "application/json", "x-admin-email": email, "x-admin-password": password }, body: JSON.stringify({ id: selected.id, amount, reason }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.checkoutUrl !== "string") {
        checkoutWindow?.close();
        setMessage(payload.error ?? "No se pudo generar el ajuste.");
        return false;
      }
      onUpdate({ adjusted_balance: payload.adjusted_balance, balance_adjustment_reason: payload.balance_adjustment_reason, adjustment_payment_link: payload.checkoutUrl, operational_status: "pendiente_de_saldo" });
      if (checkoutWindow) {
        checkoutWindow.opener = null;
        checkoutWindow.location.href = payload.checkoutUrl;
      } else {
        setMessage("Enlace de ajuste generado. Ábrelo con «Abrir enlace del ajuste».");
      }
      return true;
    } catch {
      checkoutWindow?.close();
      setMessage("No se pudo generar el ajuste.");
      return false;
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <aside>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          <input className="rounded border border-datum-line bg-white px-3 py-3 text-sm" onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cliente, email o teléfono" value={query} />
          <select className="rounded border border-datum-line bg-white px-3 py-3 text-sm" onChange={(event) => setFilter(event.target.value)} value={filter}><option value="todos">Todos los estados</option>{statuses.map((status) => <option key={status} value={status}>{formatStatus(status)}</option>)}</select>
        </div>
        <div className="mt-4 max-h-[65vh] space-y-2 overflow-y-auto pr-1">
          {filtered.map((item) => <button className={`w-full rounded border p-4 text-left ${selected?.id === item.id ? "border-datum-cyan bg-datum-cyan/10" : "border-datum-line bg-white/[0.03] hover:border-slate-500"}`} key={item.id} onClick={() => onSelect(item.id)} type="button"><div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.customer_name}</p><span className="text-xs text-datum-cyan">{item.visit_time}</span></div><p className="mt-1 text-sm text-slate-400">{formatShortDate(item.visit_date)} · {services[item.service_id]?.shortName}</p><p className="mt-3 text-xs text-slate-500">{formatStatus(item.operational_status)}</p></button>)}
          {!filtered.length ? <Empty text="No hay reservas con estos filtros." /> : null}
        </div>
      </aside>
      <section className="min-w-0 border-t border-datum-line pt-6 xl:border-l xl:border-t-0 xl:pl-7 xl:pt-0">
        {selected ? <ReservationDetail key={selected.id} reservation={selected} onUpdate={onUpdate} onFinalPayment={generateFinalPayment} onBalanceAdjustment={adjustBalance} onClearAdjustment={clearAdjustment} /> : <Empty text="Selecciona una reserva para ver sus detalles." />}
      </section>
    </div>
  );
}

function BalanceAdjustmentForm({ pendingBalance, onSubmit, onCancel }: { pendingBalance: number; onSubmit: (amount: number, reason: string) => Promise<boolean>; onCancel: () => void }) {
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const amount = Number(amountText.trim().replace(",", "."));
  const hasAmount = amountText.trim() !== "" && Number.isFinite(amount);
  const difference = hasAmount ? Math.round((amount - pendingBalance) * 100) / 100 : 0;

  async function submit() {
    setIsSaving(true);
    const saved = await onSubmit(amount, reason);
    setIsSaving(false);
    if (saved) onCancel();
  }

  return (
    <div className="mt-6 border-l-4 border-datum-cyan bg-white/[0.03] p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-datum-cyan">Ajuste de importe</p>
      <p className="mt-2 text-sm text-slate-400">Escribe el importe real a cobrar por Square, mayor o menor que el saldo pendiente ({formatCurrency(pendingBalance)}). Se crea un enlace aparte («Abrir enlace del ajuste»); el enlace del saldo sigue cobrando el saldo pendiente.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[200px_1fr]">
        <label className="block text-sm"><span className="text-slate-300">Importe a cobrar (€)</span><input className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3" inputMode="decimal" onChange={(event) => setAmountText(event.target.value)} placeholder="0,00" value={amountText} /></label>
        <label className="block text-sm"><span className="text-slate-300">Motivo (obligatorio)</span><input className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3" maxLength={200} onChange={(event) => setReason(event.target.value)} placeholder="Ej. superficie real mayor a la declarada" value={reason} /></label>
      </div>
      {hasAmount ? <p className="mt-3 text-sm text-slate-300">Nuevo importe: <strong>{formatCurrency(amount)}</strong> · {difference === 0 ? "igual al saldo pendiente" : `${difference > 0 ? "+" : "−"}${formatCurrency(Math.abs(difference))} respecto al saldo pendiente`}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="rounded bg-datum-cyan px-4 py-3 text-sm font-semibold text-datum-ink disabled:opacity-50" disabled={isSaving || !hasAmount || reason.trim().length < 5} onClick={submit} type="button">{isSaving ? "Generando..." : "Generar enlace de ajuste"}</button>
        <button className="rounded border border-datum-line px-4 py-3 text-sm text-slate-300" disabled={isSaving} onClick={onCancel} type="button">Cancelar</button>
      </div>
    </div>
  );
}

function TransferInfoPanel({ amount, reference, onClose }: { amount: number; reference: string; onClose: () => void }) {
  const [copied, setCopied] = useState("");
  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied("");
    }
  }

  return (
    <div className="mt-6 border-l-4 border-datum-cyan bg-white/[0.03] p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-datum-cyan">2º pago por transferencia</p>
      <p className="mt-2 text-sm text-slate-400">Solo informativo: no genera ningún cobro ni cambia estados. Administración envía los datos bancarios directamente al cliente. Cuando llegue la transferencia, cambia el estado de pago a «Pagado por completo».</p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded border border-datum-line p-4"><dt className="text-xs uppercase tracking-[0.14em] text-slate-400">Importe a transferir</dt><dd className="mt-2 flex items-center justify-between gap-3 font-semibold">{formatCurrency(amount)}<button className="text-xs font-normal text-datum-cyan" onClick={() => copy("importe", amount.toFixed(2).replace(".", ","))} type="button">{copied === "importe" ? "Copiado" : "Copiar"}</button></dd></div>
        <div className="rounded border border-datum-line p-4"><dt className="text-xs uppercase tracking-[0.14em] text-slate-400">Referencia de la reserva</dt><dd className="mt-2 flex items-center justify-between gap-3 font-semibold">{reference}<button className="text-xs font-normal text-datum-cyan" onClick={() => copy("referencia", reference)} type="button">{copied === "referencia" ? "Copiado" : "Copiar"}</button></dd></div>
      </dl>
      <button className="mt-4 rounded border border-datum-line px-4 py-3 text-sm text-slate-300" onClick={onClose} type="button">Cerrar</button>
    </div>
  );
}

function ReservationDetail({ reservation, onUpdate, onFinalPayment, onBalanceAdjustment, onClearAdjustment }: { reservation: ReservationRow; onUpdate: (update: Partial<ReservationRow>) => void; onFinalPayment: () => void; onBalanceAdjustment: (amount: number, reason: string) => Promise<boolean>; onClearAdjustment: () => void }) {
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const pendingBalance = Number(reservation.pending_balance);
  // Importe real a cobrar: el del ajuste si existe; si no, el saldo pendiente.
  const amountToCollect = reservation.adjusted_balance != null ? Number(reservation.adjusted_balance) : pendingBalance;
  const additionalCount = reservation.additional_plans + reservation.additional_sections + reservation.additional_elevations;
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs text-datum-cyan">{reservation.id}</p><h2 className="mt-2 text-2xl font-semibold">{reservation.customer_name}</h2><p className="mt-2 text-sm text-slate-400">{reservation.email} · {reservation.phone}</p></div><div className="flex flex-wrap gap-3">{reservation.payment_status !== "pagado_completo" ? <button className="rounded border border-datum-line px-4 py-3 text-sm font-semibold text-slate-200" onClick={() => { setShowTransfer((current) => !current); setIsAdjusting(false); }} type="button">2º pago transferencia</button> : null}{reservation.payment_status !== "pagado_completo" ? <button className="rounded border border-datum-cyan px-4 py-3 text-sm font-semibold text-datum-cyan" onClick={() => { setIsAdjusting((current) => !current); setShowTransfer(false); }} type="button">Modificación / ajuste</button> : null}{reservation.payment_status !== "pagado_completo" && (reservation.adjusted_balance != null || reservation.adjustment_payment_link) ? <button className="rounded border border-red-300/50 px-4 py-3 text-sm font-semibold text-red-200" onClick={onClearAdjustment} type="button">Borrar ajuste</button> : null}<button className="rounded bg-datum-cyan px-4 py-3 text-sm font-semibold text-datum-ink" onClick={onFinalPayment} type="button">Generar saldo en Square</button></div></div>
      {showTransfer ? <TransferInfoPanel amount={amountToCollect} onClose={() => setShowTransfer(false)} reference={reservation.id.slice(0, 8).toUpperCase()} /> : null}
      {isAdjusting ? <BalanceAdjustmentForm pendingBalance={pendingBalance} onCancel={() => setIsAdjusting(false)} onSubmit={onBalanceAdjustment} /> : null}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Servicio" value={services[reservation.service_id]?.name ?? reservation.service_id} />
        <Info label="Visita" value={`${formatShortDate(reservation.visit_date)} · ${reservation.visit_time}`} />
        <Info label="Superficie" value={`${reservation.surface} m² · ${reservation.range_label}`} />
        <Info label="Adicionales" value={String(additionalCount)} />
        {hasRepresentation(reservation.service_id) ? (
          <Info label="Representación" value={reservation.representation === "geometria_real" ? "Geometría real" : "Representación ortogonalizada"} />
        ) : null}
        <Info label="Dirección" value={`${reservation.full_address}, ${reservation.postal_code}`} />
        <Info label="Total" value={formatCurrency(reservation.total)} />
        <Info label="Depósito" value={formatCurrency(reservation.deposit)} />
        <Info label="Saldo pendiente" value={formatCurrency(reservation.pending_balance)} />
        {reservation.adjusted_balance != null ? <Info label="Importe ajustado a cobrar" value={`${formatCurrency(Number(reservation.adjusted_balance))}${reservation.balance_adjustment_reason ? ` · ${reservation.balance_adjustment_reason}` : ""}`} /> : null}
      </div>
      {reservation.requires_invoice ? (
        <div className="mt-6 border-l-4 border-datum-cyan bg-white/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-datum-cyan">Datos de facturación</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="Nombre o razón social" value={reservation.billing_name ?? "—"} />
            <Info label="NIF, CIF o NIE" value={reservation.billing_tax_id ?? "—"} />
            <Info
              label="Domicilio fiscal"
              value={[reservation.billing_address, reservation.billing_postal_code, reservation.billing_city]
                .filter(Boolean)
                .join(", ") || "—"}
            />
          </div>
        </div>
      ) : null}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <label><span className="text-sm text-slate-300">Estado operativo</span><select className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" onChange={(event) => onUpdate({ operational_status: event.target.value })} value={reservation.operational_status}>{statuses.map((status) => <option key={status} value={status}>{formatStatus(status)}</option>)}</select></label>
        <label><span className="text-sm text-slate-300">Estado de pago</span><select className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" onChange={(event) => onUpdate({ payment_status: event.target.value })} value={reservation.payment_status}><option value="pendiente">Pendiente</option><option value="deposito_pagado">Depósito pagado</option><option value="pagado_completo">Pagado por completo</option></select></label>
      </div>
      <label className="mt-5 block"><span className="text-sm text-slate-300">Notas internas</span><textarea className="mt-2 min-h-28 w-full rounded border border-datum-line bg-white px-3 py-3" defaultValue={reservation.internal_notes} onBlur={(event) => onUpdate({ internal_notes: event.target.value })} /></label>
      <div className="mt-5 flex flex-wrap gap-3 text-sm">{reservation.deposit_payment_link ? <a className="rounded border border-datum-line px-4 py-3 text-datum-cyan" href={reservation.deposit_payment_link} rel="noreferrer" target="_blank">Abrir enlace del depósito</a> : null}{reservation.final_payment_link ? <a className="rounded border border-datum-line px-4 py-3 text-datum-cyan" href={reservation.final_payment_link} rel="noreferrer" target="_blank">Abrir enlace del saldo</a> : null}{reservation.adjustment_payment_link ? <a className="rounded border border-datum-line px-4 py-3 text-datum-cyan" href={reservation.adjustment_payment_link} rel="noreferrer" target="_blank">Abrir enlace del ajuste</a> : null}</div>
    </div>
  );
}

function ClientsView({ reservations, onOpenReservation }: { reservations: ReservationRow[]; onOpenReservation: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const clients = useMemo(() => {
    const groups = new Map<string, ReservationRow[]>();
    reservations.forEach((item) => { const key = item.email.toLowerCase(); groups.set(key, [...(groups.get(key) ?? []), item]); });
    return Array.from(groups.values()).map((items) => ({ latest: [...items].sort((a, b) => b.created_at.localeCompare(a.created_at))[0], items, total: items.reduce((sum, item) => sum + Number(item.total), 0) })).sort((a, b) => b.latest.created_at.localeCompare(a.latest.created_at));
  }, [reservations]);
  const filtered = clients.filter((client) => `${client.latest.customer_name} ${client.latest.email} ${client.latest.phone}`.toLowerCase().includes(query.toLowerCase()));

  function exportCsv() {
    const csv = buildReservationsCsv(reservations);
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `datum-reservas-${toDateValue(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">{clients.length} clientes únicos · {reservations.length} reservas</p>
          <p className="mt-1 text-xs text-slate-500">El CSV incluye una fila por reserva y está preparado para importarlo en Notion.</p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <button
            className="rounded border border-datum-cyan px-4 py-3 text-sm font-semibold text-datum-cyan transition hover:bg-datum-cyan hover:text-datum-ink disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!reservations.length}
            onClick={exportCsv}
            type="button"
          >
            Exportar CSV
          </button>
          <input className="w-full rounded border border-datum-line bg-white px-3 py-3 text-sm sm:w-80" onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cliente" value={query} />
        </div>
      </div>
      <div className="mt-6 overflow-x-auto border-t border-datum-line">
        <table className="w-full min-w-[760px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-4 pr-4">Cliente</th><th className="px-4 py-4">Contacto</th><th className="px-4 py-4">Reservas</th><th className="px-4 py-4">Facturación</th><th className="px-4 py-4">Última reserva</th><th className="py-4 pl-4"></th></tr></thead><tbody className="divide-y divide-datum-line">{filtered.map((client) => <tr key={client.latest.email}><td className="py-4 pr-4 font-semibold">{client.latest.customer_name}</td><td className="px-4 py-4 text-slate-400"><span className="block">{client.latest.email}</span><span>{client.latest.phone}</span></td><td className="px-4 py-4">{client.items.length}</td><td className="px-4 py-4">{formatCurrency(client.total)}</td><td className="px-4 py-4 text-slate-400">{formatShortDate(client.latest.visit_date)}</td><td className="py-4 pl-4 text-right"><button className="text-datum-cyan" onClick={() => onOpenReservation(client.latest.id)} type="button">Ver ficha</button></td></tr>)}</tbody></table>
        {!filtered.length ? <Empty text="No hay clientes que coincidan con la búsqueda." /> : null}
      </div>
    </div>
  );
}

function DiscountCodesView({
  discountCodes,
  onCreate,
  onUpdate,
  onDelete
}: {
  discountCodes: DiscountCode[];
  onCreate: (input: { code: string; type: "percentage" | "fixed"; value: number; expiresAt?: string; maxUses?: number; onePerEmail?: boolean; minTaxableBase?: number }) => Promise<string | null>;
  onUpdate: (id: string, update: Record<string, unknown>) => Promise<string | null>;
  onDelete: (id: string) => void;
}) {
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [onePerEmail, setOnePerEmail] = useState(false);
  const [minTaxableBase, setMinTaxableBase] = useState("");
  const [now] = useState(() => Date.now());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [formNotice, setFormNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLElement>(null);

  function resetForm() {
    setEditingId(null);
    setCode("");
    setType("percentage");
    setValue("");
    setExpiresAt("");
    setMaxUses("");
    setOnePerEmail(false);
    setMinTaxableBase("");
  }

  function startEdit(item: DiscountCode) {
    setEditingId(item.id);
    setCode(item.code);
    setType(item.type);
    setValue(String(item.value));
    setExpiresAt(item.expires_at ? item.expires_at.slice(0, 10) : "");
    setMaxUses(item.max_uses ? String(item.max_uses) : "");
    setOnePerEmail(Boolean(item.one_per_email));
    setMinTaxableBase(item.min_taxable_base ? String(item.min_taxable_base) : "");
    setFormError("");
    setFormNotice("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    resetForm();
    setFormError("");
    setFormNotice("");
  }

  async function submit() {
    setFormError("");
    setFormNotice("");
    setIsSaving(true);

    const error = editingId
      ? await onUpdate(editingId, {
          type,
          value: Number(value),
          expiresAt,
          maxUses: maxUses ? Number(maxUses) : null,
          onePerEmail,
          minTaxableBase: minTaxableBase ? Number(minTaxableBase) : 0
        })
      : await onCreate({
          code,
          type,
          value: Number(value),
          expiresAt,
          maxUses: maxUses ? Number(maxUses) : undefined,
          onePerEmail,
          minTaxableBase: minTaxableBase ? Number(minTaxableBase) : undefined
        });

    setIsSaving(false);
    if (error) {
      setFormError(error);
      return;
    }
    setFormNotice(editingId ? "Cambios guardados." : "Código creado.");
    resetForm();
  }

  return (
    <div className="grid gap-7 xl:grid-cols-[360px_minmax(0,1fr)]">
      <section className="scroll-mt-6 border-t border-datum-line pt-5" ref={formRef}>
        <h2 className="text-lg font-semibold">{editingId ? `Editar ${code}` : "Nuevo código"}</h2>
        <div className="mt-5 space-y-4">
          <label className="block"><span className="text-sm text-slate-300">Código</span><input className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3 uppercase disabled:cursor-not-allowed disabled:opacity-60" disabled={Boolean(editingId)} onChange={(event) => setCode(event.target.value)} placeholder="DATUM10" value={code} /></label>
          <label className="block"><span className="text-sm text-slate-300">Tipo</span><select className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" onChange={(event) => setType(event.target.value as "percentage" | "fixed")} value={type}><option value="percentage">Porcentaje</option><option value="fixed">Importe fijo</option></select></label>
          <label className="block"><span className="text-sm text-slate-300">Valor</span><input className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" min="0" onChange={(event) => setValue(event.target.value)} placeholder={type === "percentage" ? "10" : "50"} type="number" value={value} /></label>
          <label className="block"><span className="text-sm text-slate-300">Válido hasta</span><input className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" onChange={(event) => setExpiresAt(event.target.value)} type="date" value={expiresAt} /></label>
          <label className="block"><span className="text-sm text-slate-300">Límite de usos</span><input className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" min="1" onChange={(event) => setMaxUses(event.target.value)} placeholder="Sin límite" type="number" value={maxUses} /></label>
          <label className="flex items-start gap-3 rounded border border-datum-line bg-white/[0.03] p-3 text-sm text-slate-200"><input checked={onePerEmail} className="mt-1 size-4" onChange={(event) => setOnePerEmail(event.target.checked)} type="checkbox" /><span><strong className="block text-white">1 uso por cliente</strong>El mismo email solo podrá usar este código una vez.</span></label>
          <label className="block"><span className="text-sm text-slate-300">Base mínima</span><input className="mt-2 w-full rounded border border-datum-line bg-white px-3 py-3" min="0" onChange={(event) => setMinTaxableBase(event.target.value)} placeholder="0" type="number" value={minTaxableBase} /></label>
          {formError ? <p className="rounded border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-100" role="alert">{formError}</p> : null}
          {formNotice ? <p className="rounded border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-sm text-cyan-100" role="status">{formNotice}</p> : null}
          <button className="w-full rounded bg-datum-cyan px-4 py-3 font-semibold text-datum-ink disabled:opacity-50" disabled={isSaving} onClick={submit} type="button">{isSaving ? "Guardando..." : editingId ? "Guardar cambios" : "Crear código"}</button>
          {editingId ? <button className="w-full rounded border border-datum-line px-4 py-3 text-sm text-slate-300 hover:text-white" onClick={cancelEdit} type="button">Cancelar edición</button> : null}
        </div>
      </section>

      <section className="border-t border-datum-line pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Códigos activos e históricos</h2>
            <p className="mt-1 text-sm text-slate-400">Los códigos se aplican antes del IVA.</p>
          </div>
          <p className="text-sm text-slate-400">{discountCodes.length} códigos</p>
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr><th className="py-4 pr-4">Código</th><th className="px-4 py-4">Descuento</th><th className="px-4 py-4">Uso</th><th className="px-4 py-4">Cliente</th><th className="px-4 py-4">Vence</th><th className="px-4 py-4">Estado</th><th className="py-4 pl-4 text-right">Acciones</th></tr></thead>
            <tbody className="divide-y divide-datum-line">
              {discountCodes.map((item) => {
                const isExpired = Boolean(item.expires_at) && new Date(item.expires_at as string).getTime() < now;
                const isExhausted = Boolean(item.max_uses) && item.times_used >= Number(item.max_uses);
                const statusLabel = !item.active ? "Inactivo" : isExpired ? "Caducado" : isExhausted ? "Agotado" : "Activo";
                const statusClass = !item.active ? "bg-rose-400/10 text-rose-200" : isExpired || isExhausted ? "bg-amber-400/15 text-amber-200" : "bg-cyan-400/15 text-cyan-200";
                return (
                <tr className={editingId === item.id ? "bg-cyan-400/5" : undefined} key={item.id}>
                  <td className="py-4 pr-4 font-semibold">{item.code}</td>
                  <td className="px-4 py-4 text-slate-300">{item.type === "percentage" ? `${item.value}%` : formatCurrency(Number(item.value))}</td>
                  <td className="px-4 py-4 text-slate-400">{item.times_used}{item.max_uses ? ` / ${item.max_uses}` : ""}</td>
                  <td className="px-4 py-4 text-slate-400">{item.one_per_email ? "1 por email" : "Sin límite"}</td>
                  <td className="px-4 py-4 text-slate-400">{item.expires_at ? formatShortDate(item.expires_at.slice(0, 10)) : "Sin vencimiento"}</td>
                  <td className="px-4 py-4"><span className={`rounded px-2 py-1 text-xs ${statusClass}`}>{statusLabel}</span></td>
                  <td className="py-4 pl-4 text-right">
                    <button className="mr-4 font-semibold text-white" onClick={() => startEdit(item)} type="button">Editar</button>
                    <button className="mr-4 text-datum-cyan" onClick={() => onUpdate(item.id, { active: !item.active })} type="button">{item.active ? "Desactivar" : "Activar"}</button>
                    <button className="mr-4 text-slate-300" onClick={() => onUpdate(item.id, { one_per_email: !item.one_per_email })} type="button">{item.one_per_email ? "Permitir repetir" : "1 por email"}</button>
                    <button className="text-rose-200" onClick={() => onDelete(item.id)} type="button">Eliminar</button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          {!discountCodes.length ? <Empty text="Todavía no hay códigos de descuento." /> : null}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) { return <div className="border-t-2 border-datum-line bg-white/[0.025] px-4 py-5"><p className="text-xs uppercase tracking-[0.12em] text-slate-500">{label}</p><p className="mt-3 text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-slate-400">{hint}</p></div>; }
function Info({ label, value }: { label: string; value: string }) { return <div className="border-t border-datum-line bg-white/[0.025] p-4"><p className="text-xs uppercase tracking-[0.1em] text-slate-500">{label}</p><p className="mt-2 text-sm font-semibold leading-6">{value}</p></div>; }
function DataLine({ label, value }: { label: string; value: string }) { return <div className="flex justify-between gap-4 border-b border-datum-line pb-3"><dt className="text-slate-400">{label}</dt><dd className="font-semibold">{value}</dd></div>; }
function Empty({ text }: { text: string }) { return <p className="py-8 text-center text-sm text-slate-500">{text}</p>; }
function AppointmentRow({ reservation, compact = false }: { reservation: ReservationRow; compact?: boolean }) { return <div className={`${compact ? "rounded border border-datum-line bg-white/[0.03] p-3" : "py-4"}`}><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{reservation.visit_time} · {reservation.customer_name}</p><p className="mt-1 text-sm text-slate-400">{services[reservation.service_id]?.shortName} · {reservation.full_address}</p></div>{!compact ? <span className="text-xs text-slate-500">{formatShortDate(reservation.visit_date)}</span> : null}</div></div>; }
function sortByVisit(a: { visit_date: string; visit_time: string }, b: { visit_date: string; visit_time: string }) { return `${a.visit_date} ${a.visit_time}`.localeCompare(`${b.visit_date} ${b.visit_time}`); }
function formatLongDate(value: string) { return new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${value}T12:00:00`)); }
function formatShortDate(value: string) { return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`)); }
function toDateValue(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function getCalendarDays(month: Date) { const first = new Date(month.getFullYear(), month.getMonth(), 1); const offset = (first.getDay() + 6) % 7; const start = new Date(month.getFullYear(), month.getMonth(), 1 - offset); return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)); }
