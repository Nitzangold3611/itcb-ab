import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import { get, put, putNew, list, type User, type Vol, type MAuth } from "./store.mts";

const HOURS = 12;
export const COOKIE = "itcb_ab";

export const hashPw = (pw: string, salt = randomBytes(16).toString("hex")) => ({ salt, hash: scryptSync(pw, salt, 64).toString("hex") });
export const checkPw = (pw: string, u: Pick<User, "salt" | "hash">) => timingSafeEqual(scryptSync(pw, u.salt, 64), Buffer.from(u.hash, "hex"));
// No look-alike characters, because people type these by hand.
export const tempPw = () => { const A = "abcdefghjkmnpqrstuvwxyz23456789"; return Array.from(randomBytes(12), (b) => A[b % A.length]).join("").replace(/(.{4})(?=.)/g, "$1-"); };
// Text copied from Hebrew messages often carries hidden direction marks and spaces.
export const cleanPw = (s: unknown) => (typeof s === "string" ? s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").trim().slice(0, 200) : "");
export const cleanEmail = (s: unknown) => (typeof s === "string" ? s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").trim().toLowerCase().slice(0, 120) : "");

/** Signing key: created once at random and kept with the users, so there is no extra setting to manage. */
export async function sessionKey() {
  let k = await get<{ k: string }>("config/session");
  if (!k) { await putNew("config/session", { k: randomBytes(48).toString("hex") }); k = await get<{ k: string }>("config/session"); }
  return k!.k;
}
const mac = (k: string, p: string) => createHmac("sha256", k).update(p).digest();

export async function sessionCookie(u: User, secure: boolean) {
  const p = Buffer.from(JSON.stringify({ u: u.email, v: u.v, e: Date.now() + HOURS * 36e5 })).toString("base64url");
  return `${COOKIE}=${p}.${mac(await sessionKey(), p).toString("base64url")}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${HOURS * 3600}${secure ? "; Secure" : ""}`;
}
export const clearCookie = `${COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`;

export async function whoIs(req: Request): Promise<User | null> {
  const raw = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
  const [p, sig] = (raw || "").split(".");
  if (!p || !sig) return null;
  const want = mac(await sessionKey(), p), got = Buffer.from(sig, "base64url");
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(p, "base64url").toString());
    if (d.e <= Date.now()) return null;
    const u = await get<User>("user/" + d.u);
    return u && u.v === d.v ? u : null; // a password change or reset raises v and ends old sessions
  } catch { return null; }
}

// ---- members: a separate cookie, so a member session can never pass for a manager's
const MCOOKIE = "itcb_ab_m";
export async function memberCookie(id: string, v: number, secure: boolean) {
  const p = Buffer.from(JSON.stringify({ m: id, v, e: Date.now() + HOURS * 36e5 })).toString("base64url");
  return `${MCOOKIE}=${p}.${mac(await sessionKey(), "m:" + p).toString("base64url")}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${HOURS * 3600}${secure ? "; Secure" : ""}`;
}
export const clearMember = `${MCOOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`;
export async function whoMember(req: Request): Promise<Vol | null> {
  const raw = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(MCOOKIE + "="))?.slice(MCOOKIE.length + 1);
  const [p, sig] = (raw || "").split(".");
  if (!p || !sig) return null;
  const want = mac(await sessionKey(), "m:" + p), got = Buffer.from(sig, "base64url");
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(p, "base64url").toString());
    if (d.e <= Date.now() || !/^[\w-]{36}$/.test(d.m)) return null;
    const a = await get<MAuth>("mauth/" + d.m), v = await get<Vol>("vol/" + d.m);
    return a && v && a.v === d.v && a.v > 0 && !v.inactive ? v : null; // a new password ends old sessions; a member marked not active is signed out
  } catch { return null; }
}
/** One-time link to choose a password: it stops working once a password is chosen with it. */
export const setToken = async (id: string, v: number) => createHmac("sha256", await sessionKey()).update(`setpw:${id}:${v}`).digest("base64url").slice(0, 32);

const fp = (pw: string) => createHmac("sha256", "admin-reset").update(pw).digest("hex");
/**
 * Password recovery for the main admin, without email: put a NEW value in ADMIN_PASSWORD and deploy.
 * Signing in with ADMIN_EMAIL and that value works once, then a new password must be chosen.
 * Each value works only once, so a value left in Netlify is never a back door.
 */
let primed = false;
/** Notes the value now in ADMIN_PASSWORD as already used, the first time this version runs, before anyone can sign in with it. */
export async function primeReset() {
  if (primed) return; primed = true;
  const env = cleanPw(Netlify.env.get("ADMIN_PASSWORD"));
  if (env.length >= 10 && !(await get("config/reset"))) await put("config/reset", { fp: [fp(env)] });
}
export async function envReset(email: string, pw: string): Promise<User | null> {
  const want = cleanEmail(Netlify.env.get("ADMIN_EMAIL")), env = cleanPw(Netlify.env.get("ADMIN_PASSWORD"));
  if (!want || env.length < 10) return null;
  const used = await get<{ fp: string[] }>("config/reset");
  if (!used) { await put("config/reset", { fp: [fp(env)] }); return null; } // first look: the value already there was the first password, not a recovery
  if (used.fp.includes(fp(env)) || email !== want || pw.length !== env.length || !timingSafeEqual(Buffer.from(pw), Buffer.from(env))) return null;
  await put("config/reset", { fp: [...used.fp, fp(env)].slice(-20) });
  const old = await get<User>("user/" + want);
  const u: User = { email: want, name: old?.name || Netlify.env.get("ADMIN_NAME") || "מנהל", role: "admin", ...hashPw(env), v: (old?.v ?? 0) + 1, mustChange: true, created: old?.created ?? Date.now() };
  await put("user/" + want, u); return u;
}

/** First run: creates the first admin from ADMIN_EMAIL + ADMIN_PASSWORD. Ignored once any user exists. */
export async function ensureAdmin(): Promise<boolean> {
  if ((await list<User>("user/")).length) return true;
  const email = cleanEmail(Netlify.env.get("ADMIN_EMAIL")), pw = cleanPw(Netlify.env.get("ADMIN_PASSWORD"));
  if (!email || pw.length < 10) return false;
  await put("config/reset", { fp: [fp(pw)] });
  await putNew("user/" + email, { email, name: Netlify.env.get("ADMIN_NAME") || "מנהל", role: "admin", ...hashPw(pw), v: 1, mustChange: true, created: Date.now() } satisfies User);
  return true;
}

// ---- slow down password guessing: 6 misses per address + email lock that pair for 15 minutes
const WINDOW = 15 * 6e4, MAX = 6;
const lk = (ip: string, email: string) => "login/" + createHmac("sha256", "login").update(ip + "|" + email).digest("hex").slice(0, 32);
export async function isLocked(ip: string, email: string) { const r = await get<{ n: number; t: number }>(lk(ip, email)); return !!r && r.n >= MAX && Date.now() - r.t < WINDOW; }
export async function miss(ip: string, email: string) { const r = await get<{ n: number; t: number }>(lk(ip, email)); await put(lk(ip, email), { n: r && Date.now() - r.t < WINDOW ? r.n + 1 : 1, t: Date.now() }); }
export const forgive = (ip: string, email: string) => put(lk(ip, email), { n: 0, t: 0 });
