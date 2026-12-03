"use client";

import { useState } from "react";
import type { Inmobiliaria } from "@/lib/inmobiliarias";

const field =
  "mt-1 block w-full rounded border border-datum-line bg-[#07111e] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-datum-cyan";

/** Formulario para dar de alta una inmobiliaria (sin `item`) o editar sus datos de contacto. */
export default function InmobiliariaForm({
  item,
  onSaved,
  onCancel
}: {
  item?: Inmobiliaria;
  onSaved: (saved: Inmobiliaria, aviso: string | null) => void;
  onCancel: () => void;
}) {
  const [nombre, setNombre] = useState(item?.nombre ?? "");
  const [direccion, setDireccion] = useState(item?.direccion ?? "");
  const [codigoPostal, setCodigoPostal] = useState(item?.codigo_postal ?? "");
  const [distrito, setDistrito] = useState(item?.distrito ?? "");
  const [telefono, setTelefono] = useState(item?.telefono ?? "");
  const [email, setEmail] = useState(item?.email ?? "");
  const [emailTipo, setEmailTipo] = useState<string>(item?.email_tipo ?? "");
  const [web, setWeb] = useState(item?.web ?? "");
  const [franquicia, setFranquicia] = useState(item?.franquicia ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    const datos = { nombre, direccion, codigoPostal, distrito, telefono, email, emailTipo: email ? emailTipo : "", web, franquicia };
    try {
      const response = await fetch(item ? `/api/admin/inmobiliarias?id=${item.id}` : "/api/admin/inmobiliarias", {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item ? { datos } : datos)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "No se pudo guardar.");
        return;
      }
      onSaved(payload.inmobiliaria as Inmobiliaria, payload.aviso ?? null);
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="block text-sm">
        <span className="text-slate-400">Nombre</span>
        <input className={field} maxLength={200} onChange={(event) => setNombre(event.target.value)} required value={nombre} />
      </label>
      <label className="block text-sm">
        <span className="text-slate-400">Dirección</span>
        <input
          className={field}
          maxLength={200}
          onChange={(event) => setDireccion(event.target.value)}
          placeholder="Calle y número (si no es Madrid, añade el municipio)"
          required={!item}
          value={direccion}
        />
        <span className="mt-1 block text-xs text-slate-500">El punto del mapa se calcula con esta dirección.</span>
      </label>
      <div className="flex gap-2">
        <label className="block flex-1 text-sm">
          <span className="text-slate-400">Código postal</span>
          <input className={field} inputMode="numeric" maxLength={5} onChange={(event) => setCodigoPostal(event.target.value)} value={codigoPostal} />
        </label>
        <label className="block flex-1 text-sm">
          <span className="text-slate-400">Distrito</span>
          <input className={field} maxLength={80} onChange={(event) => setDistrito(event.target.value)} value={distrito} />
        </label>
      </div>
      <label className="block text-sm">
        <span className="text-slate-400">Teléfono</span>
        <input className={field} inputMode="tel" maxLength={40} onChange={(event) => setTelefono(event.target.value)} value={telefono} />
      </label>
      <label className="block text-sm">
        <span className="text-slate-400">Email</span>
        <input className={field} inputMode="email" maxLength={200} onChange={(event) => setEmail(event.target.value)} type="email" value={email} />
      </label>
      {email.trim() ? (
        <label className="block text-sm">
          <span className="text-slate-400">Tipo de email</span>
          <select className={`${field} [color-scheme:dark]`} onChange={(event) => setEmailTipo(event.target.value)} value={emailTipo}>
            <option value="">Sin indicar</option>
            <option value="general">General (info@, oficina)</option>
            <option value="personal">De una persona</option>
          </select>
        </label>
      ) : null}
      <label className="block text-sm">
        <span className="text-slate-400">Web</span>
        <input className={field} maxLength={300} onChange={(event) => setWeb(event.target.value)} value={web} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input checked={franquicia} onChange={(event) => setFranquicia(event.target.checked)} type="checkbox" />
        Es franquicia
      </label>
      {error ? <p className="text-sm text-red-300" role="alert">{error}</p> : null}
      <div className="flex items-center gap-3">
        <button className="rounded bg-datum-cyan px-4 py-2 text-sm font-semibold text-datum-ink disabled:opacity-60" disabled={saving} type="submit">
          {saving ? "Guardando…" : item ? "Guardar datos" : "Añadir inmobiliaria"}
        </button>
        <button className="text-sm text-slate-300 hover:text-white" onClick={onCancel} type="button">Cancelar</button>
      </div>
    </form>
  );
}
