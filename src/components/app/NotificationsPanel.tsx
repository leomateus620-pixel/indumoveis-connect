import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  CalendarCheck2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Share,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { notificationsApi, useGoogleCalendarStatus } from "@/lib/api";
import {
  confirmPushToken,
  detectPushState,
  dropPushToken,
  platformLabel,
  requestPushToken,
  storedToken,
  type PushState,
} from "@/lib/push-client";
import {
  disconnectGoogleCalendar,
  startGoogleCalendarConnect,
} from "@/lib/google-calendar.functions";
import { errMsg } from "@/lib/format";

const PUSH_TEXT: Record<PushState, string> = {
  enabled: "Avisos ativados neste aparelho.",
  available:
    "Receba avisos quando for incluído(a), quando uma atividade mudar e até 60 minutos antes do início.",
  denied: "As notificações estão bloqueadas. Libere-as nas configurações do site no navegador.",
  unsupported: "Este navegador não permite notificações.",
  "open-in-new-tab":
    "Abra o sistema em uma aba própria (fora da pré-visualização) para ativar os avisos.",
  "ios-install":
    "Para receber avisos no iPhone, toque em Compartilhar › Adicionar à Tela de Início e abra pelo ícone (iOS 16.4 ou mais recente).",
};

export function PushSection() {
  const [state, setState] = useState<PushState | "error" | null>(null);
  const [busy, setBusy] = useState(false);
  const inspect = useCallback(async () => {
    setState(null);
    try {
      setState(await detectPushState(notificationsApi.isPushActive));
    } catch {
      setState("error");
    }
  }, []);
  useEffect(() => void inspect(), [inspect]);

  const enable = async () => {
    setBusy(true);
    try {
      const r = await requestPushToken();
      if ("token" in r) {
        await notificationsApi.registerPushDevice(r.token, platformLabel());
        confirmPushToken(r.token);
        setState("enabled");
        toast.success("Notificações ativadas neste aparelho.");
      } else setState(r.state);
    } catch {
      toast.error("Não foi possível ativar os avisos neste aparelho. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const t = storedToken();
      if (t) await notificationsApi.revokePushDevice(t);
      await dropPushToken();
      await inspect();
      toast.success("Notificações desativadas neste aparelho.");
    } catch {
      toast.error("Não foi possível desativar os avisos neste aparelho. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="push-title" className="space-y-2 rounded-lg border p-4">
      <h3 id="push-title" className="flex items-center gap-2 text-sm font-semibold">
        <Bell className="size-4 text-primary" aria-hidden /> Avisos neste aparelho
      </h3>
      <p className="text-sm text-muted-foreground" role="status">
        {state === "error"
          ? "Não foi possível confirmar o cadastro deste aparelho."
          : state
            ? PUSH_TEXT[state]
            : "Verificando…"}
      </p>
      {state === "error" && (
        <Button size="sm" variant="outline" onClick={inspect}>
          Tentar novamente
        </Button>
      )}
      {state === "ios-install" && <Share className="size-4 text-muted-foreground" aria-hidden />}
      {state === "available" && (
        <Button size="sm" onClick={enable} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Bell className="size-4" />} Ativar
          notificações
        </Button>
      )}
      {state === "enabled" && (
        <Button size="sm" variant="outline" onClick={disable} disabled={busy}>
          <BellOff className="size-4" /> Desativar neste aparelho
        </Button>
      )}
    </section>
  );
}

const ERROR_TEXT: Record<string, string> = {
  missing_calendar_scope: "Marque as caixas de acesso à Agenda na tela do Google e tente de novo.",
  access_denied: "A conexão foi cancelada no Google.",
  calendar_setup_failed: "Não foi possível preparar a agenda no Google. Tente novamente.",
  reconnect_required: "O Google pediu uma nova autorização.",
};

export function GoogleCalendarSection() {
  const qc = useQueryClient();
  const status = useGoogleCalendarStatus();
  const start = useServerFn(startGoogleCalendarConnect);
  const disconnect = useServerFn(disconnectGoogleCalendar);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "google-calendar") return;
      void qc.invalidateQueries({ queryKey: ["db", "google-calendar-status"] });
      if (e.data.status === "ok") toast.success("Google Agenda conectado.");
      else toast.error(ERROR_TEXT[e.data.code] ?? "Não foi possível conectar o Google Agenda.");
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [qc]);

  const connect = async () => {
    const popup = window.open("about:blank", "google-calendar-oauth", "width=520,height=700");
    setBusy(true);
    try {
      const { url } = await start();
      if (popup) popup.location.href = url;
      else window.location.assign(url);
      void qc.invalidateQueries({ queryKey: ["db", "google-calendar-status"] });
    } catch (e) {
      popup?.close();
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const doDisconnect = async () => {
    setBusy(true);
    try {
      await disconnect();
      await qc.invalidateQueries({ queryKey: ["db", "google-calendar-status"] });
      toast.success("Google Agenda desconectado. Os eventos já criados continuam na sua agenda.");
    } catch (e) {
      toast.error("Não foi possível desconectar: " + errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const s = status.data;
  const st: string | undefined = s?.status;
  const connected = st === "connected" || st === "synchronizing";
  return (
    <section aria-labelledby="gcal-title" className="space-y-2 rounded-lg border p-4">
      <h3 id="gcal-title" className="flex items-center gap-2 text-sm font-semibold">
        <CalendarCheck2 className="size-4 text-primary" aria-hidden /> Google Agenda
      </h3>
      <p className="text-sm text-muted-foreground" role="status">
        {status.isLoading
          ? "Verificando…"
          : status.isError
            ? "Não foi possível ler o estado da conexão."
            : st === "synchronizing"
              ? `Sincronizando (${s.backfill_done} de ${s.backfill_total})…`
              : st === "connected"
                ? `Conectado como ${s.google_email ?? "sua conta Google"}. Suas atividades aparecem na agenda “INDUMÓVEIS — Agenda”.`
                : st === "reconnect_required"
                  ? "O Google pediu uma nova autorização. Reconecte para continuar sincronizando."
                  : st === "error"
                    ? (ERROR_TEXT[s.error_code] ?? "A conexão falhou. Tente novamente.")
                    : st === "preparing_calendar"
                      ? "Preparando sua agenda no Google…"
                      : "Copie automaticamente para a sua conta Google as atividades em que você participa ou que criou."}
      </p>
      <div className="flex flex-wrap gap-2">
        {status.isError && (
          <Button size="sm" variant="outline" onClick={() => void status.refetch()}>
            Tentar novamente
          </Button>
        )}
        {!status.isLoading && !status.isError && !connected && (
          <Button size="sm" onClick={connect} disabled={busy}>
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : st === "reconnect_required" || st === "error" ? (
              <RefreshCw className="size-4" />
            ) : (
              <CalendarCheck2 className="size-4" />
            )}
            {st === "reconnect_required" || st === "error"
              ? "Reconectar"
              : "Conectar Google Agenda"}
          </Button>
        )}
        {connected && (
          <Button size="sm" variant="outline" asChild>
            <a href="https://calendar.google.com/calendar/r" target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" /> Abrir Google Agenda
            </a>
          </Button>
        )}
        {s && st !== "waiting_authorization" && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="ghost" disabled={busy}>
                Desconectar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Desconectar o Google Agenda?</AlertDialogTitle>
                <AlertDialogDescription>
                  O acesso será revogado e novas mudanças deixam de ser copiadas. Os eventos já
                  criados permanecem na sua agenda do Google.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={doDisconnect}>Desconectar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </section>
  );
}

export function NotificationsDialog({ trigger }: { trigger: React.ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Notificações da Agenda</DialogTitle>
          <DialogDescription>Escolha como quer acompanhar suas atividades.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <PushSection />
          <GoogleCalendarSection />
        </div>
      </DialogContent>
    </Dialog>
  );
}
