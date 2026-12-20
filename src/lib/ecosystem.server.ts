import { supabaseAdmin } from "@/integrations/supabase/client.server";

// The authorization RPC claims a single pending request under a row lock.
// Never accept a caller-supplied address or assign a role during an invitation.
export async function deliverInvitation(ticket: string, id: string, revision: number) {
  let sent = false;
  try {
    const { data } = await supabaseAdmin
      .from("eco_people")
      .select("email")
      .eq("id", id)
      .eq("revision", revision)
      .is("profile_id", null)
      .single();
    if (data?.email) {
      const result = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email);
      sent = !result.error && !!result.data.user;
    }
  } catch {
    // An uncertain provider response must require manual review, never an automatic retry.
    sent = false;
  }
  const { error } = await supabaseAdmin
    .from("eco_invitations")
    .update({ state: sent ? "sent" : "review" })
    .eq("id", ticket)
    .eq("state", "sending")
    .select("id")
    .single();
  if (error) throw new Error("Confira o convite no provedor antes de repetir.");
  if (!sent) throw new Error("Convite em revisão. Confira o contato e o provedor.");
  return ticket;
}
