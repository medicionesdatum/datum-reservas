import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isTeamOrAdminAuthorized } from "@/lib/admin-auth";
import { isDemoModeEnabled } from "@/lib/runtime-config";

const noStore = { "Cache-Control": "no-store" };

/**
 * Datos del Calendario para el propietario y para el equipo técnico. Solo lo necesario para
 * ver quién va a qué hora y dónde: sin correo, teléfono, importes, facturación ni enlaces de pago.
 * Incluye las reservas web y las visitas programadas de la agenda.
 */
export async function GET(request: Request) {
  if (!(await isTeamOrAdminAuthorized(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return isDemoModeEnabled()
      ? NextResponse.json({ demo: true, reservations: [], visitas: [] }, { headers: noStore })
      : NextResponse.json({ error: "La base de datos no está configurada." }, { status: 503, headers: noStore });
  }

  const [reservations, visitas] = await Promise.all([
    supabase
      .from("reservations")
      .select("id,customer_name,service_id,full_address,visit_date,visit_time,operational_status")
      .order("visit_date", { ascending: true }),
    supabase
      .from("visitas")
      .select("id,cliente,direccion,fecha,hora,hora_fin,tecnico,estado")
      .eq("estado", "programada")
      .order("fecha", { ascending: true })
      .order("hora", { ascending: true })
  ]);

  if (reservations.error) return NextResponse.json({ error: reservations.error.message }, { status: 500, headers: noStore });
  if (visitas.error) return NextResponse.json({ error: visitas.error.message }, { status: 500, headers: noStore });

  return NextResponse.json(
    { reservations: reservations.data ?? [], visitas: visitas.data ?? [] },
    { headers: noStore }
  );
}
