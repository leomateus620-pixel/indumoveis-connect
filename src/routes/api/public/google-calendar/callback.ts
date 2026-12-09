import { createFileRoute } from "@tanstack/react-router";

// Retorno do OAuth do Google. A autenticação é o state de uso único (hash guardado no banco).
export const Route = createFileRoute("/api/public/google-calendar/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleCallback, siteUrl } = await import("@/lib/google-calendar/google.server");
        const params = new URL(request.url).searchParams;
        let result: { status: string; code: string };
        try {
          result = await handleCallback(params);
        } catch (e) {
          console.error("[google] callback", String(e));
          result = { status: "error", code: "server_error" };
        }
        let base: string;
        try {
          base = siteUrl();
        } catch {
          base = new URL(request.url).origin;
        }
        const to = `${base}/google-calendar/callback?status=${result.status}&code=${encodeURIComponent(result.code)}`;
        return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
      },
    },
  },
});
