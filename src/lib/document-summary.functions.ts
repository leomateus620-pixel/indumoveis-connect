import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const generateDocumentSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ rootId: z.string().uuid(), force: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { readDocumentSummary } = await import("./document-summary.server");
    return readDocumentSummary({
      supabase: context.supabase,
      userId: context.userId,
      rootId: data.rootId,
      force: data.force,
    });
  });
