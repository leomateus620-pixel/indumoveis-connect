// Registro de push no navegador (Firebase Cloud Messaging). A configuração abaixo é pública.
import { initializeApp, getApps } from "firebase/app";
import { deleteToken, getMessaging, getToken, isSupported } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyC_wXhLZzHACaisOzJ3vGeuMv_p2EPmvjg",
  authDomain: "indumoveis-connect.firebaseapp.com",
  projectId: "indumoveis-connect",
  storageBucket: "indumoveis-connect.firebasestorage.app",
  messagingSenderId: "289325540810",
  appId: "1:289325540810:web:99e28025f9d814f193db33",
};
const VAPID_KEY = "BIlaQMqceSTbvJtLzLo4Oiel8ZXM9G4pu9YqVJf-PcvfLICJs1vjdk4ppkxdBUV31uuzcLQLOMAxcwWD1UR1d4c";
const TOKEN_KEY = "indumoveis.push.token";

export type PushState = "enabled" | "available" | "denied" | "unsupported" | "open-in-new-tab" | "ios-install";

export const isIos = () =>
  typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
export const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true);
export const storedToken = () => (typeof localStorage === "undefined" ? null : localStorage.getItem(TOKEN_KEY));

export async function detectPushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (window.top !== window.self) return "open-in-new-tab";
  if (isIos() && !isStandalone()) return "ios-install";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !(await isSupported().catch(() => false))) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted" && storedToken()) return "enabled";
  return "available";
}

function messaging() {
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  return getMessaging(app);
}

/** Chamar somente a partir de um clique. Devolve o token FCM ou o motivo. */
export async function requestPushToken(): Promise<{ token: string } | { state: PushState }> {
  const state = await detectPushState();
  if (state !== "available" && state !== "enabled") return { state };
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return { state: "denied" };
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(messaging(), { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) return { state: "denied" };
  localStorage.setItem(TOKEN_KEY, token);
  return { token };
}

export async function dropPushToken() {
  localStorage.removeItem(TOKEN_KEY);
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
