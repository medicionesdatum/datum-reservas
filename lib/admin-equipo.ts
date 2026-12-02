import { validateNewAdminPassword } from "@/lib/admin-password";

export const MAX_EQUIPO_NAME_LENGTH = 80;

export type TeamMemberCreate = { email: string; nombre: string; password: string };
export type TeamMemberUpdate = { activo?: boolean; password?: string; nombre?: string };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeTeamEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Valida el alta de un compañero. `ownerEmails` son los correos del propietario, que no pueden reutilizarse. */
export function parseTeamMemberCreate(
  body: unknown,
  ownerEmails: string[]
): { ok: true; value: TeamMemberCreate } | { ok: false; error: string } {
  const data = (body ?? {}) as Record<string, unknown>;
  const email = normalizeTeamEmail(data.email);
  if (!emailPattern.test(email) || email.length > 120) return { ok: false, error: "Escribe un correo válido." };
  if (ownerEmails.includes(email)) {
    return { ok: false, error: "Ese correo es de un administrador; usa otro para el compañero." };
  }

  const nombre = typeof data.nombre === "string" ? data.nombre.trim() : "";
  if (nombre.length > MAX_EQUIPO_NAME_LENGTH) {
    return { ok: false, error: `El nombre no puede superar ${MAX_EQUIPO_NAME_LENGTH} caracteres.` };
  }

  const passwordError = validateNewAdminPassword(data.password, "");
  if (passwordError) return { ok: false, error: passwordError };

  return { ok: true, value: { email, nombre, password: data.password as string } };
}

/** Valida un cambio: activar o desactivar, nueva clave o nombre. Debe traer al menos uno. */
export function parseTeamMemberUpdate(
  body: unknown
): { ok: true; value: TeamMemberUpdate } | { ok: false; error: string } {
  const data = (body ?? {}) as Record<string, unknown>;
  const value: TeamMemberUpdate = {};

  if (data.activo !== undefined) {
    if (typeof data.activo !== "boolean") return { ok: false, error: "Valor no válido para activo." };
    value.activo = data.activo;
  }
  if (data.password !== undefined) {
    const passwordError = validateNewAdminPassword(data.password, "");
    if (passwordError) return { ok: false, error: passwordError };
    value.password = data.password as string;
  }
  if (data.nombre !== undefined) {
    if (typeof data.nombre !== "string" || data.nombre.trim().length > MAX_EQUIPO_NAME_LENGTH) {
      return { ok: false, error: `El nombre no puede superar ${MAX_EQUIPO_NAME_LENGTH} caracteres.` };
    }
    value.nombre = data.nombre.trim();
  }

  if (Object.keys(value).length === 0) return { ok: false, error: "No hay nada que cambiar." };
  return { ok: true, value };
}
