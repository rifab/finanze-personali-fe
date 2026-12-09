import { defineConfig, mergeConfig } from "vite";
import { fileURLToPath } from "node:url";
import baseConfig from "./vite.config.js";

const mock = (name) => fileURLToPath(new URL(`./e2e/mocks/${name}`, import.meta.url));

export default mergeConfig(baseConfig, defineConfig({
  resolve: {
    alias: [
      { find: /^(\.\.\/|\.\/)auth\.js$/, replacement: mock("auth.js") },
      { find: /^(\.\.\/|\.\/)firebase\.js$/, replacement: mock("firebase.js") },
      { find: /^(\.\.\/|\.\/)repository\.js$/, replacement: mock("repository.js") }
    ]
  },
  server: { host: "127.0.0.1" }
}));
