"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { BasicServiceInfo } from "@/components/BasicServiceInfo";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNavigation } from "@/components/SiteNavigation";
import { getBookableSlots, isPastDate, nextBusinessDate } from "@/lib/availability";
import { normalizePhoneNumber } from "@/lib/phone";
import {
  calculateQuote,
  formatCurrency,
  maxBookableSurface,
  maxBookableSurfaceLabel,
  premiumServiceIds,
  services
} from "@/lib/pricing";
import type { Discount, RepresentationType, ReservationInput, ServiceId } from "@/lib/types";

const steps = [
  { id: "service", label: "Servicio" },
  { id: "features", label: "Características" },
  { id: "representation", label: "Representación" },
  { id: "customer", label: "Datos" },
  { id: "date", label: "Fecha" },
  { id: "payment", label: "Pago" }
] as const;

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
  surface: 50,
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
  const [step, setStep] = useState(initialMode === "basic" ? 1 : 0);
  const [form, setForm] = useState<ReservationInput>(
    initialMode === "basic" ? { ...initialForm, serviceId: "basic" } : initialForm
  );
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unavailableSlots, setUnavailableSlots] = useState<string[]>([]);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [discountMessage, setDiscountMessage] = useState("");
  const [checkedDiscountKey, setCheckedDiscountKey] = useState("");
  const [outsideMadrid, setOutsideMadrid] = useState(false);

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
  // La nube de puntos, Solo fachadas y Planos Básicos no tienen tipo de representación.
  const skipsRepresentation =
    form.serviceId === "point_cloud" || form.serviceId === "facades" || isBasic;
  // Planos Básicos se elige desde su panel de la home: no pasa por "Elige tu servicio".
  const hiddenStepIds: string[] = [
    ...(skipsRepresentation ? ["representation"] : []),
    ...(isBasic ? ["service"] : [])
  ];
  const visibleSteps = steps
    .map((item, index) => ({ ...item, index }))
    .filter((item) => !hiddenStepIds.includes(item.id));
  const firstStep = visibleSteps[0]?.index ?? 0;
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

  // Al entrar desde una dirección de servicio (QR), se baja directamente a la reserva.
  useEffect(() => {
    if (!initialMode) return;
    document.getElementById("reserva")?.scrollIntoView({ block: "start" });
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
      document.getElementById("reserva")?.scrollIntoView({ behavior: "smooth", block: "start" });

    if (!opened) setOpened(true);

    if ((next === "basic") === isBasic) {
      setTimeout(scrollToBooking, 0);
      return;
    }

    setOutsideMadrid(false);
    setError("");
    setForm((current) =>
      next === "basic"
        ? { ...current, serviceId: "basic", additionalPlans: 0, additionalSections: 0, additionalElevations: 0 }
        : { ...current, serviceId: "plans_2d" }
    );
    setStep(next === "basic" ? 1 : 0);
    setTimeout(scrollToBooking, 0);
  }

  function selectService(serviceId: ServiceId) {
    patchForm({
      serviceId,
      ...(serviceId === "point_cloud" || serviceId === "facades"
        ? {
            additionalPlans: 0,
            additionalSections: 0,
            additionalElevations: 0
          }
        : {}),
      ...(serviceId === "revit_3d" || serviceId === "plans_floor"
        ? {
            additionalSections: 0,
            additionalElevations: 0
          }
        : {})
    });
  }

  function validateCurrentStep() {
    if (currentStep === "service" && outsideMadrid) {
      return "Para inmuebles fuera de Madrid ciudad, escríbenos a info@medicionesdatum.es para preparar una propuesta personalizada.";
    }

    if (currentStep === "features" && (!form.surface || form.surface <= 0)) {
      return "Introduce una superficie válida.";
    }

    if (currentStep === "features" && form.surface > maxBookableSurface(form.serviceId)) {
      return `Para inmuebles superiores a ${maxBookableSurfaceLabel(form.serviceId)} m², el presupuesto se realiza de forma personalizada.`;
    }

    if (currentStep === "representation" && !form.representation) {
      return "Selecciona un tipo de representación.";
    }

    if (currentStep === "date") {
      if (isPastDate(form.visitDate)) return "No se pueden reservar fechas pasadas.";
      if (!allowedSlots.includes(form.visitTime)) {
        return "Selecciona un horario disponible con al menos 24 horas de anticipación.";
      }
    }

    if (currentStep === "customer") {
      if (!form.customerName || !form.email || !form.phone) {
        return "Completa tus datos personales.";
      }
      if (!normalizePhoneNumber(form.phone)) {
        return "Introduce un teléfono válido, por ejemplo 600 000 000 o +34 600 000 000.";
      }
      if (!form.fullAddress || !form.street || !form.postalCode || !form.propertyFloors) {
        return "Completa los datos del inmueble.";
      }
      if (
        !form.billingName ||
        !form.billingTaxId ||
        !form.billingAddress ||
        !form.billingPostalCode ||
        !form.billingCity
      ) {
        return "Completa los datos de facturación.";
      }
      if (!/^\d{5}$/.test(form.billingPostalCode)) {
        return "Introduce un código postal de facturación válido.";
      }
    }

    if (currentStep === "payment" && !form.acceptsTerms) {
      return "Acepta los términos obligatorios antes de pagar.";
    }

    if (currentStep === "payment" && !form.acceptsBalanceTerms) {
      return "Acepta las condiciones del segundo pago antes de pagar.";
    }

    return "";
  }

  function goNext() {
    const message = validateCurrentStep();
    if (message) {
      setError(message);
      return;
    }

    setStep((current) => moveStep(current, 1));
  }

  function goBack() {
    setStep((current) => moveStep(current, -1));
  }

  function moveStep(from: number, direction: 1 | -1) {
    let next = from + direction;
    while (next >= 0 && next < steps.length && hiddenStepIds.includes(steps[next].id)) next += direction;
    return next < 0 || next >= steps.length ? from : next;
  }

  async function submitReservation() {
    const message = validateCurrentStep();
    if (message) {
      setError(message);
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "No se pudo crear la reserva.");
      window.location.href = payload.checkoutUrl;
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "No se pudo iniciar el pago."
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

        <div className="relative z-10 mx-auto max-w-7xl px-5 pb-10 pt-6 md:px-8 md:pb-14 md:pt-10">
          <h1 className="sr-only">La realidad de tu inmueble, medida con precisión.</h1>
          <div className="grid gap-5 lg:grid-cols-2" role="tablist" aria-label="Elige el tipo de servicio">
            <button
              aria-selected={opened && !isBasic}
              className={`flex min-h-[320px] flex-col rounded-2xl border p-7 text-left transition md:p-9 ${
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
              <span className="mt-5 text-3xl font-semibold leading-tight text-white md:text-4xl">
                Planos Arquitectónicos
              </span>
              <span className="mt-4 text-base leading-7 text-slate-200">
                Dirigido a: estudios de arquitectura/ingeniería e interiorismo o profesionales independientes de la
                arquitectura/ingeniería.
              </span>
              <span className="mt-auto pt-8">
                <span className="inline-flex rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink">
                  Reservar
                </span>
              </span>
            </button>

            <button
              aria-selected={opened && isBasic}
              className={`flex min-h-[320px] flex-col rounded-2xl border p-7 text-left transition md:p-9 ${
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
              <span className="mt-5 text-3xl font-semibold leading-tight text-white md:text-4xl">
                Planos Básicos
              </span>
              <span className="mt-4 text-base leading-7 text-slate-200">
                Dirigido a: agencias inmobiliarias, pequeñas empresas de reforma y particulares.
              </span>
              <span className="mt-auto pt-8">
                <span className="inline-flex rounded border border-datum-cyan px-6 py-3 font-semibold text-datum-cyan">
                  Reservar
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <div hidden={!opened}>
      <main className="px-4 py-10 md:px-8 md:py-16" id="reserva">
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
              {visibleSteps.map((item, displayIndex) => (
                <button
                  key={item.id}
                  className={`rounded px-3 py-2 text-xs font-semibold ${
                    item.index === step
                      ? "bg-datum-cyan text-datum-ink"
                      : item.index < step
                        ? "bg-white/15 text-white"
                        : "bg-white/5 text-slate-400"
                  }`}
                  disabled={outsideMadrid && item.index > 0}
                  onClick={() => setStep(item.index)}
                  type="button"
                >
                  {displayIndex + 1}. {item.label}
                </button>
              ))}
            </div>

          {step === 0 ? (
            <StepServices
              value={form.serviceId}
              outsideMadrid={outsideMadrid}
              onChange={selectService}
              onOutsideMadridChange={setOutsideMadrid}
            />
          ) : null}

          {step === 1 ? (
            <StepFeatures
              form={form}
              rangeLabel={quote.rangeLabel}
              basePrice={quote.basePrice}
              isCustomQuote={quote.isCustomQuote}
              unitPrice={quote.additionalUnitPrice}
              onChange={patchForm}
            />
          ) : null}

          {step === 2 ? (
            <StepRepresentation
              value={form.representation}
              onChange={(representation) => patchForm({ representation })}
            />
          ) : null}

          {step === 3 ? <StepCustomer form={form} onChange={patchForm} /> : null}

          {step === 4 ? (
            <StepDate
              form={form}
              allowedSlots={allowedSlots}
              onChange={patchForm}
            />
          ) : null}

          {step === 5 ? (
            <StepPayment
              form={form}
              additionalCount={additionalCount}
              discountMessage={currentDiscountMessage}
              quote={quote}
              onChange={patchForm}
            />
          ) : null}

          {error ? (
            <p className="mt-5 rounded border border-red-400/50 bg-red-500/10 p-4 text-sm text-red-100">
              {error}
            </p>
          ) : null}

          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <button
              className="rounded border border-datum-line px-5 py-3 text-slate-100 transition hover:border-datum-cyan disabled:opacity-40"
              disabled={step === firstStep}
              onClick={goBack}
              type="button"
            >
              Volver
            </button>
            {step < steps.length - 1 ? (
              <button
                className="rounded bg-datum-cyan px-6 py-3 font-semibold text-datum-ink transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={outsideMadrid}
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
                {isSubmitting ? "Preparando pago..." : "Pagar depósito y reservar"}
              </button>
            )}
          </div>
          </div>

        {currentStep !== "payment" ? (
        <aside className="h-fit rounded-lg border border-datum-line bg-white/8 p-5">
          <p className="text-sm uppercase tracking-[0.2em] text-datum-cyan">
            Resumen
          </p>
          <h2 className="mt-3 text-xl font-semibold text-white">
            {services[form.serviceId].name}
          </h2>
          <dl className="mt-5 space-y-3 text-sm">
            <SummaryLine label={form.serviceId === "facades" ? "Superficie equivalente" : "Superficie"} value={`${form.surface || 0} m²`} />
            <SummaryLine label="Rango" value={quote.rangeLabel || "Pendiente"} />
            <SummaryLine label={isBasic ? "Plantas adicionales" : "Extras de representación"} value={`${additionalCount}`} />
            <SummaryLine label="Base imponible" value={formatCurrency(quote.taxableBase)} />
            <SummaryLine label="IVA 21%" value={formatCurrency(quote.vat)} />
            <SummaryLine label="Total" value={formatCurrency(quote.total)} strong />
            <SummaryLine label="Depósito" value={formatCurrency(quote.deposit)} strong />
            <SummaryLine label="Saldo pendiente" value={formatCurrency(quote.pendingBalance)} />
          </dl>
          <div className="mt-6 rounded border border-datum-line bg-datum-ink/70 p-4 text-sm leading-6 text-slate-300">
            <p>
              Precios válidos para Madrid ciudad. Fuera del municipio de Madrid,
              contacta en info@medicionesdatum.es.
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
        </aside>
        ) : null}
        </section>
      </main>

      {!isBasic ? premiumInfo : null}
      </div>
      {reviews}

      <SiteFooter />
    </div>
  );
}

function StepServices({
  value,
  outsideMadrid,
  onChange,
  onOutsideMadridChange
}: {
  value: ServiceId;
  outsideMadrid: boolean;
  onChange: (serviceId: ServiceId) => void;
  onOutsideMadridChange: (value: boolean) => void;
}) {
  function handleOutsideMadrid(checked: boolean) {
    onOutsideMadridChange(checked);
    if (checked) {
      window.location.href =
        "mailto:info@medicionesdatum.es?subject=Solicitud%20de%20medici%C3%B3n%20fuera%20de%20Madrid%20ciudad";
    }
  }

  return (
    <section>
      <h2 className="text-2xl font-semibold">Elige tu servicio</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {premiumServiceIds.map((id) => [id, services[id]] as const).map(([id, service]) => (
          <button
            className={`rounded-lg border p-5 text-left transition ${
              value === id
                ? "border-datum-cyan bg-datum-cyan/10"
                : "border-datum-line bg-white/5 hover:border-datum-cyan"
            }`}
            key={id}
            onClick={() => onChange(id as ServiceId)}
            type="button"
          >
            <p className="text-lg font-semibold text-white">{service.name}</p>
            <p className="mt-3 min-h-24 text-sm leading-6 text-slate-300">
              {service.description}
            </p>
            <ul className="mt-4 space-y-2 text-sm leading-5 text-slate-300">
              {service.includes.map((item) => (
                <li className="flex gap-2" key={item}>
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-datum-cyan" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-datum-cyan">Entrega {service.delivery}</p>
            <p className="mt-2 font-semibold">Desde {formatCurrency(service.from)}</p>
          </button>
        ))}
      </div>
      <label className="mt-6 flex gap-3 rounded-lg border border-datum-line bg-white/5 p-4 text-sm leading-6 text-slate-200">
        <input
          checked={outsideMadrid}
          className="mt-1 size-4"
          onChange={(event) => handleOutsideMadrid(event.target.checked)}
          type="checkbox"
        />
        <span>
          Si el inmueble a medir está fuera de Madrid ciudad marca aquí.
          Al marcarlo se abrirá un correo para solicitar una propuesta
          personalizada y no podrás continuar con la reserva automática.
        </span>
      </label>
    </section>
  );
}

function StepFeatures({
  form,
  rangeLabel,
  basePrice,
  isCustomQuote,
  unitPrice,
  onChange
}: {
  form: ReservationInput;
  rangeLabel: string;
  basePrice: number;
  isCustomQuote: boolean;
  unitPrice: number;
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  const showRepresentationCounts = form.serviceId !== "point_cloud" && form.serviceId !== "facades";
  const isBasic = form.serviceId === "basic";
  const isFacades = form.serviceId === "facades";
  const showElevationAndSectionCounts = form.serviceId === "plans_2d";

  return (
    <section>
      <h2 className="text-2xl font-semibold">Características</h2>
      <label className="mt-5 block text-sm text-slate-300" htmlFor="surface">
        {isFacades
          ? "Introduce la superficie equivalente de fachada en m²: suma la superficie de cada módulo de fachada distinto (planta baja, primera, segunda…). Las plantas que repiten exactamente el mismo despiece de huecos y elementos que otra ya contada no suman. Si se levantan varias fachadas, suma los módulos distintos de cada una."
          : "Introduce la superficie aproximada en m² del inmueble a medir, teniendo en cuenta todas las plantas a representar."}
      </label>
      <input
        className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3 text-lg"
        id="surface"
        min="1"
        onChange={(event) => onChange({ surface: Number(event.target.value) })}
        type="number"
        value={form.surface || ""}
      />
      {isCustomQuote ? (
        <div className="mt-5 rounded border border-datum-cyan bg-datum-cyan/10 p-5">
          <p className="font-semibold text-white">Presupuesto personalizado</p>
          <p className="mt-2 text-slate-200">
            Para inmuebles superiores a {maxBookableSurfaceLabel(form.serviceId)} m², el presupuesto se realizará de
            forma personalizada. Contáctanos en info@medicionesdatum.es.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Metric label="Rango detectado" value={rangeLabel || "Pendiente"} />
          <Metric label="Precio base" value={formatCurrency(basePrice)} />
        </div>
      )}

      {showRepresentationCounts ? (
        <>
          <p className="mt-6 text-slate-300">
            {isBasic ? (
              <>
                El servicio incluye 1 planta. Cada planta adicional se suma al precio:
              </>
            ) : (
              <>
                El servicio incluye 1 unidad de cada representación indicada.
                Cada unidad adicional se cobra según superficie:
              </>
            )}
            {" "}
            <span className="font-semibold text-white">{formatCurrency(unitPrice)}</span>
            {isBasic ? " + IVA." : "."}
          </p>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <Quantity
              label="Número de plantas a representar"
              min={1}
              value={form.additionalPlans + 1}
              onChange={(value) => onChange({ additionalPlans: Math.max(0, value - 1) })}
            />
            {showElevationAndSectionCounts ? (
              <>
                <Quantity
                  label="Número de secciones a representar"
                  min={1}
                  value={form.additionalSections + 1}
                  onChange={(value) => onChange({ additionalSections: Math.max(0, value - 1) })}
                />
                <Quantity
                  label="Número de fachadas a representar"
                  min={1}
                  value={form.additionalElevations + 1}
                  onChange={(value) => onChange({ additionalElevations: Math.max(0, value - 1) })}
                />
              </>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}

function StepRepresentation({
  value,
  onChange
}: {
  value: RepresentationType;
  onChange: (value: RepresentationType) => void;
}) {
  return (
    <section>
      <h2 className="text-2xl font-semibold">Tipo de representación</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {representations.map((item) => (
          <button
            className={`rounded-lg border p-5 text-left transition ${
              value === item.id
                ? "border-datum-cyan bg-datum-cyan/10"
                : "border-datum-line bg-white/5 hover:border-datum-cyan"
            }`}
            key={item.id}
            onClick={() => onChange(item.id)}
            type="button"
          >
            <p className="text-lg font-semibold text-white">{item.title}</p>
            <p className="mt-3 text-sm leading-6 text-slate-300">{item.body}</p>
            <p className="mt-4 text-sm text-datum-cyan">{item.hint}</p>
          </button>
        ))}
      </div>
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
  onChange
}: {
  form: ReservationInput;
  onChange: (update: Partial<ReservationInput>) => void;
}) {
  return (
    <section>
      <h2 className="text-2xl font-semibold">Datos</h2>

      <div className="mt-5">
        <h3 className="text-lg font-semibold text-white">Datos del inmueble</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Dirección" className="md:col-span-2" value={form.fullAddress} onChange={(fullAddress) => onChange({ fullAddress })} />
          <Field label="Localidad" value={form.street ?? ""} onChange={(street) => onChange({ street })} />
          <Field label="Código postal" value={form.postalCode} onChange={(postalCode) => onChange({ postalCode })} />
          <Field label="Cuántas plantas tiene el inmueble" type="number" value={String(form.propertyFloors)} onChange={(propertyFloors) => onChange({ propertyFloors: Number(propertyFloors) })} />
        </div>
      </div>

      <div className="mt-7">
        <h3 className="text-lg font-semibold text-white">Datos de contacto</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Nombre completo" value={form.customerName} onChange={(customerName) => onChange({ customerName })} />
          <Field label="Número de teléfono" type="tel" value={form.phone} onChange={(phone) => onChange({ phone })} />
          <Field label="Correo electrónico" type="email" value={form.email} onChange={(email) => onChange({ email })} />
          <label className="md:col-span-2">
            <span className="text-sm text-slate-300">Información adicional</span>
            <textarea
              className="focus-ring mt-2 min-h-32 w-full rounded border border-datum-line bg-white px-4 py-3"
              onChange={(event) => onChange({ notes: event.target.value })}
              value={form.notes}
            />
          </label>
        </div>
      </div>

      <div className="mt-7 border-t border-datum-line pt-7">
        <h3 className="text-lg font-semibold text-white">Datos de facturación</h3>
        <p className="mt-2 text-sm text-slate-400">
          Indica los datos fiscales que deben aparecer en la factura.
        </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field
              className="md:col-span-2"
              label="Nombre o razón social"
              value={form.billingName}
              onChange={(billingName) => onChange({ billingName })}
            />
            <Field
              label="NIF, CIF o NIE"
              value={form.billingTaxId}
              onChange={(billingTaxId) => onChange({ billingTaxId })}
            />
            <Field
              label="Código postal fiscal"
              value={form.billingPostalCode}
              onChange={(billingPostalCode) => onChange({ billingPostalCode })}
            />
            <Field
              className="md:col-span-2"
              label="Dirección fiscal"
              value={form.billingAddress}
              onChange={(billingAddress) => onChange({ billingAddress })}
            />
            <Field
              label="Localidad fiscal"
              value={form.billingCity}
              onChange={(billingCity) => onChange({ billingCity })}
            />
          </div>
      </div>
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
          <SummaryLine
            label="Factura"
            value={form.billingName}
          />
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
          Acepto los términos y condiciones, la política de cancelación y la
          política de privacidad. Entiendo que puedo solicitar un cambio de día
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
  className = ""
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  className?: string;
}) {
  return (
    <label className={className}>
      <span className="text-sm text-slate-300">{label}</span>
      <input
        className="focus-ring mt-2 w-full rounded border border-datum-line bg-white px-4 py-3"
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

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-datum-line bg-white/5 p-5">
      <p className="text-sm text-slate-300">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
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
