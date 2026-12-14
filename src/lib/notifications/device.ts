// Apenas o token já registrado pelo servidor. O vínculo com o perfil é confirmado
// via RLS, inclusive em aparelhos compartilhados e em registros anteriores.
const TOKEN_KEY = "indumoveis.push.token";
const CHANGED = "indumoveis:push-registration";

export function storedToken() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function confirmPushToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event(CHANGED));
}

export function onDeviceChange(callback: () => void) {
  const changed = (e: StorageEvent) => {
    if (e.key === TOKEN_KEY || e.key === null) callback();
  };
  window.addEventListener("storage", changed);
  window.addEventListener(CHANGED, callback);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(CHANGED, callback);
  };
}
