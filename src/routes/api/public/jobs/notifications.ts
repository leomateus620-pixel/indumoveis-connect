import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Executado a cada minuto pelo agendamento gerenciado: avisos push, lembretes de 1h e sincronização Google.
export const Route = createFileRoute("/api/public/jobs/notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { processNotificationEvents, processReminders } =
          await import("@/lib/notifications/process.server");
        const { runGoogleSyncWorker } = await import("@/lib/google-calendar/google.server");
        const out: Record<string, unknown> = {};
        for (const [name, fn] of [
          ["push", processNotificationEvents],
          ["reminders", processReminders],
          ["google", runGoogleSyncWorker],
        ] as const) {
          try {
            out[name] = await fn();
          } catch {
            console.error(`[jobs] ${name} falhou`);
            out[name] = { error: true };
          }
        }
        return Response.json(out);
      },
    },
  },
});
