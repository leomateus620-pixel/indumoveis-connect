/* Service worker de mensagens (push FCM). Não faz cache do app. */
// O SDK também intercepta notificationclick e pode apenas focalizar uma aba
// com outra rota. Trate a Agenda primeiro, sem recarregar um rascunho aberto.
function agendaTarget(path) {
  const agenda = new URL("/agenda", self.location.origin);
  try {
    const target = new URL(path, self.location.origin);
    const activity = target.searchParams.get("activity");
    if (
      target.origin === agenda.origin &&
      target.pathname === agenda.pathname &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(activity)
    ) {
      agenda.searchParams.set("activity", activity);
    }
  } catch {
    // Uma mensagem incompleta ainda pode levar à Agenda.
  }
  return agenda.href;
}

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  const path = data.path || data.FCM_MSG?.data?.path;
  if (!path) return;
  event.stopImmediatePropagation();
  event.notification.close();
  const url = agendaTarget(path);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const existing = list.find((tab) => tab.url === url && "focus" in tab);
      return existing ? existing.focus() : self.clients.openWindow(url);
    }),
  );
});

importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyC_wXhLZzHACaisOzJ3vGeuMv_p2EPmvjg",
  authDomain: "indumoveis-connect.firebaseapp.com",
  projectId: "indumoveis-connect",
  storageBucket: "indumoveis-connect.firebasestorage.app",
  messagingSenderId: "289325540810",
  appId: "1:289325540810:web:99e28025f9d814f193db33",
});
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // Mensagens com "notification" já são exibidas pelo navegador; aqui só cobrimos data-only.
  if (payload.notification) return;
  const d = payload.data || {};
  return self.registration.showNotification(d.title || "Indumóveis Connect", {
    body: d.body || "",
    icon: "/icon-192.png",
    data: { path: d.path || "/agenda" },
  });
});
