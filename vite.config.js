import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";

const packageJson = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const serviceWorkerBuildId = `${packageJson.version}-${Date.now()}`;

function stampServiceWorker() {
  return {
    name: "stamp-service-worker",
    apply: "build",
    closeBundle() {
      const serviceWorkerUrl = new URL("./dist/sw.js", import.meta.url);
      const source = readFileSync(serviceWorkerUrl, "utf8");
      writeFileSync(serviceWorkerUrl, source.replace("__FINANCE_BUILD_ID__", serviceWorkerBuildId));
    }
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorker()],
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  test: {
    environment: "jsdom",
    include: ["src/**/*.ui.test.{js,jsx}"],
    setupFiles: ["./src/testSetup.js"]
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("firebase/firestore")) return "firebase-firestore";
          if (id.includes("firebase/auth")) return "firebase-auth";
          if (id.includes("firebase")) return "firebase-core";
          if (id.includes("lucide-react")) return "icons";
          if (id.includes("react")) return "react";
        }
      }
    }
  }
});

