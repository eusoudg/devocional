const CACHE = "devocional-v5";
const STATE = "devocional-state";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];
const MSGS = [
  "Que tal um tempo com Deus hoje?",
  "Seu devocional de hoje está esperando por você.",
  "Reserve alguns minutos para ler e orar.",
  "Um momento de paz com Deus faz bem ao dia."
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== STATE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro (pega atualizações do app), cache como reserva offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match("./index.html")))
  );
});

/* ===== Lembrete diário ===== */
function p2(n) { return (n < 10 ? "0" : "") + n; }
function dkLocal(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }

async function readJSON(name) {
  try {
    const c = await caches.open(STATE);
    const r = await c.match(name);
    return r ? await r.json() : null;
  } catch (e) { return null; }
}

async function maybeNotify() {
  const st = await readJSON("state.json");
  if (!st || !st.enabled) return "off";
  const now = new Date(), today = dkLocal(now), h = now.getHours();
  if (Array.isArray(st.days) && st.days.indexOf(today) >= 0) return "done";
  if (h < (st.hour || 0) || h >= (st.until || 22)) return "outside";
  const sent = await readJSON("notified.json");
  if (sent && sent.day === today) return "already";
  await self.registration.showNotification("Hora do devocional", {
    body: MSGS[Math.floor(Math.random() * MSGS.length)],
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: "devocional-diario",
    data: { url: "./index.html" }
  });
  try {
    const c = await caches.open(STATE);
    await c.put("notified.json", new Response(JSON.stringify({ day: today }), { headers: { "Content-Type": "application/json" } }));
  } catch (e) {}
  return "sent";
}

self.addEventListener("periodicsync", (e) => {
  if (e.tag === "lembrete-devocional") e.waitUntil(maybeNotify());
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "check-reminder") {
    e.waitUntil(maybeNotify().then((r) => { if (e.source) e.source.postMessage({ type: "reminder-result", result: r }); }));
  }
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./index.html";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ("focus" in c) return c.focus(); }
      return self.clients.openWindow(url);
    })
  );
});
