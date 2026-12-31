// The endpoints that strangers can write to, with a request limit per visitor.
import type { Config } from "@netlify/functions";
import handler from "./lib/handler.mts";

export default handler;
export const config: Config = {
  path: ["/api/login", "/api/apply", "/api/renew-link", "/api/m/login", "/api/m/set", "/api/m/forgot"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 15 },
};
