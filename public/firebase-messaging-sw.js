/* Service worker de mensagens (push FCM). Não faz cache do app. */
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
  self.registration.showNotification(d.title || "Indumóveis Connect", {
    body: d.body || "",
    icon: "/icon-192.png",
    data: { path: d.path || "/agenda" },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const fcm = data.FCM_MSG || {};
  const path = data.path || (fcm.data && fcm.data.path) || "/agenda";
  const url = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.location.origin) && "focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
