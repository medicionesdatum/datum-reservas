import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-auth";
import { adminSessionSetCookie, createAdminSessionToken } from "@/lib/admin-session";

export async function GET(request: Request) {
  const access = await getAdminAccess(request);
  if (!access) return NextResponse.json({ authenticated: false }, { status: 401 });
  return NextResponse.json({ authenticated: true, email: access.email, role: access.role });
}

/** Abre la sesión: requiere correo y clave en cabeceras y deja una cookie firmada. */
export async function POST(request: Request) {
  const access = await getAdminAccess(request);
  const token = access ? createAdminSessionToken(access.email, access.marker) : null;
  if (!access || !token) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, email: access.email, role: access.role });
  response.headers.append("Set-Cookie", adminSessionSetCookie(token));
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.headers.append("Set-Cookie", adminSessionSetCookie(null));
  return response;
}
