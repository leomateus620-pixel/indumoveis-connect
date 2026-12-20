import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const approveInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z
      .object({
        p_person: z.string().uuid(),
        p_edition_id: z.string().uuid(),
        p_revision: z.number().int().positive(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: ticket, error } = await context.supabase.rpc("eco_invitation", {
      ...data,
      p_action: "approve",
    });
    if (error || !ticket) throw new Error("Solicitação indisponível. Revise a ficha.");
    const { deliverInvitation } = await import("./ecosystem.server");
    return deliverInvitation(ticket, data.p_person, data.p_revision);
  });
