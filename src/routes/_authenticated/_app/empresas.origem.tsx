import { createFileRoute } from "@tanstack/react-router";
import { validateCompanySearch } from "@/lib/company-exhibitors";
import type { OriginSearch } from "@/features/exhibitor-origin/model";

export const Route = createFileRoute("/_authenticated/_app/empresas/origem")({
  validateSearch: (search: Record<string, unknown>): OriginSearch => {
    const m = search["m"];
    const flag = (value: unknown) => (value === true || value === "true" ? true : undefined);
    return {
      ...validateCompanySearch(search),
      m:
        typeof m === "string" && /^\d{7}$/.test(m)
          ? m
          : typeof m === "number"
            ? String(m)
            : undefined,
      fila: flag(search["fila"]),
      assinadas: flag(search["assinadas"]),
    };
  },
  head: () => ({
    meta: [
      { title: "Origem dos expositores — Sistema Indumóveis" },
      {
        name: "description",
        content:
          "Mapa analítico dos municípios de origem dos expositores por edição da Indumóveis.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
});
