"use client";

import { useEffect, useRef } from "react";

export type NavDropdownItem = { label: string; href: string };

/**
 * Desplegable del menú principal. Con `name` igual en varios desplegables solo queda uno abierto a la vez;
 * se cierra al elegir un enlace, al pulsar fuera o con Escape.
 */
export function NavDropdown({
  label,
  items,
  onNavigate
}: {
  label: string;
  items: readonly NavDropdownItem[];
  onNavigate?: () => void;
}) {
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(event: Event) {
      const menu = menuRef.current;
      if (!menu?.open) return;
      if (event.type === "keydown" && (event as KeyboardEvent).key !== "Escape") return;
      if (event.type === "click" && menu.contains(event.target as Node)) return;
      menu.removeAttribute("open");
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  function closeMenu() {
    menuRef.current?.removeAttribute("open");
    onNavigate?.();
  }

  return (
    <details className="group relative w-full lg:w-auto" name="menu-principal" ref={menuRef}>
      <summary className="flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-md border border-datum-cyan/70 bg-datum-cyan/10 px-3 py-2 font-semibold text-datum-cyan transition hover:bg-datum-cyan hover:text-datum-ink lg:justify-start lg:px-4 [&::-webkit-details-marker]:hidden">
        {label}
        <span
          aria-hidden="true"
          className="text-sm text-datum-cyan transition group-hover:text-datum-ink group-open:rotate-180"
        >
          ⌄
        </span>
      </summary>
      <div className="relative mt-2 w-full space-y-2 overflow-hidden rounded-lg border border-datum-line bg-[#06111f] p-2 shadow-2xl lg:absolute lg:left-0 lg:top-full lg:z-50 lg:mt-3 lg:w-72">
        {items.map((item) => (
          <a
            className="block rounded border border-datum-cyan/30 bg-[#0b1d32] px-4 py-3 text-sm font-semibold text-datum-cyan transition hover:bg-datum-cyan hover:text-datum-ink"
            href={item.href}
            key={item.href}
            onClick={closeMenu}
          >
            {item.label}
          </a>
        ))}
      </div>
    </details>
  );
}
