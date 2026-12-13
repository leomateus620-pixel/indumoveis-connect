import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationsApi, qk } from "@/lib/api";
import { onDeviceChange, storedToken } from "@/lib/notifications/device";

const text = new Map([
  ["added", "Você foi incluído em uma atividade."],
  ["changed", "Uma atividade da sua agenda mudou."],
  ["cancelled", "Uma atividade foi cancelada."],
  ["deleted", "Uma atividade foi excluída."],
  ["reminder", "Uma atividade começa em breve."],
]);

// Com uma aba visível o Firebase entrega a mensagem ao cliente, sem a
// notificação do sistema. O detalhe sempre passa pela leitura da Agenda.
export function useAgendaPush(userId: string) {
  const navigate = useNavigate();
  const query = useQueryClient();
  useEffect(() => {
    let version = 0;
    let unsubscribe: (() => void) | undefined;
    const notices = new Set<string | number>();
    const stop = () => {
      version++;
      unsubscribe?.();
      unsubscribe = undefined;
      notices.forEach((id) => toast.dismiss(id));
      notices.clear();
    };
    const sync = async () => {
      stop();
      const current = version;
      const token = storedToken();
      if (!token) return;
      const valid = () => current === version && storedToken() === token;
      try {
        const { detectPushState, watchAgendaMessages } = await import("@/lib/push-client");
        if (
          !valid() ||
          (await detectPushState(notificationsApi.isPushActive)) !== "enabled" ||
          !valid()
        )
          return;
        unsubscribe = watchAgendaMessages(async (id, kind) => {
          const message = text.get(kind);
          if (!message || !valid()) return;
          const active = await notificationsApi.isPushActive(token).catch(() => false);
          if (!active || !valid()) return;
          void query.invalidateQueries({ queryKey: qk.list("activities") });
          const notice = toast(message, {
            duration: 10000,
            onDismiss: (item) => notices.delete(item.id),
            onAutoClose: (item) => notices.delete(item.id),
            action:
              kind === "deleted"
                ? undefined
                : {
                    label: "Abrir atividade",
                    onClick: () => {
                      notices.delete(notice);
                      if (valid()) void navigate({ to: "/agenda", search: { activity: id } });
                    },
                  },
          });
          notices.add(notice);
        });
      } catch {
        // A Agenda permanece acessível. O painel permite conferir e tentar novamente.
      }
    };
    void sync();
    const disconnect = onDeviceChange(sync);
    return () => {
      disconnect();
      stop();
    };
  }, [userId, navigate, query]);
}
