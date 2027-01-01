"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { BasicServiceInfo } from "@/components/BasicServiceInfo";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNavigation } from "@/components/SiteNavigation";
import { getBookableSlots, isPastDate, nextBusinessDate } from "@/lib/availability";
import { normalizePhoneNumber } from "@/lib/phone";
import { formatDesiredDate, needsQuote, zones, type ZoneId } from "@/lib/quote-request";
import {
  calculateQuote,
  formatCurrency,
  maxBookableSurfaceLabel,
  hasRepresentation,
  premiumServiceIds,
  services
} from "@/lib/pricing";
import type { Discount, RepresentationType, ReservationInput, ServiceId } from "@/lib/types";

const steps = [
  { id: "property", label: "Tu inmueble" },
  { id: "date", label: "Fecha preferida" },
  { id: "customer", label: "Tus datos" },
  { id: "payment", label: "Pago" }
] as const;

/** Una línea de ayuda por cada entregable premium del primer paso. */
const serviceHelp: Record<ServiceId, string> = {
  plans_floor: "Planta acotada con superficies por estancia, sin secciones ni alzados.",
  plans_2d: "Plantas, secciones y alzados de fachada acotados.",
  revit_3d: "Modelo en Revit para trabajar sobre el edificio existente.",
  facades: "Alzado acotado de fachada, por superficie equivalente.",
  point_cloud: "La captura en E57/RCP, sin planos: tu equipo modela.",
  basic: ""
};

const representations: {
  id: RepresentationType;
  title: string;
  body: string;
  hint: string;
}[] = [
  {
    id: "geometria_real",
    title: "Geometría real",
    body: "Representación exacta del estado existente, con desviaciones, ángulos reales e irregularidades.",
    hint: "Para una precisión total de la realidad construida."
  },
  {
    id: "representacion_ortogonalizada",
    title: "Representación ortogonalizada",
    body: "Geometría ajustada para proyectos, distribuciones y reformas con planos limpios y fáciles de trabajar.",
    hint: "Para desarrollo técnico y documentación optimizada."
  }
];

const initialForm: ReservationInput = {
  serviceId: "plans_2d",
  surface: 0,
  additionalPlans: 0,
  additionalSections: 0,
  additionalElevations: 0,
  representation: "representacion_ortogonalizada",
  visitDate: nextBusinessDate(),
  visitTime: "09:00",
  customerName: "",
  email: "",
  phone: "",
  fullAddress: "",
  street: "",
  number: "",
  floor: "",
  postalCode: "",
  propertyFloors: 1,
  requiresInvoice: true,
  billingName: "",
  billingTaxId: "",
  billingAddress: "",
  billingPostalCode: "",
  billingCity: "",
  notes: "",
  couponCode: "",
  acceptsTerms: false,
  acceptsBalanceTerms: false,
  acceptsMarketing: false
};

/**
 * `reviews` es un componente de servidor (reseñas de Google) que se coloca antes del pie.
 * `premiumInfo` es información que solo corresponde al servicio premium: no se muestra con Planos Básicos.
 */
export default function BookingFlow({
  reviews,
  premiumInfo,
  initialMode
}: {
  reviews?: ReactNode;
  premiumInfo?: ReactNode;
  initialMode?: "premium" | "basic";
}) {
  // En la home no hay nada abierto: la reserva y la información premium aparecen al elegir un panel.
  // Las direcciones de servicio (QR) entran con su panel ya abierto.
  const [opened, setOpened] = useState(Boolean(initialMode));
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ReservationInput>(
    initialMode === "basic" ? { ...initialForm, serviceId: "basic" } : initialForm
  );
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unavailableSlots, setUnavailableSlots] = useState<string[]>([]);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [discountMessage, setDiscountMessage] = useState("");
  const [checkedDiscountKey, setCheckedDiscountKey] = useState("");
  const [zone, setZone] = useState<ZoneId | "">("");
  // El entregable hay que elegirlo; quien entra por Planos Básicos ya lo ha elegido.
  const [serviceChosen, setServiceChosen] = useState(initialMode === "basic");
  const [company, setCompany] = useState("");
  const [desiredDate, setDesiredDate] = useState("");
  const [acceptsPrivacy, setAcceptsPrivacy] = useState(false);
  const [quoteSent, setQuoteSent] = useState(false);

  const normalizedCouponCode = form.couponCode?.trim().toUpperCase() ?? "";
  const discountLookupKey = [
    normalizedCouponCode,
    form.serviceId,
    form.surface,
    form.additionalPlans,
    form.additionalSections,
    form.additionalElevations,
    form.email.trim().toLowerCase()
  ].join("|");
  const currentDiscount = checkedDiscountKey === discountLookupKey ? discount : null;
  const currentDiscountMessage = checkedDiscountKey === discountLookupKey ? discountMessage : "";
  const quote = useMemo(() => calculateQuote({ ...form, discount: currentDiscount }), [form, currentDiscount]);
  const currentStep = steps[step]?.id ?? "service";
  const isBasic = form.serviceId === "basic";
  // Fuera de Madrid ciudad o más grande que la reserva online: el mismo formulario pide presupuesto.
  const isQuote = needsQuote(form.serviceId, zone, form.surface);
  const allowedSlots = useMemo(
    () =>
      getBookableSlots(form.visitDate).filter(
        (slot) => !unavailableSlots.includes(`${form.visitDate}|${slot}`)
      ),
    [form.visitDate, unavailableSlots]
  );
  const additionalCount =
    form.serviceId === "point_cloud" || form.serviceId === "facades"
      ? 0
      : form.additionalPlans +
        (form.serviceId === "plans_2d" ? form.additionalSections + form.additionalElevations : 0);

  const floors = form.propertyFloors;
  const chargesFloors = form.serviceId !== "point_cloud" && form.serviceId !== "facades";

  // Al entrar desde una dirección de servicio (QR), se baja directamente a la reserva.
  useEffect(() => {
    if (!initialMode) return;
    document.getElementById("asistente")?.scrollIntoView({ block: "start" });
  }, [initialMode]);

  useEffect(() => {
    let isCurrent = true;
    const requestedDate = form.visitDate;
    fetch(`/api/availability?from=${requestedDate}&to=${requestedDate}`)
      .then((response) => response.json())
      .then((payload) => {
        if (!isCurrent) return;
        const nextUnavailableSlots = payload.unavailableSlots ?? [];
        const nextAllowedSlots = getBookableSlots(requestedDate).filter(
          (slot) => !nextUnavailableSlots.includes(`${requestedDate}|${slot}`)
        );
        setUnavailableSlots(nextUnavailableSlots);
        setForm((current) =>
          current.visitDate === requestedDate && !nextAllowedSlots.includes(current.visitTime)
            ? { ...current, visitTime: nextAllowedSlots[0] ?? "" }
            : current
        );
      })
      .catch(() => null);
    return () => {
      isCurrent = false;
    };
  }, [form.visitDate]);

  useEffect(() => {
    const code = form.couponCode?.trim();
    if (!code) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        code,
        serviceId: form.serviceId,
        surface: String(form.surface),
        additionalPlans: String(form.additionalPlans),
        additionalSections: String(form.additionalSections),
        additionalElevations: String(form.additionalElevations),
        email: form.email
      });

      fetch(`/api/discount-codes?${params.toString()}`, { signal: controller.signal })
        .then((response) => response.json())
        .then((payload) => {
          setDiscount(payload.discount ?? null);
          setDiscountMessage(payload.discount ? "Código aplicado." : "Código no válido o no disponible.");
          setCheckedDiscountKey(discountLookupKey);
        })
        .catch(() => null);
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    form.additionalElevations,
    form.additionalPlans,
    form.additionalSections,
    form.couponCode,
    form.email,
    form.serviceId,
    form.surface,
    discountLookupKey
  ]);

  function patchForm(update: Partial<ReservationInput>) {
    setForm((current) => ({ ...current, ...update }));
    setError("");
  }

  function selectMode(next: "premium" | "basic") {
    const scrollToBooking = () =>
      document.getElementById("asistente")?.scrollIntoView({ behavior: "smooth", block: "start" });

    if (!opened) setOpened(true);

    if ((next === "basic") === isBasic) {
      setTimeout(scrollToBooking, 0);
      return;
    }

    setError("");
    setQuoteSent(false);
    setServiceChosen(next === "basic");
    setForm((current) =>
      next === "basic"
        ? withService(current, "basic")
        : withService(current, "plans_2d")
    );
    setStep(0);
    setTimeout(scrollToBooking, 0);
  }

  /** Cambia de entregable y ajusta los adicionales, que salen de un único número de plantas, secciones y fachadas. */
  function withService(current: ReservationInput, serviceId: ServiceId): ReservationInput {
    const charges = serviceId !== "point_cloud" && serviceId !== "facades";
    return {
      ...current,
      serviceId,
      additionalPlans: charges ? Math.max(0, current.propertyFloors - 1) : 0,
      additionalSections: serviceId === "plans_2d" ? current.additionalSections : 0,
      additionalElevations: serviceId === "plans_2d" ? current.additionalElevations : 0
    };
  }

  function selectService(serviceId: ServiceId) {
    setServiceChosen(true);
    setError("");
    setForm((current) => withService(current, serviceId));
  }

  function setFloors(value: number) {
    const next = Math.min(20, Math.max(1, value));
    setError("");
    setForm((current) => ({
      ...current,
      propertyFloors: next,
      additionalPlans:
        current.serviceId === "point_cloud" || current.serviceId === "facades" ? 0 : next - 1
    }));
  }

  function validateStep(id: (typeof steps)[number]["id"]) {
    // El aviso dice qué campo falta.
    const missingText = (fields: (readonly [unknown, string])[]) => {
      const missing = fields.filter(([value]) => !value).map(([, label]) => label);
      return missing.length ? `Falta ${missing.join(", ")}.` : "";
    };

    if (id === "property") {
      const missing = missingText([
        [serviceChosen, "elegir qué necesitas"],
        [zone, "la zona del inmueble"],
        ...(isQuote
          ? []
          : ([
              [form.fullAddress, "la dirección del inmueble"],
              [form.street, "la localidad del inmueble"],
              [form.postalCode, "el código postal del inmueble"]
            ] as const)),
        [form.surface > 0, "la superficie aproximada"],
        [floors >= 1, "el número de plantas"]
      ]);
      if (missing) return missing;
      if (!isQuote && !/^\d{5}$/.test(form.postalCode)) return "El código postal del inmueble tiene 5 cifras.";
    }

    if (id === "date" && isQuote && desiredDate && desiredDate < new Date().toLocaleDateString("sv-SE")) {
      return "Esa fecha ya ha pasado: elige otra o deja el campo vacío.";
    }

    if (id === "date" && !isQuote) {
      if (isPastDate(form.visitDate)) return "No se pueden reservar fechas pasadas.";
      if (!allowedSlots.includes(form.visitTime)) {
        return "Selecciona un horario disponible con al menos 24 horas de anticipación.";
      }
    }

    if (id === "customer") {
      const missing = missingText([
        [form.customerName, "tu nombre"],
        [form.email, "tu correo electrónico"],
        [form.phone, "tu teléfono"]
      ]);
      if (missing) return missing;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return "Introduce un correo electrónico válido.";
      if (!normalizePhoneNumber(form.phone)) {
        return "Introduce un teléfono válido, por ejemplo 600 000 000 o +34 600 000 000.";
      }
      if (!isQuote) {
        const billing = missingText([
          [form.billingName, "el nombre o razón social de facturación"],
          [form.billingTaxId, "el NIF, CIF o NIE"],
          [form.billingAddress, "la dirección fiscal"],
          [form.billingPostalCode, "el código postal fiscal"],
          [form.billingCity, "la localidad fiscal"]
        ]);
        if (billing) return billing;
        if (!/^\d{5}$/.test(form.billingPostalCode)) return "Introduce un código postal de facturación válido.";
      }
    }

    if (id === "payment") {
      if (isQuote) return acceptsPrivacy ? "" : "Acepta la política de privacidad antes de enviar.";
      if (!form.acceptsTerms) return "Acepta los términos obligatorios antes de pagar.";
      if (!form.acceptsBalanceTerms) return "Acepta las condiciones del segundo pago antes de pagar.";
    }

    return "";
  }

  /** Primer paso sin completar antes de `target`: no se puede saltar a él ni más allá. */
  function firstIncompleteBefore(target: number) {
    for (let index = 0; index < target; index += 1) {
      const message = validateStep(steps[index].id);
      if (message) return { index, message };
    }
    return null;
  }

  function goToStep(target: number) {
    const pending = firstIncompleteBefore(target);
    setStep(pending ? pending.index : target);
    setError(pending ? pending.message : "");
  }

  function goNext() {
    const message = validateStep(currentStep);
    if (message) {
      setError(message);
      return;
    }

    setError("");
    setStep((current) => Math.min(steps.length - 1, current + 1));
  }

  function goBack() {
    setError("");
    setStep((current) => Math.max(0, current - 1));
  }

  async function submitReservation() {
    const pending = firstIncompleteBefore(steps.length - 1);
    const message = pending?.message ?? validateStep("payment");
    if (message) {
      if (pending) setStep(pending.index);
      setError(message);
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const notes = [company.trim() ? `Empresa o estudio: ${company.trim()}` : "", form.notes?.trim() ?? ""]
        .filter(Boolean)
        .join("\n");
      const response = await fetch(isQuote ? "/api/quote-requests" : "/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isQuote
            ? {
                serviceId: form.serviceId,
                zone,
                surface: form.surface,
                floors,
                sections: form.additionalSections + 1,
                facades: form.additionalElevations + 1,
                representation: hasRepresentation(form.serviceId) ? form.representation : "",
                desiredDate,
                name: form.customerName,
                email: form.email,
                phone: form.phone,
                company,
                address: form.fullAddress,
                city: form.street,
                postalCode: form.postalCode,
                notes: form.notes,
                acceptsPrivacy
              }
            : { ...form, notes }
        )
      });

      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "No se pudo completar el envío.");
      if (isQuote) setQuoteSent(true);
      else window.location.assign(payload.checkoutUrl);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo completar el envío."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="datum-hero">
        <div className="datum-hero-shade" />
        <SiteNavigation />

        {/* Destino del enlace «Reserva aquí» (/#reserva): qué es DATUM y los dos servicios, sin hacer scroll. */}
        <div className="relative z-10 mx-auto max-w-7xl px-5 pb-10 pt-1 md:px-8 md:pb-14 md:pt-6 scroll-mt-40" id="reserva">
          <h1 className="text-2xl font-semibold leading-tight text-white md:text-4xl">
            La realidad de tu inmueble, medida con precisión.
          </h1>
          <p className="mt-3 text-sm font-semibold leading-6 text-datum-cyan">
            Medición y estado actual · Escaneo láser 3D · Levantamiento 2D y 3D
          </p>
          <p className="mb-5 mt-2 max-w-3xl text-sm leading-6 text-slate-200 md:mb-7 md:text-base md:leading-7">
            En Madrid ciudad: nube de puntos, planos 2D o modelo Revit. Reserva online hasta 1.000 m²;
            fuera de Madrid ciudad o inmuebles mayores, pide presupuesto en el mismo formulario.
          </p>
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5" role="tablist" aria-label="Elige el tipo de servicio">
            <button
              aria-selected={opened && !isBasic}
              className={`flex flex-col rounded-2xl border p-5 text-left transition md:min-h-[300px] md:p-9 ${
                opened && !isBasic
                  ? "border-datum-cyan bg-datum-panel/90 shadow-glow"
                  : "border-datum-line bg-datum-ink/70 hover:border-datum-cyan"
              }`}
              onClick={() => selectMode("premium")}
              role="tab"
              type="button"
            >
              <span className="self-start rounded-full border border-datum-cyan/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-datum-cyan">
                Servicio premium
              </span>
              <span className="mt-3 text-2xl font-semibold leading-tight text-white md:mt-5 md:text-4xl">
                Planos Arquitectónicos
              </span>
              <span className="mt-3 text-sm leading-6 text-slate-200 md:text-base md:leading-7">
                Planos 2D completos, modelo 3D o nube de puntos, con secciones y fachadas. Para estudios de
                arquitectura e interiorismo.
              </span>
              <span className="mt-auto pt-4 md:pt-8">
                <span className="inline-flex rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink">
                  Reservar
                </span>
              </span>
            </button>

            <button
              aria-selected={opened && isBasic}
              className={`flex flex-col rounded-2xl border p-5 text-left transition md:min-h-[300px] md:p-9 ${
                opened && isBasic
                  ? "border-datum-cyan bg-datum-panel/90 shadow-glow"
                  : "border-datum-line bg-datum-ink/70 hover:border-datum-cyan"
              }`}
              onClick={() => selectMode("basic")}
              role="tab"
              type="button"
            >
              <span className="self-start rounded-full border border-datum-cyan/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-datum-cyan">
                Servicio Basic
              </span>
              <span className="mt-3 text-2xl font-semibold leading-tight text-white md:mt-5 md:text-4xl">
                Planos Básicos
              </span>
              <span className="mt-3 text-sm leading-6 text-slate-200 md:text-base md:leading-7">
                Planta acotada del inmueble. Para inmobiliarias, reformas y particulares.
              </span>
              <span className="mt-auto pt-4 md:pt-8">
                <span className="inline-flex rounded border border-datum-cyan px-6 py-3 font-semibold text-datum-cyan">
                  Reservar
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <div hidden={!opened}>
      <main className="px-4 py-10 md:px-8 md:py-16" id="asistente">
        <div className="mx-auto mb-8 max-w-7xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-datum-cyan">
            {isBasic ? "Servicio Basic · Reserva online" : "Servicio premium · Reserva online"}
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-white md:text-4xl">
            {isBasic ? "Planos Básicos" : "Reserva tu medición premium"}
          </h2>
        </div>
        {isBasic ? <BasicServiceInfo onShowPremium={() => selectMode("premium")} /> : null}

        <section
          className={`mx-auto grid max-w-7xl gap-6 ${
            currentStep === "payment" ? "lg:grid-cols-1" : "lg:grid-cols-[1fr_360px]"
          }`}
        >
          <div className="rounded-lg border border-datum-line bg-datum-panel/80 p-5 shadow-glow md:p-8">
            <div className="mb-6 flex flex-wrap gap-2">
              {steps.map((item, index) => (
                <button
                  key={item.id}
                  className={`rounded px-3 py-2 text-xs font-semibold ${
                    index === step
                      ? "bg-datum-cyan text-datum-ink"
                      : index < step
                        ? "bg-white/15 text-white"
                        : "bg-white/5 text-slate-400"
                  }`}
                  onClick={() => goToStep(index)}
                  type="button"
                >
                  {index + 1}. {item.id === "payment" && isQuote ? "Presupuesto" : item.label}
                </button>
              ))}
            </div>

          {quoteSent ? (
            <section role="status">
              <h2 className="text-2xl font-semibold">Solicitud enviada</h2>
              <p className="mt-3 text-slate-200">
                Hemos recibido tu solicitud de presupuesto. La revisaremos y te responderemos por correo o teléfono en
                horario laborable (lunes a jueves de 8:30 a 17:00, viernes de 8:30 a 14:30).
              </p>
            </section>
          ) : null}

          {!quoteSent && currentStep === "property" ? (
            <StepProperty
              form={form}
              zone={zone}
              serviceChosen={serviceChosen}
              isQuote={isQuote}
              quote={quote}
              chargesFloors={chargesFloors}
              onZone={(value) => {
                setZone(value);
                setError("");
                // En Madrid ciudad la localidad no se pregunta: es Madrid.
                setForm((current) => ({
                  ...current,
                  street: value === "madrid_ciudad" ? "Madrid" : current.street === "Madrid" ? "" : current.street
                }));
              }}
              onService={selectService}
              onFloors={setFloors}
              onChange={patchForm}
            />
          ) : null}

          {!quoteSent && currentStep === "date" ? (
            isQuote ? (
              <section>
                <h2 className="text-2xl font-semibold">Fecha preferida</h2>
                <p className="mt-2 text-sm text-slate-300">
                  Este encargo va con presupuesto previo, así que la fecha se acuerda contigo después.
                </p>
                <Field
                  className="mt-5 block"
                  hint="opcional"
                  label="¿Para cuándo lo necesitas?"
                  type="date"
                  min={new Date().toLocaleDateString("sv-SE")}
                  value={desiredDate}
                  onChange={setDesiredDate}
                />
              </section>
            ) : (
              <StepDate form={form} allowedSlots={allowedSlots} onChange={patchForm} />
            )
          ) : null}

          {!quoteSent && currentStep === "customer" ? (
            <StepCustomer
              form={form}
              isQuote={isQuote}
              company={company}
              onCompany={setCompany}
              onChange={patchForm}
            />
          ) : null}

          {!quoteSent && currentStep === "payment" ? (
            isQuote ? (
              <section>
                <h2 className="text-2xl font-semibold">Enviar solicitud de presupuesto</h2>
                <dl className="mt-5 grid gap-3 rounded-lg border border-datum-line bg-white/5 p-5 text-sm md:grid-cols-2">
                  <SummaryLine label="Servicio" value={services[form.serviceId].name} />
                  <SummaryLine label="Zona" value={zones.find((item) => item.id === zone)?.label ?? ""} />
                  <SummaryLine label="Superficie" value={`${form.surface} m²`} />
                  <SummaryLine label="Plantas" value={`${floors}`} />
                  <SummaryLine label="Contacto" value={form.customerName} />
                  <SummaryLine label="Para cuándo" value={formatDesiredDate(desiredDate) || "Sin indicar"} />
                </dl>
                <p className="mt-3 text-sm text-slate-300">
                  No se paga nada ahora. Te enviaremos el presupuesto y, si te encaja, acordamos la visita.
                </p>
                <label className="mt-5 flex gap-3 text-sm text-slate-200">
                  <input
                    checked={acceptsPrivacy}
                    className="mt-1 size-4"
                    onChange={(event) => {
                      setAcceptsPrivacy(event.target.checked);
                      setError("");
                    }}
                    type="checkbox"
                  />
                  <span>
                    Acepto la{" "}
                    <a className="text-datum-cyan underline" href="/privacidad" target="_blank">política de privacidad</a>.
                  </span>
                </label>
              </section>
            ) : (
              <StepPayment
                form={form}
                additionalCount={additionalCount}
                discountMessage={currentDiscountMessage}
                quote={quote}
                onChange={patchForm}
              />
            )
          ) : null}

          {error ? (
            <p className="mt-5 rounded border border-red-400/50 bg-red-500/10 p-4 text-sm text-red-100">
              {error}
            </p>
          ) : null}

          {quoteSent ? null : (
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <button
              className="rounded border border-datum-line px-5 py-3 text-slate-100 transition hover:border-datum-cyan disabled:opacity-40"
              disabled={step === 0}
              onClick={goBack}
              type="button"
            >
              Volver
            </button>
            {step < steps.length - 1 ? (
              <button
                className="rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={goNext}
                type="button"
              >
                Continuar
              </button>
            ) : (
              <button
                className="rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink transition hover:bg-cyan-200 disabled:opacity-50"
                disabled={isSubmitting}
                onClick={submitReservation}
                type="button"
              >
                {isQuote
                  ? isSubmitting ? "Enviando..." : "Enviar solicitud de presupuesto"
                  : isSubmitting ? "Preparando pago..." : "Pagar depósito y reservar"}
              </button>
            )}
          </div>
          )}
          </div>

        {currentStep !== "payment" ? (
        <aside className="h-fit rounded-lg border border-datum-line bg-white/8 p-5">
          <p className="text-sm uppercase tracking-[0.2em] text-datum-cyan">
            Resumen
          </p>
          <h2 className="mt-3 text-xl font-semibold text-white">
            {serviceChosen ? services[form.serviceId].name : "Elige qué necesitas"}
          </h2>
          <dl className="mt-5 space-y-3 text-sm">
            <SummaryLine label={form.serviceId === "facades" ? "Superficie equivalente" : "Superficie"} value={`${form.surface || 0} m²`} />
            {isQuote ? <SummaryLine label="Precio" value="A presupuesto" strong /> : null}
            {isQuote || !serviceChosen ? null : (
              <>
            <SummaryLine label="Rango" value={quote.rangeLabel || "Pendiente"} />
            <SummaryLine label={isBasic ? "Plantas adicionales" : "Extras de representación"} value={`${additionalCount}`} />
            <SummaryLine label="Base imponible" value={formatCurrency(quote.taxableBase)} />
            <SummaryLine label="IVA 21%" value={formatCurrency(quote.vat)} />
            <SummaryLine label="Total" value={formatCurrency(quote.total)} strong />
            <SummaryLine label="Depósito" value={formatCurrency(quote.deposit)} strong />
            <SummaryLine label="Saldo pendiente" value={formatCurrency(quote.pendingBalance)} />
              </>
            )}
          </dl>
          {isQuote ? null : (
          <div className="mt-6 rounded border border-datum-line bg-datum-ink/70 p-4 text-sm leading-6 text-slate-300">
            <p>
              Precios válidos para Madrid ciudad. Fuera del municipio de Madrid, pide presupuesto en este mismo formulario o <QuoteMailLink />.
            </p>
            <p className="mt-3 text-slate-200">
              Una vez confirmado el pago, nuestro técnico contactará contigo
              para coordinar la medición en la dirección proporcionada.
            </p>
            <p className="mt-3 text-slate-300">
              Podrás solicitar un cambio de día hasta 48 horas antes de la cita.
              Pasado ese plazo, cualquier modificación deberá coordinarse
              directamente con DATUM.
            </p>
          </div>
          )}
        </aside>
        ) : null}
        </section>
      </main>

      {!isBasic && premiumInfo ? (
        // Marca dónde acaba la reserva: otra franja de fondo, con su propio rótulo.
        <div className="border-t-2 border-datum-cyan/40 bg-white/[0.04] py-10 md:py-14">
          <p className="mx-auto mb-6 max-w-7xl px-4 text-xs font-semibold uppercase tracking-[0.24em] text-datum-cyan md:px-8">
            Información del servicio
          </p>
          {premiumInfo}
        </div>
      ) : null}
      </div>
      {reviews}

      <SiteFooter />
    </div>
  );
}

/** Alternativa al formulario para pedir presupuesto. */
function QuoteMailLink() {
  return (
    <a
      className="text-datum-cyan underline underline-offset-4"
      href="mailto:info@medicionesdatum.es?subject=Solicitud%20de%20presupuesto"
    >
      escríbenos a info@medicionesdatum.es
    </a>
  );
}

function choiceClass(selected: boolean) {
  return `rounded-lg border p-4 text-left transition ${
    selected ? "border-datum-cyan bg-datum-cyan/10" : "border-datum-line bg-white/5 hover:border-datum-cyan"
  }`;
}

function Required() {
  return <span className="text-datum-cyan"> *</span>;
}

function StepProperty({
  form,
  zone,
  serviceChosen,
  isQuote,
  quote,
  chargesFloors,
  onZone,
  onService,
  onFloors,
  onChange
}: {
  form: ReservationInput;
  zone: ZoneId | "";
  serviceChosen: boolean;
  isQuote: boolean;
  quote: ReturnType<typeof calculateQuote>;
  chargesFloors: boolean;
  onZone: (zone: ZoneId) => void;
  onService: (serviceId: ServiceId) => void;
  onFloors: (floors: number) => void;
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  const isFacades = form.serviceId === "facades";
  return (
    <section>
      <h2 className="text-2xl font-semibold">Tu inmueble</h2>

      {/* Planos Básicos es un servicio aparte: no se ofrece junto a los premium. */}
      {form.serviceId === "basic" ? null : (
        <>
      <p className="mt-6 font-semibold text-white">¿Qué necesitas?<Required /></p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {premiumServiceIds.map((id) => (
          <button
            aria-pressed={serviceChosen && form.serviceId === id}
            className={choiceClass(serviceChosen && form.serviceId === id)}
            key={id}
            onClick={() => onService(id)}
            type="button"
          >
            <span className="block font-semibold text-white">{services[id].name}</span>
            <span className="mt-1 block text-sm leading-6 text-slate-300">{serviceHelp[id]}</span>
            <span className="mt-2 block text-sm text-datum-cyan">
              Desde {formatCurrency(services[id].from)} + IVA · Entrega {services[id].delivery}
            </span>
          </button>
        ))}
      </div>
        </>
      )}

      <p className="mt-6 font-semibold text-white">¿Dónde está?<Required /></p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {zones.map((item) => (
          <button
            aria-pressed={zone === item.id}
            className={choiceClass(zone === item.id)}
            key={item.id}
            onClick={() => onZone(item.id)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Field label="Dirección del inmueble" className="md:col-span-2" required={!isQuote} hint={isQuote ? "opcional" : undefined} value={form.fullAddress} onChange={(fullAddress) => onChange({ fullAddress })} />
        {zone === "madrid_ciudad" ? null : (
          <Field label="Localidad" required={!isQuote} hint={isQuote ? "opcional" : undefined} value={form.street ?? ""} onChange={(street) => onChange({ street })} />
        )}
        <Field label="Código postal" required={!isQuote} hint={isQuote ? "opcional" : undefined} value={form.postalCode} onChange={(postalCode) => onChange({ postalCode })} />
      </div>

      <label className="mt-6 block" htmlFor="surface">
        <span className="font-semibold text-white">Superficie aproximada en m²<Required /></span>
        <span className="mt-1 block text-sm text-slate-300">
          {isFacades
            ? "Superficie equivalente de fachada: suma cada módulo distinto (planta baja, primera, segunda…). Las plantas que repiten el mismo despiece no suman."
            : "Contando todas las plantas a representar."}
        </span>
      </label>
      <input
        className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 text-lg"
        id="surface"
        inputMode="numeric"
        min="1"
        onChange={(event) => onChange({ surface: Number(event.target.value) })}
        type="number"
        value={form.surface || ""}
      />

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <Quantity label="Número de plantas *" min={1} value={form.propertyFloors} onChange={onFloors} />
        {form.serviceId === "plans_2d" ? (
          <>
            <Quantity
              label="Secciones"
              min={1}
              value={form.additionalSections + 1}
              onChange={(value) => onChange({ additionalSections: Math.max(0, value - 1) })}
            />
            <Quantity
              label="Fachadas"
              min={1}
              value={form.additionalElevations + 1}
              onChange={(value) => onChange({ additionalElevations: Math.max(0, value - 1) })}
            />
          </>
        ) : null}
      </div>
      {serviceChosen && chargesFloors && !isQuote && quote.additionalUnitPrice ? (
        <p className="mt-3 text-sm text-slate-300">
          Incluye 1 {form.serviceId === "plans_2d" ? "planta, 1 sección y 1 fachada" : "planta"}. Cada unidad adicional:{" "}
          <span className="font-semibold text-white">{formatCurrency(quote.additionalUnitPrice)} + IVA</span>.
        </p>
      ) : null}

      {serviceChosen && hasRepresentation(form.serviceId) ? (
        <>
          <p className="mt-6 font-semibold text-white">Tipo de representación</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {representations.map((item) => (
              <button
                aria-pressed={form.representation === item.id}
                className={choiceClass(form.representation === item.id)}
                key={item.id}
                onClick={() => onChange({ representation: item.id })}
                type="button"
              >
                <span className="block font-semibold text-white">{item.title}</span>
                <span className="mt-1 block text-sm leading-6 text-slate-300">{item.body}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {isQuote ? (
        <div className="mt-6 rounded border border-datum-cyan bg-datum-cyan/10 p-5">
          <p className="font-semibold text-white">Este encargo va con presupuesto previo</p>
          <p className="mt-2 text-slate-200">
            La reserva online cubre Madrid ciudad hasta {maxBookableSurfaceLabel(form.serviceId)} m². Sigue rellenando el
            formulario y envíanos la solicitud o, si lo prefieres, <QuoteMailLink />.
          </p>
        </div>
      ) : null}
    </section>
  );
}

function StepDate({
  form,
  allowedSlots,
  onChange
}: {
  form: ReservationInput;
  allowedSlots: string[];
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  const selectedDate = new Date(`${form.visitDate}T12:00:00`);
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const monthLabel = new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric"
  }).format(visibleMonth);
  const nextVisibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  const nextMonthLabel = new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric"
  }).format(nextVisibleMonth);
  const selectedLabel = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(selectedDate);

  function selectDate(dateValue: string) {
    const slots = getBookableSlots(dateValue);
    onChange({
      visitDate: dateValue,
      visitTime: slots.includes(form.visitTime) ? form.visitTime : (slots[0] ?? "")
    });
  }

  return (
    <section>
      <h2 className="text-2xl font-semibold">Fecha y hora</h2>
      <p className="mt-2 text-sm text-slate-300">
        Selecciona un día disponible y después el horario de la visita. Las
        reservas deben hacerse con al menos 24 horas de anticipación.
      </p>

      <div className="mt-5 max-w-xl rounded-lg border border-datum-line bg-white/5 p-4 md:p-5">
        <div className="flex items-center justify-between gap-4">
          <button
            aria-label="Mes anterior"
            className="focus-ring flex size-10 items-center justify-center rounded border border-datum-line text-xl text-white transition hover:border-datum-cyan"
            onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            type="button"
          >
            ‹
          </button>
          <p className="text-center font-semibold capitalize text-white">{monthLabel}</p>
          <button
            aria-label="Mes siguiente"
            className="focus-ring flex size-10 items-center justify-center rounded border border-datum-line text-xl text-white transition hover:border-datum-cyan"
            onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            type="button"
          >
            ›
          </button>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <CalendarMonth
            month={visibleMonth}
            selectedDate={form.visitDate}
            title={monthLabel}
            onSelect={selectDate}
          />
          <CalendarMonth
            month={nextVisibleMonth}
            selectedDate={form.visitDate}
            title={nextMonthLabel}
            onSelect={selectDate}
          />
        </div>
      </div>

      <div className="mt-6">
        <p className="font-semibold capitalize text-white">{selectedLabel}</p>
        <p className="mt-1 text-sm text-slate-400">Horas disponibles</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {allowedSlots.map((slot) => (
          <button
            className={`rounded px-5 py-3 font-semibold transition ${
              form.visitTime === slot
                ? "bg-datum-cyan text-datum-ink"
                : "border border-datum-line bg-white/5 text-white hover:border-datum-cyan"
            }`}
            key={slot}
            onClick={() => onChange({ visitTime: slot })}
            type="button"
          >
            {slot}
          </button>
        ))}
        {!allowedSlots.length ? (
          <p className="rounded border border-datum-line bg-white/5 p-4 text-sm text-slate-300">
            No hay horarios automáticos para esta fecha. Para reservar fuera de
            los horarios establecidos, contacta en info@medicionesdatum.es.
          </p>
        ) : null}
      </div>
    </section>
  );
}

const calendarWeekdays = ["L", "M", "X", "J", "V", "S", "D"];

function CalendarMonth({
  month,
  selectedDate,
  title,
  onSelect
}: {
  month: Date;
  selectedDate: string;
  title: string;
  onSelect: (dateValue: string) => void;
}) {
  const calendarDays = getCalendarDays(month);

  return (
    <div>
      <p className="mb-3 text-center text-sm font-semibold capitalize text-slate-200">{title}</p>
      <div className="grid grid-cols-7 gap-1 text-center">
        {calendarWeekdays.map((weekday) => (
          <span className="py-2 text-xs font-semibold uppercase text-slate-400" key={weekday}>
            {weekday}
          </span>
        ))}
        {calendarDays.map((day) => {
          const dateValue = toDateValue(day);
          const isCurrentMonth = day.getMonth() === month.getMonth();
          const isAvailable = isCurrentMonth && !isPastDate(dateValue) && getBookableSlots(dateValue).length > 0;
          const isSelected = dateValue === selectedDate;

          return (
            <button
              aria-label={new Intl.DateTimeFormat("es-ES", { dateStyle: "full" }).format(day)}
              className={`focus-ring aspect-square min-h-9 rounded text-sm font-semibold transition ${
                isSelected
                  ? "bg-datum-cyan text-datum-ink"
                  : isAvailable
                    ? "text-white hover:bg-white/15"
                    : "cursor-not-allowed text-slate-600"
              }`}
              disabled={!isAvailable}
              key={dateValue}
              onClick={() => onSelect(dateValue)}
              type="button"
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function getCalendarDays(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - mondayOffset);

  return Array.from({ length: 42 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
  );
}

function toDateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function StepCustomer({
  form,
  isQuote,
  company,
  onCompany,
  onChange
}: {
  form: ReservationInput;
  isQuote: boolean;
  company: string;
  onCompany: (value: string) => void;
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  return (
    <section>
      <h2 className="text-2xl font-semibold">Tus datos</h2>
      <p className="mt-2 text-sm text-slate-400">Los campos con * son obligatorios.</p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Field label="Nombre completo" required value={form.customerName} onChange={(customerName) => onChange({ customerName })} />
        <Field label="Teléfono" required type="tel" value={form.phone} onChange={(phone) => onChange({ phone })} />
        <Field label="Correo electrónico" required type="email" value={form.email} onChange={(email) => onChange({ email })} />
        <Field label="Empresa o estudio" hint="opcional" value={company} onChange={onCompany} />
        <label className="md:col-span-2">
          <span className="text-sm text-slate-300">Comentarios (opcional)</span>
          <textarea
            className="focus-ring mt-2 min-h-28 w-full rounded border border-datum-line bg-white px-4 py-3"
            onChange={(event) => onChange({ notes: event.target.value })}
            value={form.notes}
          />
        </label>
      </div>

      {isQuote ? null : (
        <div className="mt-7 border-t border-datum-line pt-7">
          <h3 className="text-lg font-semibold text-white">Datos de facturación</h3>
          <p className="mt-2 text-sm text-slate-400">Indica los datos fiscales que deben aparecer en la factura.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field className="md:col-span-2" label="Nombre o razón social" required value={form.billingName} onChange={(billingName) => onChange({ billingName })} />
            <Field label="NIF, CIF o NIE" required value={form.billingTaxId} onChange={(billingTaxId) => onChange({ billingTaxId })} />
            <Field label="Código postal fiscal" required value={form.billingPostalCode} onChange={(billingPostalCode) => onChange({ billingPostalCode })} />
            <Field className="md:col-span-2" label="Dirección fiscal" required value={form.billingAddress} onChange={(billingAddress) => onChange({ billingAddress })} />
            <Field label="Localidad fiscal" required value={form.billingCity} onChange={(billingCity) => onChange({ billingCity })} />
          </div>
        </div>
      )}
    </section>
  );
}

function StepPayment({
  form,
  additionalCount,
  discountMessage,
  quote,
  onChange
}: {
  form: ReservationInput;
  additionalCount: number;
  discountMessage: string;
  quote: ReturnType<typeof calculateQuote>;
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  return (
    <section>
      <h2 className="text-2xl font-semibold">Resumen y pago</h2>
      <div className="mt-5 rounded-lg border border-datum-line bg-white/5 p-5">
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          <SummaryLine label="Servicio" value={services[form.serviceId].name} />
          <SummaryLine label={form.serviceId === "facades" ? "Superficie equivalente" : "Superficie"} value={`${form.surface} m²`} />
          <SummaryLine label="Rango" value={quote.rangeLabel} />
          <SummaryLine label={form.serviceId === "basic" ? "Plantas adicionales" : "Extras de representación"} value={`${additionalCount}`} />
          {form.serviceId !== "point_cloud" && form.serviceId !== "facades" && form.serviceId !== "basic" ? (
            <SummaryLine label="Representación" value={form.representation === "geometria_real" ? "Geometría real" : "Representación ortogonalizada"} />
          ) : null}
          <SummaryLine label="Fecha y hora" value={`${form.visitDate} ${form.visitTime}`} />
          <SummaryLine label="Factura" value={form.billingName} />
          <SummaryLine label="Base imponible" value={formatCurrency(quote.taxableBase)} />
          <SummaryLine label="IVA 21%" value={formatCurrency(quote.vat)} />
          <SummaryLine label="Total" value={formatCurrency(quote.total)} strong />
          <SummaryLine label="Depósito para reservar" value={formatCurrency(quote.deposit)} strong />
          <SummaryLine label="Saldo pendiente*" value={formatCurrency(quote.pendingBalance)} />
        </dl>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-400">
        * El saldo pendiente corresponde al segundo pago, que deberá abonarse
        una vez finalizada la documentación y antes de su entrega. Su importe
        podrá variar si, tras revisar el alcance real de los trabajos, este
        difiere del indicado en la reserva.
      </p>
      <label className="mt-5 block">
        <span className="text-sm text-slate-300">Cupón de descuento</span>
        <input
          className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 md:max-w-sm"
          onChange={(event) => onChange({ couponCode: event.target.value })}
          placeholder="Escribe aquí tu código"
          value={form.couponCode}
        />
        {discountMessage ? (
          <span className="mt-2 block text-sm text-slate-300">{discountMessage}</span>
        ) : null}
      </label>
      <label className="mt-5 flex gap-3 text-sm text-slate-200">
        <input
          checked={form.acceptsTerms}
          className="mt-1 size-4"
          onChange={(event) => onChange({ acceptsTerms: event.target.checked })}
          type="checkbox"
        />
        <span>
          Acepto los <a className="text-datum-cyan underline" href="/terminos" target="_blank">términos y condiciones</a>, la{" "}
          <a className="text-datum-cyan underline" href="/politica-cancelacion" target="_blank">política de cancelación</a> y la{" "}
          <a className="text-datum-cyan underline" href="/privacidad" target="_blank">política de privacidad</a>. Entiendo que puedo solicitar un cambio de día
          hasta 48 horas antes de la cita; después de ese plazo, deberé
          contactar directamente con DATUM para coordinar cualquier modificación.
        </span>
      </label>
      <label className="mt-3 flex gap-3 text-sm text-slate-200">
        <input
          checked={form.acceptsBalanceTerms}
          className="mt-1 size-4"
          onChange={(event) => onChange({ acceptsBalanceTerms: event.target.checked })}
          type="checkbox"
        />
        <span>
          Entiendo y acepto que el saldo pendiente* corresponde al segundo pago,
          que se abonará antes de la entrega de la documentación, y que su
          importe puede variar si el alcance real de los trabajos difiere del
          indicado en la reserva.
        </span>
      </label>
      <label className="mt-3 flex gap-3 text-sm text-slate-300">
        <input
          checked={form.acceptsMarketing}
          className="mt-1 size-4"
          onChange={(event) => onChange({ acceptsMarketing: event.target.checked })}
          type="checkbox"
        />
        <span>Acepto recibir comunicaciones comerciales de DATUM.</span>
      </label>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  className = "",
  required = false,
  hint,
  min
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  className?: string;
  required?: boolean;
  hint?: string;
  min?: string;
}) {
  return (
    <label className={className}>
      <span className="text-sm text-slate-300">
        {label}
        {required ? <Required /> : null}
        {hint ? ` (${hint})` : ""}
      </span>
      <input
        aria-required={required}
        min={min}
        className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 [color-scheme:light]"
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
      />
    </label>
  );
}

function Quantity({
  label,
  min = 0,
  value,
  onChange
}: {
  label: string;
  min?: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-lg border border-datum-line bg-white/5 p-4">
      <p className="text-sm text-slate-300">{label}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          className="size-10 rounded border border-datum-line text-xl"
          onClick={() => onChange(Math.max(min, value - 1))}
          type="button"
        >
          -
        </button>
        <span className="text-2xl font-semibold">{value}</span>
        <button
          className="size-10 rounded border border-datum-line text-xl"
          onClick={() => onChange(value + 1)}
          type="button"
        >
          +
        </button>
      </div>
    </div>
  );
}

function SummaryLine({
  label,
  value,
  strong
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 border-b border-white/10 pb-2">
      <dt className="text-slate-300">{label}</dt>
      <dd className={strong ? "font-semibold text-datum-cyan" : "text-white"}>{value}</dd>
    </div>
  );
}
