import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { sendReservationEmail } from "@/lib/email";
import { parseQuoteRequest, quoteRequestEmail } from "@/lib/quote-request";
import { consumeRateLimit } from "@/lib/rate-limit";
import { notificationEmails } from "@/lib/reservation-emails";

/** Solicitud de presupuesto del asistente (fuera de Madrid ciudad o mayor que la reserva online). Llega por correo. */
export async function POST(request: Request) {
  const rateLimit = consumeRateLimit(request, { scope: "quote-request", limit: 5, windowMs: 15 * 60 * 1000 });
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Demasiados envíos seguidos. Inténtalo en unos minutos." }, { status: 429 });
  }

  const parsed = parseQuoteRequest(await request.json().catch(() => null));
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    await sendReservationEmail({
      to: notificationEmails(),
      ...quoteRequestEmail(parsed.data),
      // «Responder» contesta directamente al cliente.
      replyTo: parsed.data.email,
      idempotencyKey: `quote-${randomUUID()}`
    });
  } catch (error) {
    console.error("No se pudo enviar la solicitud de presupuesto", error);
    return NextResponse.json(
      { error: "No se pudo enviar la solicitud. Escríbenos a info@medicionesdatum.es o llámanos." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true });
}
