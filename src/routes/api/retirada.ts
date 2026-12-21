import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/retirada")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { collect } = await import("@/lib/people.server");
        return collect(request);
      },
    },
  },
});
