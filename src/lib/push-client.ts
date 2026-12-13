// Registro de push no navegador (Firebase Cloud Messaging). A configuração abaixo é pública.
import { initializeApp, getApps } from "firebase/app";
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { confirmPushToken, storedToken } from "./notifications/device";
export { confirmPushToken, storedToken };

const firebaseConfig = {
  apiKey: "AIzaSyC_wXhLZzHACaisOzJ3vGeuMv_p2EPmvjg",
  authDomain: "indumoveis-connect.firebaseapp.com",
  projectId: "indumoveis-connect",
  storageBucket: "indumoveis-connect.firebasestorage.app",
  messagingSenderId: "289325540810",
  appId: "1:289325540810:web:99e28025f9d814f193db33",
};
const VAPID_KEY =
  "BIlaQMqceSTbvJtLzLo4Oiel8ZXM9G4pu9YqVJf-PcvfLICJs1vjdk4ppkxdBUV31uuzcLQLOMAxcwWD1UR1d4c";

export type PushState =
  "enabled" | "available" | "denied" | "unsupported" | "open-in-new-tab" | "ios-install";

export const isIos = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

async function capability(): Promise<Exclude<PushState, "enabled">> {
  if (typeof window === "undefined") return "unsupported";
  if (window.top !== window.self) return "open-in-new-tab";
  if (isIos() && !isStandalone()) return "ios-install";
  if (
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !(await isSupported().catch(() => false))
  )
    return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "available";
}

export async function detectPushState(
  active: (token: string) => Promise<boolean>,
): Promise<PushState> {
  const state = await capability();
  const token = storedToken();
  if (
    state === "available" &&
    Notification.permission === "granted" &&
    token &&
    (await active(token))
  )
    return "enabled";
  return state;
}

export function watchAgendaMessages(callback: (id: string, kind: string) => void) {
  return onMessage(messaging(), ({ data }) => {
    const id = data?.activityId;
    if (!id || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return;
    if (document.visibilityState !== "visible") return;
    callback(id, data.kind);
  });
}

function messaging() {
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  return getMessaging(app);
}

/** Chamar somente a partir de um clique. Devolve o token FCM ou o motivo. */
export async function requestPushToken(): Promise<{ token: string } | { state: PushState }> {
  const state = await capability();
  if (state !== "available") return { state };
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return { state: "denied" };
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(messaging(), {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  if (!token) return { state: "denied" };
  return { token };
}

export async function dropPushToken() {
  confirmPushToken(null);
  try {
    await deleteToken(messaging());
  } catch {
    /* sem token local */
  }
}

export function platformLabel() {
  if (isIos()) return isStandalone() ? "ios-pwa" : "ios";
  if (/Android/i.test(navigator.userAgent)) return isStandalone() ? "android-pwa" : "android";
  return "desktop";
}
