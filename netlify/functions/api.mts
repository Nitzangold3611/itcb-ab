import type { Config } from "@netlify/functions";
import handler from "./lib/handler.mts";

export default handler;
export const config: Config = { path: "/api/*", excludedPath: ["/api/login", "/api/apply", "/api/renew-link", "/api/m/login", "/api/m/set", "/api/m/forgot"] };
