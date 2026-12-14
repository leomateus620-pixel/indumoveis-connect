import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { notificationsApi } from "@/lib/api";
import { storedToken, confirmPushToken } from "@/lib/notifications/device";
import { toast } from "sonner";

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useCallback(async () => {
    const token = storedToken();
    if (token) {
      try {
        // A revogação exige a sessão do dono. Sair nunca transfere avisos.
        await notificationsApi.revokePushDevice(token, AbortSignal.timeout(3000));
        if (storedToken() === token) confirmPushToken(null);
      } catch {
        // Uma falha de rede não pode prender a conta no aparelho.
        if (storedToken() === token) {
          void import("@/lib/push-client")
            .then(({ dropPushToken }) => (storedToken() === token ? dropPushToken() : undefined))
            .catch(() => {});
          toast.warning(
            "Não foi possível confirmar a desativação dos avisos. Confira a permissão de notificações do navegador.",
          );
        }
      }
    }
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    queryClient.setQueryData(["auth", "session"], null);
    navigate({ to: "/auth", replace: true });
  }, [queryClient, navigate]);
}
