// Menú lateral del panel: el mismo en el panel, el mapa, la agenda y las mediciones.

export type AdminRoleName = "admin" | "equipo";
export type AdminView =
  | "resumen"
  | "calendario"
  | "reservas"
  | "clientes"
  | "descuentos"
  | "blog"
  | "resenas"
  | "equipo"
  | "seguridad";

/** Una entrada abre una vista del panel (`view`) o una página propia (`href`). */
export type NavItem = { label: string } & ({ view: AdminView } | { href: string });
export type NavGroup = { title: string; adminOnly?: boolean; items: NavItem[] };

export const adminViewTitles: Record<AdminView, string> = {
  resumen: "Resumen",
  calendario: "Calendario",
  reservas: "Reservas",
  clientes: "Clientes",
  descuentos: "Descuentos",
  blog: "Blog",
  resenas: "Reseñas",
  equipo: "Equipo",
  seguridad: "Cambiar clave"
};

/** Vistas del panel que puede abrir el equipo técnico (rol "equipo"). */
export const teamViews: AdminView[] = ["calendario", "blog", "resenas"];

export function isAdminView(value: string | null): value is AdminView {
  return value !== null && value in adminViewTitles;
}

// El equipo técnico (rol "equipo") solo ve el primer grupo.
export const adminNavGroups: NavGroup[] = [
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

/** Dirección de una vista del panel desde otra página: /admin?vista=calendario */
export function adminViewHref(view: AdminView) {
  return `/admin?vista=${view}`;
}
