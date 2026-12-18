import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/features/dashboard/Dashboard";

export const Route = createFileRoute("/_authenticated/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Sistema Indumóveis" },
      {
        name: "description",
        content: "Visão geral da edição: ocupação, contratado, financeiro e agenda.",
      },
      { property: "og:title", content: "Dashboard — Sistema Indumóveis" },
      {
        property: "og:description",
        content: "Visão geral da edição: ocupação, contratado, financeiro e agenda.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    // Pesos leves do título editorial: só esta tela usa.
    links: [
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500&display=swap",
      },
    ],
  }),
  component: Dashboard,
});
