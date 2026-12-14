import { createFileRoute } from "@tanstack/react-router";

// One-way copy to the owner's Google Sheet; the script authenticates with SHEET_SYNC_TOKEN.
export const Route = createFileRoute("/api/sheet-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleSheetSync } = await import("@/lib/sheet-sync.server");
        return handleSheetSync(request);
      },
    },
  },
});
