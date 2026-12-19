import { timingSafeEqual } from "node:crypto";
import { verifyAdminPasswordHash } from "@/lib/admin-password";
import { peekAdminSessionEmail, readAdminSessionCookie, verifyAdminSessionToken } from "@/lib/admin-session";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

const defaultAdminEmails = [
  "info@medicionesdatum.es",
  "d.escobar@medicionesdatum.es"
];

// Códigos de Postgres/PostgREST cuando la migración admin_credentials aún no se ha ejecutado.
const missingTableCodes = new Set(["42P01", "PGRST205"]);

// Cada llamada del panel comprobaba la clave con una consulta a la base de datos. Las sesiones ya abiertas
// reutilizan el resultado unos segundos: así una clave cambiada o un compañero desactivado deja de valer
// como máximo a los 15 s en otra instancia (al instante en la misma). El inicio de sesión nunca usa la caché.
const AUTH_CACHE_MS = 15_000;
type Cached<T> = { value: T; expires: number };
let storedPasswordCache: Cached<StoredPassword> | null = null;
const teamMemberCache = new Map<string, Cached<TeamMember | null>>();

/** Olvida las comprobaciones guardadas: se llama al cambiar la clave o el equipo. */
export function clearAdminAuthCache() {
  storedPasswordCache = null;
  teamMemberCache.clear();
}

type StoredPassword =
  | { status: "none" }
  | { status: "set"; hash: string }
  | { status: "error" };

/**
 * La clave cambiada desde el portal se guarda como hash en Supabase y tiene
 * prioridad sobre ADMIN_PASSWORD. Si la tabla no existe se usa la variable de entorno.
 */
async function getStoredPassword(options: { fresh?: boolean } = {}): Promise<StoredPassword> {
  if (!options.fresh && storedPasswordCache && storedPasswordCache.expires > Date.now()) return storedPasswordCache.value;
  const value = await readStoredPassword();
  // Un error de la base no se guarda: se vuelve a intentar en la siguiente llamada.
  if (value.status !== "error") storedPasswordCache = { value, expires: Date.now() + AUTH_CACHE_MS };
  return value;
}

async function readStoredPassword(): Promise<StoredPassword> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { status: "none" };

  const { data, error } = await supabase
    .from("admin_credentials")
    .select("password_hash")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return missingTableCodes.has(error.code) ? { status: "none" } : { status: "error" };
  }
  return data?.password_hash ? { status: "set", hash: data.password_hash } : { status: "none" };
}

function getAllowedEmails() {
  const configuredEmails = process.env.ADMIN_EMAILS
    ?.split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (configuredEmails?.length) return configuredEmails;
  return process.env.NODE_ENV === "production" ? [] : defaultAdminEmails;
}

/** Identifica la clave vigente; las sesiones abiertas con otra clave dejan de valer. */
export function credentialMarkerForHash(hash: string) {
  return `hash:${hash}`;
}

async function getCredentialMarker(stored: StoredPassword) {
  if (stored.status === "set") return credentialMarkerForHash(stored.hash);
  const password = process.env.ADMIN_PASSWORD;
  return password && password !== "change-me" ? `env:${password}` : null;
}

async function matchesCurrentPassword(submitted: string, stored: StoredPassword) {
  if (stored.status === "error") return false;
  if (stored.status === "set") return verifyAdminPasswordHash(submitted, stored.hash);

  const password = process.env.ADMIN_PASSWORD;
  if (!password || password === "change-me") return false;

  const expectedPassword = Buffer.from(password);
  const receivedPassword = Buffer.from(submitted);
  return (
    expectedPassword.length === receivedPassword.length &&
    timingSafeEqual(expectedPassword, receivedPassword)
  );
}

/** Correos del propietario (los que usan la clave compartida). */
export function getOwnerEmails() {
  return getAllowedEmails();
}

export type AdminRole = "admin" | "equipo";
export type AdminAccess = { email: string; role: AdminRole; marker: string };

type TeamMember = { email: string; hash: string };

/** Compañero activo con acceso limitado (tabla admin_equipo), o null si no existe, está desactivado o la tabla falta. */
async function getTeamMember(email: string, options: { fresh?: boolean } = {}): Promise<TeamMember | null> {
  const cached = teamMemberCache.get(email);
  if (!options.fresh && cached && cached.expires > Date.now()) return cached.value;
  const supabase = getSupabaseAdmin();
  if (!supabase || !email) return null;
  const { data, error } = await supabase
    .from("admin_equipo")
    .select("email,password_hash,activo")
    .eq("email", email)
    .maybeSingle();
  if (error) return null;
  const member = !data?.activo || !data.password_hash ? null : { email: data.email as string, hash: data.password_hash as string };
  if (teamMemberCache.size > 50) teamMemberCache.clear();
  teamMemberCache.set(email, { value: member, expires: Date.now() + AUTH_CACHE_MS });
  return member;
}

/** Marcador de la clave de un compañero: cambiar su clave cierra sus sesiones. */
export function teamCredentialMarker(hash: string) {
  return `team:${hash}`;
}

/**
 * Devuelve quién es y qué puede hacer, o null. "admin" es el propietario (clave compartida);
 * "equipo" es un compañero con su propia clave. Acepta la cookie de sesión o, para abrirla,
 * el correo y la clave en cabeceras.
 */
export async function getAdminAccess(request: Request): Promise<AdminAccess | null> {
  const allowedEmails = getAllowedEmails();
  const sessionToken = readAdminSessionCookie(request);

  if (sessionToken) {
    const tokenEmail = peekAdminSessionEmail(sessionToken)?.trim().toLowerCase();
    if (tokenEmail && allowedEmails.includes(tokenEmail)) {
      const marker = await getCredentialMarker(await getStoredPassword());
      const sessionEmail = marker ? verifyAdminSessionToken(sessionToken, marker) : null;
      if (sessionEmail && allowedEmails.includes(sessionEmail) && marker) {
        return { email: sessionEmail, role: "admin", marker };
      }
    } else if (tokenEmail) {
      const member = await getTeamMember(tokenEmail);
      const marker = member ? teamCredentialMarker(member.hash) : null;
      const sessionEmail = marker ? verifyAdminSessionToken(sessionToken, marker) : null;
      if (sessionEmail && member && sessionEmail === member.email && marker) {
        return { email: member.email, role: "equipo", marker };
      }
    }
  }

  const rateLimit = consumeRateLimit(request, {
    scope: "admin-auth",
    limit: 30,
    windowMs: 15 * 60 * 1000
  });
  if (!rateLimit.allowed) return null;

  const submittedEmail = request.headers.get("x-admin-email")?.trim().toLowerCase();
  const submittedPassword = request.headers.get("x-admin-password");
  if (!submittedEmail || !submittedPassword) return null;

  if (allowedEmails.includes(submittedEmail)) {
    const stored = await getStoredPassword({ fresh: true });
    if (!(await matchesCurrentPassword(submittedPassword, stored))) return null;
    const marker = await getCredentialMarker(stored);
    return marker ? { email: submittedEmail, role: "admin", marker } : null;
  }

  const member = await getTeamMember(submittedEmail, { fresh: true });
  if (!member || !(await verifyAdminPasswordHash(submittedPassword, member.hash))) return null;
  return { email: member.email, role: "equipo", marker: teamCredentialMarker(member.hash) };
}

/**
 * Devuelve el correo del PROPIETARIO autenticado, o null. Los compañeros con rol "equipo"
 * nunca pasan por aquí, así que todas las rutas que lo usan siguen siendo solo del propietario.
 */
export async function getAdminIdentity(request: Request) {
  const access = await getAdminAccess(request);
  return access?.role === "admin" ? access.email : null;
}

/** Correo del propietario o de un compañero: solo para las rutas del mapa de inmobiliarias y visitas. */
export async function isTeamOrAdminAuthorized(request: Request) {
  return (await getAdminAccess(request)) !== null;
}

export async function isAdminAuthorized(request: Request) {
  return (await getAdminIdentity(request)) !== null;
}

/** Marcador de la clave vigente, para firmar la cookie de sesión. */
export async function getCurrentCredentialMarker() {
  return getCredentialMarker(await getStoredPassword({ fresh: true }));
}

/** Comprueba una clave contra la vigente (hash guardado o ADMIN_PASSWORD). */
export async function isCurrentAdminPassword(candidate: string) {
  return matchesCurrentPassword(candidate, await getStoredPassword({ fresh: true }));
}
