import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const scope = z.object({ editionId: z.string().uuid(), signedOnly: z.boolean().default(false) });

/** Pontos e indicadores compactos. Não devolve CNPJ nem lista de empresas. */
export const getOriginOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => scope.parse(d))
  .handler(async ({ data, context }) => {
    const { originOverview } = await import("./exhibitor-origin.server");
    return originOverview(context.supabase, data.editionId, data.signedOnly);
  });

/** Empresas de um município, ou a fila sem origem confirmada quando `ibge` não é informado. */
export const getOriginCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    scope
      .extend({
        ibge: z
          .string()
          .regex(/^\d{7}$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { originCompanies } = await import("./exhibitor-origin.server");
    return originCompanies(context.supabase, data);
  });

/** Rotas rodoviárias estimadas até o acesso do parque, com cache no servidor. */
export const getOriginRoutes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => scope.parse(d))
  .handler(async ({ data, context }) => {
    const { originRoutes } = await import("./exhibitor-origin.server");
    return originRoutes(context.supabase, data.editionId, data.signedOnly);
  });
