import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashAdminPassword } from "@/lib/admin-password";
import { parseTeamMemberCreate, parseTeamMemberUpdate } from "@/lib/admin-equipo";
import { createAdminSessionToken, peekAdminSessionEmail } from "@/lib/admin-session";

type Row = { email: string; password_hash: string; activo: boolean };
const state: { member: Row | null } = { member: null };

vi.mock("@/lib/supabase", () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            table === "admin_equipo" ? { data: state.member, error: null } : { data: null, error: null }
        })
      })
    })
  })
}));

const { clearAdminAuthCache, getAdminAccess, getAdminIdentity, isTeamOrAdminAuthorized, teamCredentialMarker } = await import("@/lib/admin-auth");

const OWNER = "owner@example.com";
const OWNER_PASSWORD = "clave-propietario-123";
const TEAM = "companero@example.com";
const TEAM_PASSWORD = "clave-companero-456";

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/admin/x", { headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers } });
}

describe("acceso por rol", () => {
  beforeEach(async () => {
    process.env.ADMIN_EMAILS = OWNER;
    process.env.ADMIN_PASSWORD = OWNER_PASSWORD;
    state.member = { email: TEAM, password_hash: await hashAdminPassword(TEAM_PASSWORD), activo: true };
    clearAdminAuthCache();
  });

  it("el propietario entra como admin con la clave compartida", async () => {
    const access = await getAdminAccess(request({ "x-admin-email": OWNER, "x-admin-password": OWNER_PASSWORD }));
    expect(access).toMatchObject({ email: OWNER, role: "admin" });
    expect(await getAdminIdentity(request({ "x-admin-email": OWNER, "x-admin-password": OWNER_PASSWORD }))).toBe(OWNER);
  });

  it("el compañero entra como equipo con su propia clave", async () => {
    const access = await getAdminAccess(request({ "x-admin-email": TEAM, "x-admin-password": TEAM_PASSWORD }));
    expect(access).toMatchObject({ email: TEAM, role: "equipo" });
    expect(await isTeamOrAdminAuthorized(request({ "x-admin-email": TEAM, "x-admin-password": TEAM_PASSWORD }))).toBe(true);
  });

  it("el compañero nunca es propietario: las rutas del resto del admin le cierran la puerta", async () => {
    expect(await getAdminIdentity(request({ "x-admin-email": TEAM, "x-admin-password": TEAM_PASSWORD }))).toBeNull();
  });

  it("rechaza claves equivocadas, la clave del propietario con el correo del compañero y cuentas desactivadas", async () => {
    expect(await getAdminAccess(request({ "x-admin-email": TEAM, "x-admin-password": "otra-clave-de-prueba" }))).toBeNull();
    expect(await getAdminAccess(request({ "x-admin-email": TEAM, "x-admin-password": OWNER_PASSWORD }))).toBeNull();
    expect(await getAdminAccess(request({ "x-admin-email": OWNER, "x-admin-password": TEAM_PASSWORD }))).toBeNull();
    state.member = { ...state.member!, activo: false };
    expect(await getAdminAccess(request({ "x-admin-email": TEAM, "x-admin-password": TEAM_PASSWORD }))).toBeNull();
  });

  it("la sesión de un compañero vale mientras no cambie su clave ni se desactive", async () => {
    const marker = teamCredentialMarker(state.member!.password_hash);
    const token = createAdminSessionToken(TEAM, marker)!;
    const cookie = { cookie: `datum_admin_session=${token}` };
    expect(await getAdminAccess(request(cookie))).toMatchObject({ email: TEAM, role: "equipo" });

    state.member = { ...state.member!, password_hash: await hashAdminPassword("clave-nueva-del-companero") };
    // Las rutas de equipo y clave vacían la caché al guardar el cambio.
    clearAdminAuthCache();
    expect(await getAdminAccess(request(cookie))).toBeNull();
  });

  it("las sesiones abiertas reutilizan la comprobación unos segundos, pero el inicio de sesión no", async () => {
    const token = createAdminSessionToken(TEAM, teamCredentialMarker(state.member!.password_hash))!;
    const cookie = { cookie: `datum_admin_session=${token}` };
    expect(await getAdminAccess(request(cookie))).toMatchObject({ role: "equipo" });

    // Se desactiva al compañero sin vaciar la caché: la sesión aún vale (como máximo 15 s en otra instancia)...
    state.member = { ...state.member!, activo: false };
    expect(await getAdminAccess(request(cookie))).toMatchObject({ role: "equipo" });
    // ...pero entrar de nuevo con su clave consulta la base y ya no deja.
    expect(await getAdminAccess(request({ "x-admin-email": TEAM, "x-admin-password": TEAM_PASSWORD }))).toBeNull();
    // Y al vaciar la caché la sesión también cae.
    clearAdminAuthCache();
    expect(await getAdminAccess(request(cookie))).toBeNull();
  });

  it("una sesión de compañero no sirve para hacerse pasar por el propietario", async () => {
    const teamMarker = teamCredentialMarker(state.member!.password_hash);
    const forged = createAdminSessionToken(OWNER, teamMarker)!;
    expect(await getAdminAccess(request({ cookie: `datum_admin_session=${forged}` }))).toBeNull();
  });
});

describe("peekAdminSessionEmail", () => {
  it("lee el correo del token y devuelve null con basura", () => {
    process.env.ADMIN_PASSWORD = OWNER_PASSWORD;
    expect(peekAdminSessionEmail(createAdminSessionToken("a@b.es", "x")!)).toBe("a@b.es");
    expect(peekAdminSessionEmail("basura")).toBeNull();
    expect(peekAdminSessionEmail("")).toBeNull();
  });
});

describe("validación de compañeros", () => {
  const owners = [OWNER];

  it("acepta un alta correcta y normaliza el correo", () => {
    const result = parseTeamMemberCreate({ email: "  Ana@Example.COM ", nombre: " Ana ", password: "una-clave-larga-1" }, owners);
    expect(result).toEqual({ ok: true, value: { email: "ana@example.com", nombre: "Ana", password: "una-clave-larga-1" } });
  });

  it("rechaza correo inválido, correo del propietario y clave corta", () => {
    expect(parseTeamMemberCreate({ email: "sin-arroba", password: "una-clave-larga-1" }, owners).ok).toBe(false);
    expect(parseTeamMemberCreate({ email: OWNER, password: "una-clave-larga-1" }, owners).ok).toBe(false);
    expect(parseTeamMemberCreate({ email: "ana@example.com", password: "corta" }, owners).ok).toBe(false);
    expect(parseTeamMemberCreate(null, owners).ok).toBe(false);
  });

  it("valida los cambios y exige al menos uno", () => {
    expect(parseTeamMemberUpdate({ activo: false })).toEqual({ ok: true, value: { activo: false } });
    expect(parseTeamMemberUpdate({ password: "corta" }).ok).toBe(false);
    expect(parseTeamMemberUpdate({ activo: "no" }).ok).toBe(false);
    expect(parseTeamMemberUpdate({}).ok).toBe(false);
  });
});
