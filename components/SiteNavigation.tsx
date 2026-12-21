"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { NavDropdown, type NavDropdownItem } from "@/components/NavDropdown";

// Mismas páginas y nombres que el pie de página.
const serviceItems: readonly NavDropdownItem[] = [
  { label: "Escaneado láser 3D en Madrid", href: "/escaneado-laser-madrid" },
  { label: "Planos para ITE y licencia", href: "/planos-ite-licencia-madrid" },
  { label: "Planos para reformar tu vivienda", href: "/levantamiento-planos-vivienda-reforma-madrid" },
  { label: "Planos de tu local comercial", href: "/planos-local-comercial-madrid" },
  { label: "Todos los servicios y FAQ", href: "/servicios" }
];

const companyItems: readonly NavDropdownItem[] = [
  { label: "Cómo trabajamos", href: "/como-trabajamos" },
  { label: "Sobre DATUM", href: "/sobre-datum" },
  { label: "Comparativa", href: "/servicios#comparativa" },
  { label: "Casos de uso", href: "/servicios#casos-de-uso" }
];

const navButtonClass =
  "rounded-md border border-datum-cyan/70 bg-datum-cyan/10 px-3 py-2 text-center font-semibold text-datum-cyan transition hover:bg-datum-cyan hover:text-datum-ink lg:px-4";
// Reservar es la acción principal: relleno en cian.
const ctaButtonClass =
  "rounded-md border border-datum-cyan bg-datum-cyan px-3 py-2 text-center font-semibold text-datum-ink transition hover:bg-white hover:border-white lg:px-5";

export function SiteNavigation({ compact = false }: { compact?: boolean }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  function closeMobileMenu() {
    setIsMobileMenuOpen(false);
  }

  return (
    <nav
      aria-label="Navegación principal"
      className={`relative z-30 mx-auto flex max-w-7xl flex-col items-stretch justify-between gap-4 px-5 md:px-8 lg:flex-row lg:items-center lg:gap-5 ${
        compact ? "py-5" : "py-6"
      }`}
    >
      <div className="flex w-full items-center justify-between gap-4 lg:contents">
        <Link
          aria-label="DATUM Mediciones, inicio"
          className="shrink-0"
          href="/"
          onClick={closeMobileMenu}
        >
          <Image
            alt="DATUM"
            className={`h-auto ${compact ? "w-36 md:w-40" : "w-36 md:w-52"}`}
            height={300}
            priority
            src="/assets/datum-logo.png"
            width={1200}
          />
        </Link>

        <button
          aria-controls="site-navigation-links"
          aria-expanded={isMobileMenuOpen}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-datum-cyan/70 bg-datum-cyan/10 px-4 py-2 text-sm font-semibold text-datum-cyan transition hover:bg-datum-cyan hover:text-datum-ink lg:hidden"
          onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
          type="button"
        >
          {isMobileMenuOpen ? "Cerrar" : "Menú"}
          <span aria-hidden="true" className="text-lg leading-none">
            {isMobileMenuOpen ? "×" : "☰"}
          </span>
        </button>
      </div>

      <div
        className={`${
          isMobileMenuOpen ? "grid" : "hidden"
        } w-full grid-cols-1 gap-2 rounded-lg border border-datum-line bg-[#06111f] p-3 text-sm text-slate-200 lg:flex lg:w-auto lg:flex-wrap lg:items-center lg:justify-end lg:gap-x-4 lg:gap-y-2 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 xl:gap-x-5`}
        id="site-navigation-links"
      >
        <NavDropdown items={serviceItems} label="Servicios" onNavigate={closeMobileMenu} />
        <NavDropdown items={companyItems} label="Empresa" onNavigate={closeMobileMenu} />
        <Link
          className={navButtonClass}
          href="/blog"
          onClick={closeMobileMenu}
        >
          Blog
        </Link>
        <Link
          className={navButtonClass}
          href="/contacto"
          onClick={closeMobileMenu}
        >
          Contacto
        </Link>
        <Link
          className={ctaButtonClass}
          href="/#reserva"
          onClick={closeMobileMenu}
        >
          Reservar
        </Link>
      </div>
    </nav>
  );
}
