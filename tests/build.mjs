// Bundles the functions for the local test server.
import { build } from "esbuild";
await build({ entryPoints: ["netlify/functions/lib/handler.mts", "netlify/functions/lib/store.mts", "netlify/functions/lib/rules.mts"], bundle: true, splitting: true, platform: "node", format: "esm", outdir: "tests/.build", outExtension: { ".js": ".mjs" }, packages: "external", logLevel: "error" });
