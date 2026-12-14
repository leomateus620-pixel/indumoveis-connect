import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ActivitySnapshot, NotificationKind } from "./format";

type Lease = { p_id: string; p_lease: string };
// Contratos do serviço adicionados em 0014. O cliente gerado é compartilhado
// com o navegador e não precisa conhecer o token retornado por start_agenda_push.
interface JobRpc {
  prepare_agenda_event: {
    args: { p_event: string; p_claimed_at: string | null; p_profiles: string[] };
    data: number;
  };
  claim_agenda_push_batch: {
    args: { p_reminders: boolean; p_limit: number };
    data: { id: string; lease_id: string }[];
  };
  start_agenda_push: {
    args: Lease;
    data: {
      activity_id: string;
      kind: NotificationKind;
      snapshot: ActivitySnapshot;
      fcm_token: string;
    }[];
  };
  finish_agenda_push: {
    args: Lease & {
      p_status: string;
      p_receipt: string | null;
      p_reason: string | null;
      p_retry_seconds: number;
    };
    data: "accepted" | "retry" | "terminal" | "skipped" | "stale_lease";
  };
  can_receive_activity: { args: { p_profile: string; p_activity: string }; data: boolean };
}
type JobClient = {
  rpc<K extends keyof JobRpc>(
    name: K,
    args: JobRpc[K]["args"],
  ): PromiseLike<{ data: JobRpc[K]["data"]; error: unknown }>;
};

export async function agendaJobRpc<K extends keyof JobRpc>(name: K, args: JobRpc[K]["args"]) {
  const { data, error } = await (supabaseAdmin as unknown as JobClient).rpc(name, args);
  if (error) throw error;
  return data;
}
