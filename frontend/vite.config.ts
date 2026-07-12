import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: {
        enabled: true,
      },
      includeAssets: ["favicon.ico", "icon.png"],
      workbox: {
        navigateFallbackDenylist: [/^\/~oauth/],
      },
      manifest: {
        name: "StyleVault – Your Digital Wardrobe",
        short_name: "StyleVault",
        description: "Organize your wardrobe, get AI outfit suggestions, and track your style.",
        theme_color: "#d4748a",
        background_color: "#f7f5f3",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
       icons: [
  {
    src: "/icon.png",
    sizes: "192x192",
    type: "image/png"
  },
  {
    src: "/icon.png",
    sizes: "512x512",
    type: "image/png"
  }
]
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
