"use client";

import { useEffect, useState } from "react";

type State = "checking" | "unsupported" | "needs-install" | "old-ios" | "denied" | "off" | "on";

function toKey(base64: string) {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** ¿Se abrió desde el icono de la pantalla de inicio (y no desde Safari)? */
function isStandalone() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

/** Activa, prueba y desactiva los avisos de las visitas en este dispositivo. */
export default function PushAvisos() {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function check() {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // En el iPhone los avisos solo funcionan con la agenda añadida a la pantalla de inicio (iOS 16.4 o superior).
        if (!cancelled) setState(isIos() ? (isStandalone() ? "old-ios" : "needs-install") : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/admin/" });
        const subscription = await registration.pushManager.getSubscription();
        if (!cancelled) setState(subscription && Notification.permission === "granted" ? "on" : "off");
      } catch {
        if (!cancelled) setState("unsupported");
      }
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  async function activate() {
    setBusy(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const keyResponse = await fetch("/api/admin/push", { cache: "no-store" });
      const keyPayload = await keyResponse.json().catch(() => ({}));
      if (!keyResponse.ok) throw new Error(keyPayload.error ?? "No se pudo preparar los avisos.");

      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/admin/" });
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toKey(keyPayload.publicKey)
        }));

      const saved = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      const savedPayload = await saved.json().catch(() => ({}));
      if (!saved.ok) throw new Error(savedPayload.error ?? "No se pudo activar los avisos.");
      setState("on");
      setMessage("Avisos activados en este dispositivo.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo activar los avisos.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/admin/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/admin/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        await subscription.unsubscribe();
      }
      setState("off");
      setMessage("Avisos desactivados en este dispositivo.");
    } catch {
      setMessage("No se pudo desactivar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/push?test=1", { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      setMessage(response.ok ? "Aviso de prueba enviado: debería llegarte en unos segundos." : (payload.error ?? "No se pudo enviar la prueba."));
    } catch {
      setMessage("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking") return null;

  const button = "rounded border border-datum-line px-3 py-1.5 text-xs font-semibold text-white hover:border-datum-cyan disabled:opacity-50";

  return (
    <section className="rounded border border-datum-line bg-[#091827] p-4 text-sm" aria-label="Avisos en el móvil">
      <p className="font-semibold text-white">Avisos en el móvil</p>

      {state === "on" ? (
        <>
          <p className="mt-1 text-slate-300">Activados en este dispositivo: te avisaré un día antes y una hora antes de las visitas de la agenda, tuyas y del resto del equipo.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={button} disabled={busy} onClick={() => void sendTest()} type="button">Enviar aviso de prueba</button>
            <button className="px-2 py-1.5 text-xs text-slate-400 hover:text-white disabled:opacity-50" disabled={busy} onClick={() => void deactivate()} type="button">Desactivar</button>
          </div>
        </>
      ) : null}

      {state === "off" ? (
        <>
          <p className="mt-1 text-slate-300">Recibe un aviso en este dispositivo un día antes y una hora antes de las visitas de la agenda, tuyas y del resto del equipo.</p>
          <button className="mt-3 rounded bg-datum-cyan px-4 py-2 text-xs font-semibold text-datum-ink disabled:opacity-60" disabled={busy} onClick={() => void activate()} type="button">
            {busy ? "Activando…" : "Activar avisos en este dispositivo"}
          </button>
        </>
      ) : null}

      {state === "denied" ? (
        <p className="mt-1 text-amber-200">Las notificaciones están bloqueadas para esta página. Actívalas en los ajustes del navegador o del móvil y vuelve a cargar.</p>
      ) : null}

      {state === "needs-install" ? (
        <div className="mt-1 text-slate-300">
          <p>En el iPhone los avisos solo funcionan si la agenda está en la pantalla de inicio, como una app. Se hace una sola vez:</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Abre esta página con <strong className="text-white">Safari</strong> (no desde WhatsApp ni desde otra app).</li>
            <li>Pulsa el botón <strong className="text-white">Compartir</strong> (el cuadrado con una flecha hacia arriba, abajo en el centro).</li>
            <li>Baja y elige <strong className="text-white">«Añadir a pantalla de inicio»</strong> y pulsa «Añadir».</li>
            <li>Cierra Safari y abre <strong className="text-white">Agenda</strong> desde el icono nuevo de tu pantalla de inicio.</li>
            <li>Inicia sesión otra vez (la app guarda su propia sesión) y, desde el menú de arriba, entra en <strong className="text-white">Agenda</strong>.</li>
            <li>Pulsa <strong className="text-white">«Activar avisos en este dispositivo»</strong>, acepta el permiso y pulsa «Enviar aviso de prueba».</li>
          </ol>
          <p className="mt-2 text-xs text-slate-400">Necesita iOS 16.4 o superior. Si tienes un modo Concentración o No molestar activado, el aviso llegará sin sonar.</p>
        </div>
      ) : null}

      {state === "old-ios" ? (
        <p className="mt-1 text-amber-200">Tu iPhone no admite avisos en esta versión. Hace falta iOS 16.4 o superior: actualiza en Ajustes, General, Actualización de software.</p>
      ) : null}

      {state === "unsupported" ? <p className="mt-1 text-slate-400">Este navegador no admite avisos. Prueba con Chrome en el móvil.</p> : null}

      {message ? <p className="mt-2 text-xs text-slate-300" role="status">{message}</p> : null}
    </section>
  );
}
