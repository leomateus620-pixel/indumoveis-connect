import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

const TEXT: Record<string, string> = {
  connected: "Google Agenda conectado. Você já pode fechar esta janela.",
  missing_calendar_scope: "Faltou autorizar o acesso à Agenda. Conecte de novo e marque as caixas de Agenda na tela do Google.",
  access_denied: "A conexão foi cancelada.",
  invalid_state: "O link de conexão expirou. Tente conectar novamente.",
};

export const Route = createFileRoute("/google-calendar/callback")({
  head: () => ({ meta: [{ title: "Google Agenda — Indumóveis Connect" }, { name: "robots", content: "noindex" }] }),
  component: CallbackPage,
});

function CallbackPage() {
  const [result, setResult] = useState<{ status: string; code: string } | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const r = { status: p.get("status") ?? "error", code: p.get("code") ?? "unknown" };
    setResult(r);
    window.history.replaceState(null, "", window.location.pathname);
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage({ type: "google-calendar", ...r }, window.location.origin);
      setTimeout(() => window.close(), 1200);
    }
  }, []);
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-sm text-center" role="status">
        <h1 className="text-lg font-semibold">{result?.status === "ok" ? "Tudo certo" : result ? "Não foi possível conectar" : "Concluindo…"}</h1>
        {result && (
          <p className="mt-2 text-sm text-muted-foreground">
            {TEXT[result.code] ?? (result.status === "ok" ? TEXT.connected : "Tente conectar novamente pela Agenda.")}
          </p>
        )}
        <Link to="/agenda" className="mt-6 inline-block text-sm font-semibold text-primary underline">Ir para a Agenda</Link>
      </div>
    </main>
  );
}
