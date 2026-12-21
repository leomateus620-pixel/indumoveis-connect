import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { command } from "./people";

export const peopleCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => command.parse(input))
  .handler(async ({ data, context }) => {
    const { execute } = await import("./people.server");
    return execute(context.userId, context.supabase, data);
  });
export const deliveryAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error || !data) return false;
    const { deliveryConfigured } = await import("./credential.server");
    return deliveryConfigured();
  });
