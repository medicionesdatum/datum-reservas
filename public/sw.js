/* Avisos de la agenda de visitas. Solo se registra desde /admin/ (alcance /admin/): la web pública no lo usa. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "DATUM", {
      body: data.body || "",
      icon: "/assets/agenda-192.png",
      badge: "/assets/agenda-192.png",
      data: { url: data.url || "/admin/agenda" }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/admin/agenda", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.startsWith(self.location.origin + "/admin"));
      if (open) return open.focus().then(() => ("navigate" in open ? open.navigate(target) : undefined));
      return self.clients.openWindow(target);
    })
  );
});
