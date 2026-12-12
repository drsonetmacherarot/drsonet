// Standalone Vite config (no Lovable dependency).
// Builds a TanStack Start app with Nitro for Cloudflare Workers by default.
// To deploy somewhere else, set NITRO_PRESET (e.g. "vercel", "netlify", "node-server")
// in the build environment.
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import path from "node:path";

const preset = process.env["NITRO_PRESET"] || "cloudflare-module";

export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
    }),
    ...(command === "build"
      ? [
          nitro({
            preset,
            compatibilityDate: "2026-06-01",
            ...(preset.startsWith("cloudflare")
              ? {
                  cloudflare: {
                    deployConfig: true,
                    nodeCompat: true,
                    wrangler: { name: "drsonet" },
                  },
                }
              : {}),
          }),
        ]
      : []),
    viteReact(),
  ],
  css: { transformer: "lightningcss" },
  resolve: {
    alias: { "@": path.resolve(process.cwd(), "src") },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  server: { host: "::", port: 8080 },
}));
