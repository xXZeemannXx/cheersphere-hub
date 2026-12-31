self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "CheerSphere", body: event.data.text() };
  }

  const title = payload.title || "CheerSphere";
  const targetUrl =
    payload.data && typeof payload.data.url === "string"
      ? payload.data.url
      : typeof payload.url === "string"
      ? payload.url
      : "/";

  const options = {
    body: payload.body || "",
    icon: payload.icon || "/images/cheersphere-logo.png",
    badge: payload.badge || "/images/cheersphere-logo.png",
    tag: payload.tag || undefined,
    renotify: Boolean(payload.renotify),
    data: { url: targetUrl },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification.data && event.notification.data.url) || "/";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin)) {
            if ("navigate" in client) {
              client.navigate(targetUrl).catch(() => {});
            }
            if ("focus" in client) {
              return client.focus();
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
