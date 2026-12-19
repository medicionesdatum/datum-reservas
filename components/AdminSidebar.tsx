"use client";

import Link from "next/link";
import {
  adminNavGroups,
  adminViewHref,
  type AdminRoleName,
  type AdminView
} from "@/lib/admin-nav";

type Props = {
  role: AdminRoleName;
  /** Página activa (`/admin/mediciones`) o vista del panel (`view:calendario`). */
  activeKey: string;
  /** En el panel, las vistas se abren sin recargar; en las demás páginas llevan a /admin?vista=… */
  onSelectView?: (view: AdminView) => void;
  onLogout: () => void;
  /** Permite plegar el menú (mapa, agenda y mediciones necesitan el ancho). */
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
};

const base = "flex min-w-max items-center rounded px-4 py-3 text-sm transition lg:w-full";
const idle = "text-slate-300 hover:bg-white/5 hover:text-white";
const active = "bg-datum-cyan text-datum-ink";

export function AdminSidebar({
  role,
  activeKey,
  onSelectView,
  onLogout,
  collapsible = false,
  collapsed = false,
  onToggleCollapsed
}: Props) {
  if (collapsible && collapsed) {
    return (
      <aside className="hidden border-r border-datum-line bg-[#091827] lg:block lg:w-11 lg:shrink-0">
        <button
          aria-label="Mostrar el menú"
          className="flex h-12 w-full items-center justify-center text-slate-300 hover:text-datum-cyan"
          onClick={onToggleCollapsed}
          title="Mostrar el menú"
          type="button"
        >
          »
        </button>
      </aside>
    );
  }

  return (
    <aside className="shrink-0 border-b border-datum-line bg-[#091827] lg:min-h-0 lg:w-[230px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-5 py-4 lg:block lg:px-6 lg:py-7">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xl font-semibold tracking-[0.12em]">
              DATUM<span className="text-datum-cyan">.</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">Centro de operaciones</p>
          </div>
          {collapsible ? (
            <button
              aria-label="Ocultar el menú"
              className="hidden text-slate-400 hover:text-datum-cyan lg:block"
              onClick={onToggleCollapsed}
              title="Ocultar el menú"
              type="button"
            >
              «
            </button>
          ) : null}
        </div>
        <div className="text-right lg:mt-8 lg:text-left">
          <Link className="block text-xs text-slate-400 hover:text-datum-cyan" href="/">
            Ver reservas públicas
          </Link>
          <button
            className="mt-2 text-xs text-slate-400 hover:text-datum-cyan"
            onClick={onLogout}
            type="button"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      <nav aria-label="Menú del panel" className="flex gap-1 overflow-x-auto px-3 pb-4 lg:block lg:space-y-1 lg:px-4">
        {adminNavGroups
          .filter((group) => !group.adminOnly || role === "admin")
          .map((group) => (
            <div className="flex gap-1 lg:block lg:space-y-1" key={group.title}>
              <p className="hidden px-4 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 lg:block">
                {group.title}
              </p>
              {group.items.map((item) => {
                if ("href" in item) {
                  return (
                    <Link
                      aria-current={activeKey === item.href ? "page" : undefined}
                      className={`${base} ${activeKey === item.href ? active : idle}`}
                      href={item.href}
                      key={item.label}
                    >
                      {item.label}
                    </Link>
                  );
                }
                const isActive = activeKey === `view:${item.view}`;
                if (onSelectView) {
                  return (
                    <button
                      aria-current={isActive ? "page" : undefined}
                      className={`${base} ${isActive ? active : idle}`}
                      key={item.label}
                      onClick={() => onSelectView(item.view)}
                      type="button"
                    >
                      {item.label}
                    </button>
                  );
                }
                return (
                  <Link className={`${base} ${idle}`} href={adminViewHref(item.view)} key={item.label}>
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
      </nav>
    </aside>
  );
}
