"use client";

import { useEffect, useState } from "react";
import { AdminSidebar } from "@/components/AdminSidebar";
import type { AdminRoleName } from "@/lib/admin-nav";

const storageKey = "datum-admin-menu-plegado";

/**
 * Marco común de las páginas de trabajo (mapa, agenda y mediciones): el mismo menú lateral
 * que el panel y, a la derecha, el contenido de cada página. El menú se puede plegar para
 * dar más ancho a las tablas y al mapa; la elección se recuerda en este navegador.
 */
export function AdminPageLayout({ activeKey, children }: { activeKey: string; children: React.ReactNode }) {
  const [role, setRole] = useState<AdminRoleName>("admin");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    fetch("/api/admin/session", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setRole(payload?.role === "equipo" ? "equipo" : "admin"))
      .catch(() => undefined);
    // Preferencia guardada del menú: solo se puede leer en el navegador, ya con la página montada.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(window.localStorage.getItem(storageKey) === "1");
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      window.localStorage.setItem(storageKey, current ? "0" : "1");
      return !current;
    });
  }

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/admin";
  }

  return (
    <div className="flex h-dvh flex-col bg-[#07111e] text-white lg:flex-row">
      <AdminSidebar
        activeKey={activeKey}
        collapsed={collapsed}
        collapsible
        onLogout={logout}
        onToggleCollapsed={toggleCollapsed}
        role={role}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
