import type { Context } from "@netlify/functions";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { useContext, get, put, putNew, del, list, putBytes, getBytes, type App, type AppStatus, type Vol, type User, type FileRef, type Review, type Ev, type EventType, type Doc } from "./store.mts";
import { hashPw, checkPw, tempPw, cleanPw, cleanEmail, sessionCookie, clearCookie, whoIs, ensureAdmin, isLocked, miss, forgive, envReset, primeReset, sessionKey } from "./auth.mts";
import { config, saveConfig, appFields, readFile, MANIFEST, NO_ISTQB, EMAIL, today, isDate, plusYear, heDate } from "./rules.mts";
import { appPage, appBody, mailWrap, E, KIND, ST, REC, tally } from "./render.mts";
import { send, mailReady } from "./mail.mts";
import { zip } from "./zip.mts";

const json = (d: unknown, status = 200, h: Record<string, string> = {}) => Response.json(d, { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff", ...h } });
const err = (error: string, status = 400) => json({ error }, status);
const userOut = (u: User) => ({ email: u.email, name: u.name, mustChange: u.mustChange, lastLogin: u.lastLogin ?? null });
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const OPEN: AppStatus[] = ["new", "review", "missing"];

// ---- personal renewal link: the volunteer's id, signed
const sign = async (id: string) => createHmac("sha256", await sessionKey()).update("renew:" + id).digest("base64url").slice(0, 32);
const renewLink = async (origin: string, v: Vol) => `${origin}/?r=${v.id}.${await sign(v.id)}`;
async function byLink(r: unknown): Promise<Vol | null> {
  const [id, sig] = String(r ?? "").split(".");
  if (!id || !sig || !/^[\w-]{36}$/.test(id)) return null;
  const want = Buffer.from(await sign(id)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? get<Vol>("vol/" + id) : null;
}

async function quota(ip: string): Promise<boolean> { // a visitor can send 5 requests a day
  const k = "quota/" + createHmac("sha256", "quota").update(ip).digest("hex").slice(0, 32), d = today(), r = await get<{ d: string; n: number }>(k), n = r?.d === d ? r.n : 0;
  if (n >= 5) return false;
  await put(k, { d, n: n + 1 }); return true;
}
async function saveFile(f: { name: string; type: string; bytes: Uint8Array }, label: string): Promise<FileRef> {
  const id = randomUUID(); await putBytes("file/" + id, f.bytes);
  return { id, name: f.name, type: f.type, size: f.bytes.length, label };
}
const ev = (type: EventType, title: string, who: string, d = today(), extra: Partial<Ev> = {}): Ev => ({ id: randomUUID(), d, type, title, who, at: Date.now(), ...extra });
async function filesOf(refs: FileRef[]) {
  const out: { name: string; bytes: Uint8Array }[] = [];
  for (const x of refs) { const bytes = x.url ? null : await getBytes("file/" + x.id); if (bytes) out.push({ name: x.name, bytes }); }
  return out;
}
const logoUrl = (origin: string) => origin + "/assets/itcb-logo.png";

/** Approval: a first request opens a card, a renewal extends the existing one by a year. */
async function approve(a: App, who: string, eb: string[] = []): Promise<Vol> {
  const f = a.f, now = today();
  let v = a.volId ? await get<Vol>("vol/" + a.volId) : null;
  v ??= (await list<Vol>("vol/")).find((x) => x.email === f.email) ?? null;
  const docs: Doc[] = a.files.map((x) => ({ ...x, cat: x.label, note: "צורף לטופס", t: Date.now(), who: `${f.first} ${f.last}` }));
  if (!v) {
    const since = a.kind === "new" ? now : `${f.joinYear}-01-01`;
    v = { id: randomUUID(), first: f.first, last: f.last, email: f.email, phone: f.phone, work: f.work, role: f.role, since, until: plusYear(now), inactive: false, hours: f.hours, recommender: f.recommender, wantItcb: [], wantIstqb: [], cert: "", manifest: [], notes: "", events: [], docs: [], created: Date.now() };
    const t = tally(a.review, eb), vote = t.yes + t.no ? ` הצבעת ה-EB: ${t.yes} אישרו, ${t.no} לא אישרו.` : "";
    if (a.kind === "new") v.events.push(ev("joined", "הצטרף/ה ל-AB", who, now, { note: `הבקשה אושרה.${vote} החברות בתוקף עד ${heDate(v.until)}` }));
    else v.events.push(ev("joined", "חבר/ה ב-AB משנת " + f.joinYear, who, since, { note: "לפי שנת ההצטרפות שבטופס. אפשר לעדכן את התאריך המדויק בכרטיס" }), ev("renewed", "חידוש חברות", who, now, { note: "בתוקף עד " + heDate(v.until) }));
  } else {
    v.until = plusYear(v.until > now ? v.until : now); v.inactive = false;
    Object.assign(v, { first: f.first, last: f.last, email: f.email, phone: f.phone, work: f.work, role: f.role });
    v.events.push(ev("renewed", "חידוש חברות", who, now, { note: "בתוקף עד " + heDate(v.until) }));
  }
  v.events.push(ev("applied", `הוגש טופס (${KIND[a.kind]})`, `${f.first} ${f.last}`, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(a.created)));
  v.wantItcb = [...f.wantItcb, ...(f.wantItcbOther ? [f.wantItcbOther] : [])];
  if (a.kind === "new") { v.wantIstqb = [...f.wantIstqb, ...(f.wantIstqbOther ? [f.wantIstqbOther] : [])]; v.hours = f.hours; v.recommender = f.recommender; v.cert = f.cert === "yes" ? f.certWhich : "אין"; v.manifest = [f.m1, f.m2, f.m3, f.m4, f.m5]; }
  for (const d of docs) if (!v.docs.some((x) => x.id === d.id)) { v.docs.push(d); v.events.push(ev("doc", "מסמך נוסף: " + d.name, d.who)); }
  await put("vol/" + v.id, v); a.volId = v.id; return v;
}

const DECISION: Partial<Record<AppStatus, (a: App, note: string) => [string, string]>> = {
  approved: (a, n) => [a.kind === "new" ? "מועמדותך ל-AB של ITCB אושרה" : "חידוש החברות שלך ב-AB אושר", `<p>שלום ${E(a.f.first)},</p><p>${a.kind === "new" ? "שמחים לבשר שמועמדותך לקבוצת ה-AB (Advisory Board) של ITCB אושרה. ברוכים הבאים!" : "חידוש החברות שלך בקבוצת ה-AB של ITCB אושר. תודה על המשך הפעילות!"}</p>${n ? `<div class="n">${E(n)}</div>` : ""}`],
  rejected: (a, n) => ["עדכון לגבי פנייתך ל-AB של ITCB", `<p>שלום ${E(a.f.first)},</p><p>תודה על פנייתך לקבוצת ה-AB של ITCB. לצערנו לא נוכל לאשר את הבקשה בשלב זה.</p>${n ? `<div class="n">${E(n)}</div>` : ""}`],
  missing: (a, n) => ["חסרים פרטים בטופס המועמדות ל-AB של ITCB", `<p>שלום ${E(a.f.first)},</p><p>כדי להמשיך לטפל בבקשה שלך חסרים לנו כמה פרטים. אפשר להשיב למייל הזה.</p>${n ? `<div class="n">${E(n)}</div>` : ""}`],
};

export default async function handler(req: Request, context: Context): Promise<Response> {
  try { useContext(context.deploy?.context); return await route(req, context); }
  catch (e) { console.error(e); return err("משהו השתבש. אפשר לנסות שוב בעוד רגע", 500); }
}

async function route(req: Request, context: Context): Promise<Response> {
  await primeReset();
  const url = new URL(req.url), m = req.method;
  const p = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const is = (method: string, ...path: string[]) => m === method && p.length === path.length && path.every((x, i) => x === "*" || x === p[i]);
  let b: any = {};
  if (m !== "GET") {
    const o = req.headers.get("origin");
    if (o && new URL(o).host !== (req.headers.get("host") || url.host)) return err("הבקשה נחסמה", 403);
    if (m !== "DELETE") {
      if (!(req.headers.get("content-type") || "").includes("application/json")) return err("פורמט לא נתמך", 415);
      const t = await req.text(), big = p[0] === "apply" || (p[0] === "admin" && p[3] === "docs");
      if (t.length > (big ? 5_800_000 : String(p[1]).startsWith("import") ? 900_000 : 60_000)) return err(big ? "הקובץ גדול מדי. הגודל המרבי הוא 4MB" : "הטקסט ארוך מדי", 413);
      try { b = JSON.parse(t); } catch { return err("פורמט לא תקין"); }
      if (!b || typeof b !== "object") return err("פורמט לא תקין");
    }
  }
  const cfg = await config();

  // ---------- public ----------
  if (is("GET", "form")) { const { notify, docCats, eb, ...pub } = cfg; return json({ ...pub, manifest: MANIFEST, noIstqb: NO_ISTQB }); }
  if (is("GET", "renew")) {
    const v = await byLink(url.searchParams.get("r"));
    return v ? json({ first: v.first, last: v.last, work: v.work, role: v.role, email: v.email, phone: v.phone, joinYear: +v.since.slice(0, 4), until: v.until }) : err("הקישור לא תקין. אפשר למלא את הטופס הרגיל", 404);
  }
  if (is("POST", "apply")) {
    if (b.website) return json({ ok: true }, 201); // hidden field: only bots fill it
    if (!cfg.open) return err("הטופס סגור כרגע להגשות", 403);
    const kind = b.kind === "renew" ? "renew" : b.kind === "new" ? "new" : null;
    if (!kind) return err("צריך לבחור: מועמדות ראשונה או חידוש חברות");
    const f = appFields(b, kind, cfg); if (typeof f === "string") return err(f);
    const linked = b.r ? await byLink(b.r) : null;
    let cv = null;
    if (b.cv) { cv = readFile(b.cv, ["pdf", "doc", "docx"]); if (typeof cv === "string") return err(cv); }
    else if (kind === "new") return err("צריך לצרף קובץ קורות חיים (PDF או Word)");
    if ((await list<App>("app/")).some((x) => x.f.email === f.email && OPEN.includes(x.st))) return err("כבר התקבלה בקשה עם כתובת הדוא\"ל הזו והיא בטיפול. אין צורך לשלוח שוב", 409);
    if (!(await quota(context.ip || "?"))) return err("נשלחו יותר מדי טפסים היום. אפשר לנסות שוב מחר", 429);
    const a: App = { id: randomUUID(), kind, st: "new", created: Date.now(), f, files: cv ? [await saveFile(cv, "קורות חיים")] : [], log: [{ t: Date.now(), who: `${f.first} ${f.last}`, a: "הבקשה הוגשה" }], ...(linked ? { volId: linked.id } : {}) };
    await put("app/" + a.id, a);
    // Emails never block the request: the form is already saved.
    await send({ to: [f.email], subject: "קיבלנו את טופס המועמדות שלך ל-AB של ITCB", html: mailWrap(`<p>שלום ${E(f.first)},</p><p>תודה! הטופס שלך (${KIND[kind]}) התקבל ונמצא בבדיקה. נעדכן אותך במייל כשתתקבל החלטה.</p>`) });
    const to = cfg.notify.length ? cfg.notify : [cleanEmail(Netlify.env.get("ADMIN_EMAIL"))].filter(Boolean);
    await send({ to, subject: `בקשה חדשה ל-AB: ${f.first} ${f.last} (${KIND[kind]})`, replyTo: f.email, html: mailWrap(appBody(a) + `<p><a href="${E(url.origin)}/admin">לטיפול בבקשה באזור הניהול</a></p>`), files: await filesOf(a.files) });
    return json({ ok: true }, 201);
  }

  // ---------- login ----------
  if (is("POST", "login")) {
    const email = cleanEmail(b.email), ip = context.ip || "?";
    if (!(await ensureAdmin())) return err("הניהול עוד לא הוגדר: חסרים ADMIN_EMAIL ו-ADMIN_PASSWORD (10 תווים לפחות) בהגדרות Netlify", 503);
    if (await isLocked(ip, email)) return err("יותר מדי ניסיונות. אפשר לנסות שוב בעוד 15 דקות", 429);
    let u = EMAIL.test(email) ? await get<User>("user/" + email) : null;
    const reset = await envReset(email, cleanPw(b.password)); if (reset) u = reset;
    const ok = checkPw(cleanPw(b.password), u ?? { salt: "x", hash: "00".repeat(64) }); // same work for an unknown email
    if (!u || !ok) { await miss(ip, email); return err("האימייל או הסיסמה שגויים", 401); }
    await forgive(ip, email);
    u.lastLogin = Date.now(); await put("user/" + u.email, u);
    return json({ user: userOut(u) }, 200, { "set-cookie": await sessionCookie(u, url.protocol === "https:") });
  }
  if (is("POST", "logout")) return json({ ok: true }, 200, { "set-cookie": clearCookie });

  // ---------- signed in (every user is a manager) ----------
  const me = await whoIs(req);
  if (!me) return err("נדרשת כניסה", 401);
  if (is("GET", "me")) return json({ user: userOut(me) });
  if (is("POST", "password")) {
    const next = cleanPw(b.next);
    if (!checkPw(cleanPw(b.current), me)) return err("הסיסמה הנוכחית שגויה", 403);
    if (next.length < 10) return err("הסיסמה החדשה צריכה להיות באורך 10 תווים לפחות");
    if (checkPw(next, me)) return err("הסיסמה החדשה צריכה להיות שונה מהנוכחית");
    const u: User = { ...me, ...hashPw(next), v: me.v + 1, mustChange: false };
    await put("user/" + u.email, u);
    return json({ user: userOut(u) }, 200, { "set-cookie": await sessionCookie(u, url.protocol === "https:") });
  }
  if (me.mustChange) return err("צריך לבחור סיסמה חדשה לפני שממשיכים", 403);
  if (p[0] !== "admin") return err("לא נמצא", 404);

  if (is("GET", "admin", "all")) return json({ apps: await list<App>("app/"), vols: await list<Vol>("vol/"), config: cfg, mail: mailReady(), today: today() });
  if (is("PUT", "admin", "config")) { const e = await saveConfig(b); return e ? err(e) : json({ config: await config() }); }

  // ---- files: only for a signed-in manager
  if (is("GET", "admin", "file", "*")) {
    const refs: FileRef[] = [...(await list<App>("app/")).flatMap((a) => a.files), ...(await list<Vol>("vol/")).flatMap((v) => v.docs)];
    const ref = refs.find((x) => x.id === p[2]), bytes = ref ? await getBytes("file/" + ref.id) : null;
    if (!ref || !bytes) return err("הקובץ לא נמצא", 404);
    return new Response(bytes as BodyInit, { headers: { "content-type": ref.type, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(ref.name)}`, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  }

  // ---- requests
  if (p[1] === "apps" && p[2]) {
    const a = await get<App>("app/" + p[2]);
    if (!a) return err("הבקשה לא נמצאה", 404);
    const note = txt(b.note, 2000);
    if (is("POST", "admin", "apps", "*", "status")) {
      const st = b.st as AppStatus;
      if (!Object.hasOwn(ST, st) || st === "new") return err("סטטוס לא מוכר");
      if (a.st === "approved") return err("הבקשה כבר אושרה ונוצר ממנה כרטיס. שינויים עושים בכרטיס המתנדב", 409);
      if (st === a.st) return err("הבקשה כבר בסטטוס הזה. הרשימה התעדכנה", 409);
      let vol: Vol | null = null;
      if (st === "approved") vol = await approve(a, me.name, cfg.eb);
      a.st = st; a.log.push({ t: Date.now(), who: me.name, a: "סטטוס: " + ST[st], ...(note ? { note } : {}) });
      await put("app/" + a.id, a);
      let warn: string | null = null;
      const d = b.notify ? DECISION[st] : undefined;
      if (d) { const [subject, html] = d(a, note); warn = await send({ to: [a.f.email], subject, html: mailWrap(html), replyTo: me.email }); if (warn) warn = "הסטטוס נשמר, אבל המייל למועמד/ת לא נשלח: " + warn; }
      return json({ app: a, vol, warn });
    }
    // The approval steps of a request to join. Each call saves one thing.
    if (is("POST", "admin", "apps", "*", "review")) {
      if (a.kind !== "new") return err("תהליך האישור בשלבים הוא לבקשות הצטרפות בלבד", 409);
      if (!OPEN.includes(a.st)) return err("הבקשה כבר נסגרה. אי אפשר לשנות את שלבי האישור", 409);
      const r = (a.review ??= { recs: [], votes: {} }), log = (what: string) => a.log.push({ t: Date.now(), who: me.name, a: what });
      if (b.s1) {
        const text = txt(b.s1.text, 4000), rec = Object.hasOwn(REC, b.s1.rec) ? b.s1.rec : "";
        if (!text && !rec) return err("צריך לכתוב משוב או לבחור המלצה");
        r.s1 = { text, rec, by: me.name, at: Date.now() }; log("שלב 1: נשמר משוב מנהל/ת" + (rec ? ` (${REC[rec as keyof typeof REC]})` : ""));
      } else if (b.when !== undefined) {
        if (b.when && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(b.when)) return err("מועד הראיון לא תקין");
        r.when = b.when || undefined; log(b.when ? `שלב 2: נקבע ראיון בזום ל-${heDate(b.when.slice(0, 10))}${b.when.slice(11) ? " " + b.when.slice(11) : ""}` : "שלב 2: מועד הראיון נמחק");
      } else if (b.addRec) {
        const who = txt(b.addRec.who, 60), text = txt(b.addRec.text, 2000);
        if (!who || !text) return err("צריך שם וגם המלצה");
        if (r.recs.length >= 20) return err("הגעת למספר ההמלצות המרבי (20)", 409);
        r.recs.push({ id: randomUUID(), who, text, by: me.name, at: Date.now() }); log("שלב 2: נוספה המלצה של " + who);
      } else if (b.delRec) {
        const x = r.recs.find((y) => y.id === b.delRec); if (!x) return err("ההמלצה לא נמצאה", 404);
        r.recs = r.recs.filter((y) => y !== x); log("שלב 2: נמחקה ההמלצה של " + x.who);
      } else if (b.votes && typeof b.votes === "object") {
        const names = new Set([...cfg.eb, ...Object.keys(r.votes)]), next: Review["votes"] = {};
        for (const n of names) { const v = b.votes[n] ?? r.votes[n]; if (v === "yes" || v === "no") next[n] = v; }
        r.votes = next; const t = tally(r, cfg.eb); log(`שלב 3: הצבעת ה-EB עודכנה (${t.yes} אישרו, ${t.no} לא אישרו${t.wait ? `, ${t.wait} טרם הצביעו` : ""})`);
      } else return err("לא נשלח מה לשמור");
      if (a.st === "new") a.st = "review";
      await put("app/" + a.id, a); return json({ app: a });
    }
    if (is("POST", "admin", "apps", "*", "note")) {
      if (!note) return err("ההערה ריקה");
      a.log.push({ t: Date.now(), who: me.name, a: "הערה", note }); await put("app/" + a.id, a); return json({ app: a });
    }
    if (is("POST", "admin", "apps", "*", "send")) {
      const to: string[] = Array.isArray(b.to) ? [...new Set<string>(b.to.map(cleanEmail))].slice(0, 20) : [];
      if (!to.length || to.some((e) => !EMAIL.test(e))) return err("צריך להזין כתובת מייל תקינה אחת לפחות");
      const files = b.files === false ? [] : await filesOf(a.files);
      const e = await send({ to, subject: `בקשה ל-AB: ${a.f.first} ${a.f.last} (${KIND[a.kind]})`, replyTo: me.email, html: mailWrap(appBody(a, note)), files });
      if (e) return err(e, 502);
      a.log.push({ t: Date.now(), who: me.name, a: `נשלחה במייל אל ${to.join(", ")}${files.length ? ` (עם ${files.length === 1 ? "קובץ מצורף" : files.length + " קבצים מצורפים"})` : ""}`, ...(note ? { note } : {}) });
      await put("app/" + a.id, a); return json({ app: a });
    }
    if (is("GET", "admin", "apps", "*", "print")) return new Response(appPage(a, { logo: "/assets/itcb-logo.png", script: true, eb: cfg.eb }), { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; img-src 'self'" } });
    if (is("GET", "admin", "apps", "*", "export")) {
      const name = `${a.f.first} ${a.f.last} - ${KIND[a.kind]}`.replace(/[\\/:*?"<>|]/g, "_");
      const z = zip([{ name: "פרטי הבקשה.html", bytes: new TextEncoder().encode(appPage(a, { eb: cfg.eb })) }, ...(await filesOf(a.files))]);
      return new Response(z as BodyInit, { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}.zip`, "cache-control": "no-store" } });
    }
    if (is("DELETE", "admin", "apps", "*")) {
      if (a.st !== "rejected" && a.st !== "cancelled") return err("אפשר למחוק רק בקשה שנדחתה או בוטלה", 409);
      const kept = new Set((await list<Vol>("vol/")).flatMap((v) => v.docs.map((d) => d.id)));
      for (const f of a.files) if (!kept.has(f.id)) await del("file/" + f.id);
      await del("app/" + a.id); return json({ ok: true });
    }
  }

  // ---- volunteer cards
  const person = (): Partial<Vol> | string => {
    const o = { first: txt(b.first, 40), last: txt(b.last, 40), email: cleanEmail(b.email), phone: txt(b.phone, 20), work: txt(b.work, 80), role: txt(b.role, 80), hours: txt(b.hours, 40), recommender: txt(b.recommender, 80), cert: txt(b.cert, 200), notes: txt(b.notes, 4000), inactive: !!b.inactive, since: b.since, until: b.until };
    if (!o.first || !o.last) return "חסר שם פרטי או שם משפחה";
    if (o.email && !EMAIL.test(o.email)) return "כתובת הדוא\"ל לא תקינה";
    if (!isDate(o.since)) return "צריך לבחור תאריך הצטרפות";
    if (o.until && !isDate(o.until)) return "תאריך התוקף לא תקין";
    o.until ||= plusYear(o.since);
    if (o.until < o.since) return "תאריך התוקף מוקדם מתאריך ההצטרפות";
    return o;
  };
  const blank = (o: Partial<Vol>): Vol => ({ id: randomUUID(), first: "", last: "", email: "", phone: "", work: "", role: "", since: "", until: "", inactive: false, hours: "", recommender: "", wantItcb: [], wantIstqb: [], cert: "", manifest: [], notes: "", events: [], docs: [], created: Date.now(), ...o });
  if (is("POST", "admin", "vols")) {
    const o = person(); if (typeof o === "string") return err(o);
    if (o.email && (await list<Vol>("vol/")).some((x) => x.email === o.email)) return err("כבר יש כרטיס עם כתובת הדוא\"ל הזו", 409);
    const v = blank(o); v.events.push(ev("joined", "הצטרף/ה ל-AB", me.name, v.since, { note: "הכרטיס נוסף ידנית" }));
    await put("vol/" + v.id, v); return json({ vol: v }, 201);
  }
  if (is("POST", "admin", "import")) {
    if (!Array.isArray(b.rows) || !b.rows.length || b.rows.length > 300) return err("הקובץ ריק או גדול מדי (עד 300 שורות)");
    const all = await list<Vol>("vol/"), have = new Set(all.map((x) => x.email).filter(Boolean)), out = { added: 0, skipped: [] as string[] };
    for (const [i, r] of b.rows.entries()) {
      b = r ?? {}; const o = person();
      if (typeof o === "string") { out.skipped.push(`שורה ${i + 2}: ${o}`); continue; }
      if (o.email && have.has(o.email)) { out.skipped.push(`שורה ${i + 2}: כבר יש כרטיס עם ${o.email}`); continue; }
      const v = blank(o); v.events.push(ev("joined", "הצטרף/ה ל-AB", me.name, v.since, { note: "יובא מקובץ" }));
      if (o.email) have.add(o.email); await put("vol/" + v.id, v); out.added++;
    }
    return json(out);
  }
  // History from the old Google Forms sheet: every answer becomes an approved request, and each person gets one card with a line per year.
  // Validity: one fixed end date for everyone whose membership had not already ended under the old two-calendar-year rule, or one of the two rules.
  if (is("POST", "admin", "import-forms")) {
    if (!Array.isArray(b.rows) || !b.rows.length || b.rows.length > 500) return err("הקובץ ריק או גדול מדי (עד 500 תשובות)");
    const twoYears = b.rule !== "year", now = today(), fixed = b.rule === "date" ? b.until : "", list_ = (v: unknown) => (Array.isArray(v) ? v.map((x) => txt(x, 200)).filter(Boolean).slice(0, 40) : []);
    if (b.rule === "date" && !isDate(b.until)) return err("צריך לבחור עד איזה תאריך החברות בתוקף");
    const drive = (v: unknown) => { const u = txt(v, 300); return /^https:\/\/(drive|docs)\.google\.com\//.test(u) ? u : ""; };
    const vols = await list<Vol>("vol/"), all = await list<App>("app/");
    // An import that was cut off in the middle left requests without a card: remove them, so those answers come in again.
    const orphans = all.filter((a) => a.src && !vols.some((v) => v.id === a.volId));
    await Promise.all(orphans.map((a) => del("app/" + a.id)));
    const apps = all.filter((a) => !orphans.includes(a)), done = new Set(apps.map((a) => a.src).filter(Boolean)), newApps: App[] = [];
    const nameKey = (f: string, l: string) => (f + " " + l).replace(/\s+/g, " ").trim().toLowerCase();
    const out = { added: 0, cards: 0, updated: 0, skipped: [] as string[] }, touched = new Map<string, Vol>(), fresh = new Set<string>();
    const rows = b.rows.map((r: any, i: number) => ({ r: r ?? {}, i })).filter((x: any) => isDate(x.r.d)).sort((x: any, y: any) => x.r.d.localeCompare(y.r.d));
    out.skipped.push(...b.rows.map((r: any, i: number) => (isDate(r?.d) ? "" : `שורה ${i + 2}: אין תאריך הגשה`)).filter(Boolean));
    for (const { r, i } of rows) {
      const first = txt(r.first, 40), last = txt(r.last, 40), src = `forms:${txt(r.t, 40) || r.d}:${nameKey(first, last)}`;
      if (!first || !last) { out.skipped.push(`שורה ${i + 2}: חסר שם`); continue; }
      if (done.has(src)) { out.skipped.push(`שורה ${i + 2}: ${first} ${last} (${heDate(r.d)}) כבר יובאה`); continue; }
      const email = txt(r.email, 200).toLowerCase().split(/[\s,;/]+/).find((e) => EMAIL.test(e)) ?? "";
      const kind = r.kind === "renew" ? "renew" : "new", stated = Number(String(r.joinYear ?? "").match(/\b(20[0-2]\d)\b/)?.[1]) || 0;
      const files: FileRef[] = [[drive(r.cv), "קורות חיים"], [drive(r.manifest), "מניפסט"]].filter(([u]) => u).map(([u, label]) => ({ id: randomUUID(), name: `${label} (Google Drive)`, type: "link", size: 0, label, url: u }));
      const f: App["f"] = { first, last, work: txt(r.work, 80), role: txt(r.role, 80), email, phone: txt(r.phone, 20), joinYear: stated || +r.d.slice(0, 4),
        prevItcb: list_(r.prevItcb), prevItcbOther: txt(r.prevItcbOther, 600), prevIstqb: list_(r.prevIstqb), prevIstqbOther: "", contribute: txt(r.contribute, 2000),
        m1: "", m2: "", m3: "", m4: "", m5: "", cert: "", certWhich: "", heard: list_(r.heard), heardOther: txt(r.heardOther, 300), recommender: txt(r.recommender, 80), hours: txt(r.hours, 40),
        wantItcb: list_(r.wantItcb), wantItcbOther: txt(r.wantItcbOther, 600), wantIstqb: list_(r.wantIstqb), wantIstqbOther: txt(r.wantIstqbOther, 600), commit: !!r.commit };
      let v = vols.find((x) => (email && x.email === email) || nameKey(x.first, x.last) === nameKey(first, last)) ?? null;
      const old = `${+r.d.slice(0, 4) + 1}-12-31`, until = fixed ? (old >= now ? fixed : old) : twoYears ? old : plusYear(r.d), isNew = !v;
      if (!v) {
        const since = kind === "new" || !stated ? r.d : `${stated}-01-01`;
        v = { id: randomUUID(), first, last, email, phone: f.phone, work: f.work, role: f.role, since, until, inactive: false, hours: f.hours, recommender: f.recommender, wantItcb: [], wantIstqb: [], cert: "", manifest: [], notes: "", events: [], docs: [], created: Date.now() };
        v.events.push(ev("joined", kind === "new" ? "הצטרף/ה ל-AB" : "חבר/ה ב-AB משנת " + since.slice(0, 4), "ייבוא", since, { note: kind === "new" ? "לפי טופס המועמדות הראשונה" : stated ? "לפי שנת ההצטרפות שנכתבה בטופס. אפשר לעדכן את התאריך המדויק" : "שנת ההצטרפות לא נכתבה בטופס. נרשם תאריך הטופס הראשון" }));
        vols.push(v); out.cards++; fresh.add(v.id);
      } else {
        if (stated && kind === "renew" && `${stated}-01-01` < v.since && !v.events.some((e) => e.type === "joined" && e.note === "לפי טופס המועמדות הראשונה")) { v.since = `${stated}-01-01`; const j = v.events.find((e) => e.type === "joined"); if (j) { j.d = v.since; j.title = "חבר/ה ב-AB משנת " + stated; } }
        Object.assign(v, { first, last, phone: f.phone || v.phone, work: f.work || v.work, role: f.role || v.role, email: email || v.email });
        if (until > v.until) v.until = until;
        if (!fresh.has(v.id) && !touched.has(v.id)) out.updated++;
      }
      v.events.push(ev("applied", `הוגש טופס (${KIND[kind]})`, `${first} ${last}`, r.d, { note: "יובא מ-Google Forms" }));
      if (!isNew || kind === "renew") v.events.push(ev("renewed", "חידוש חברות", "ייבוא", r.d, { note: "בתוקף עד " + heDate(until) }));
      v.wantItcb = [...f.wantItcb, ...(f.wantItcbOther ? [f.wantItcbOther] : [])]; if (f.wantIstqb.length || f.wantIstqbOther) v.wantIstqb = [...f.wantIstqb, ...(f.wantIstqbOther ? [f.wantIstqbOther] : [])];
      if (f.hours) v.hours = f.hours; if (f.recommender) v.recommender = f.recommender;
      for (const x of files) v.docs.push({ ...x, cat: x.label, note: "מהטופס של " + r.d.slice(0, 4), t: Date.parse(r.d + "T12:00:00Z"), who: `${first} ${last}` });
      const created = Date.parse(r.d + "T12:00:00Z");
      const a: App = { id: randomUUID(), kind, st: "approved", created, f, files, log: [{ t: created, who: `${first} ${last}`, a: "הבקשה הוגשה ב-Google Forms" }, { t: Date.now(), who: me.name, a: "יובאה כבקשה מאושרת" }], volId: v.id, src };
      newApps.push(a); done.add(src); touched.set(v.id, v); out.added++;
    }
    // An optional list of who is active today (emails or full names): everyone else from the sheet keeps a card and its history, marked not active.
    const active = Array.isArray(b.active) ? new Set<string>(b.active.map((x: unknown) => txt(x, 200).replace(/\s+/g, " ").toLowerCase()).filter(Boolean)) : null;
    let inactive = 0;
    if (active?.size) for (const v of touched.values()) if (!active.has(v.email) && !active.has(nameKey(v.first, v.last))) { v.inactive = true; inactive++; v.events.push(ev("status", "סומן/ה כלא פעיל/ה", me.name, now, { note: "לא ברשימת החברים הפעילים בזמן הייבוא" })); }
    // Cards first, then the requests, all at once: one by one this took longer than a function may run.
    await Promise.all([...touched.values()].map((v) => put("vol/" + v.id, v)));
    await Promise.all(newApps.map((a) => put("app/" + a.id, a)));
    return json({ ...out, inactive, expired: [...touched.values()].filter((v) => !v.inactive && v.until < now).length });
  }
  // One list of who is active today (emails or full names): cards on it become active, all the others not active. Nothing is deleted.
  if (is("POST", "admin", "active")) {
    const want = new Set<string>((Array.isArray(b.active) ? b.active : []).map((x: unknown) => txt(x, 200).replace(/\s+/g, " ").toLowerCase()).filter(Boolean));
    if (!want.size) return err("צריך לכתוב לפחות מייל או שם אחד");
    const vols = await list<Vol>("vol/"), key = (v: Vol) => (v.first + " " + v.last).replace(/\s+/g, " ").trim().toLowerCase(), on = (v: Vol) => (!!v.email && want.has(v.email)) || want.has(key(v));
    const found = new Set(vols.filter(on).flatMap((v) => [v.email, key(v)])), missing = [...want].filter((x) => !found.has(x));
    if (!vols.some(on)) return err("אף אחד מהרשימה לא נמצא בכרטיסים. לא שונה דבר");
    if (b.dry) return json({ active: vols.filter(on).length, off: vols.filter((v) => !on(v)).length, missing });
    const changed: Vol[] = [];
    for (const v of vols) { const off = !on(v); if (off === v.inactive) continue; v.inactive = off; v.events.push(ev("status", off ? "סומן/ה כלא פעיל/ה" : "הוחזר/ה לפעיל/ה", me.name, today(), { note: "עדכון רשימת החברים הפעילים" })); changed.push(v); }
    await Promise.all(changed.map((v) => put("vol/" + v.id, v)));
    return json({ active: vols.filter(on).length, off: vols.filter((v) => !on(v)).length, changed: changed.length, missing });
  }
  if (p[1] === "vols" && p[2]) {
    const v = await get<Vol>("vol/" + p[2]);
    if (!v) return err("הכרטיס לא נמצא", 404);
    const save = async () => { await put("vol/" + v.id, v); return json({ vol: v }); };
    if (is("PUT", "admin", "vols", "*")) {
      const o = person(); if (typeof o === "string") return err(o);
      if (o.email && o.email !== v.email && (await list<Vol>("vol/")).some((x) => x.email === o.email)) return err("כבר יש כרטיס עם כתובת הדוא\"ל הזו", 409);
      const NAMES: Record<string, string> = { first: "שם פרטי", last: "שם משפחה", email: "דוא\"ל", phone: "טלפון", work: "מקום עבודה", role: "תפקיד", hours: "השקעת זמן", recommender: "ממליץ", cert: "הסמכת ISTQB", notes: "הערות", inactive: "פעיל/לא פעיל", since: "חבר/ה מתאריך", until: "תוקף עד" };
      const changed = Object.keys(NAMES).filter((k) => (o as any)[k] !== (v as any)[k]).map((k) => NAMES[k]);
      if (Array.isArray(b.wantItcb)) v.wantItcb = b.wantItcb.map((x: unknown) => txt(x, 120)).filter(Boolean).slice(0, 40);
      if (Array.isArray(b.wantIstqb)) v.wantIstqb = b.wantIstqb.map((x: unknown) => txt(x, 120)).filter(Boolean).slice(0, 40);
      if (o.since !== v.since) { const j = v.events.find((x) => x.type === "joined"); if (j) j.d = o.since as string; }
      Object.assign(v, o);
      if (changed.length) v.events.push(ev("updated", "פרטים עודכנו", me.name, today(), { note: changed.join(", ") }));
      return save();
    }
    if (is("DELETE", "admin", "vols", "*")) { // by request: the card, its documents and its requests all go
      const apps = (await list<App>("app/")).filter((a) => a.volId === v.id);
      for (const f of [...v.docs, ...apps.flatMap((a) => a.files)]) await del("file/" + f.id);
      for (const a of apps) await del("app/" + a.id);
      await del("vol/" + v.id); return json({ ok: true });
    }
    if (is("POST", "admin", "vols", "*", "events")) {
      const type = b.type === "volunteered" ? "volunteered" : b.type === "renewed" ? "renewed" : "note", title = txt(b.title, 160), d = b.d || today();
      if (!isDate(d)) return err("התאריך לא תקין");
      if (type !== "renewed" && !title) return err(type === "volunteered" ? "צריך לכתוב או לבחור את הפעילות" : "ההערה ריקה");
      const hours = Number(b.hours);
      if (type === "renewed") { v.until = plusYear(d > v.until || b.from === "date" ? d : v.until); v.inactive = false; v.events.push(ev("renewed", "חידוש חברות", me.name, d, { note: ["בתוקף עד " + heDate(v.until), txt(b.note, 600)].filter(Boolean).join(". ") })); }
      else v.events.push(ev(type, title, me.name, d, { ...(txt(b.note, 600) ? { note: txt(b.note, 600) } : {}), ...(type === "volunteered" && hours > 0 && hours <= 500 ? { hours } : {}) }));
      return save();
    }
    if (is("DELETE", "admin", "vols", "*", "events", "*")) {
      const e = v.events.find((x) => x.id === p[4]);
      if (!e) return err("האירוע לא נמצא", 404);
      if (!["volunteered", "note"].includes(e.type)) return err("אפשר למחוק רק התנדבות או הערה שנוספו ידנית", 409);
      v.events = v.events.filter((x) => x !== e); return save();
    }
    if (is("POST", "admin", "vols", "*", "docs")) {
      const f = readFile(b.file); if (typeof f === "string") return err(f);
      if (v.docs.length >= 60) return err("הגעת למספר המסמכים המרבי לכרטיס (60)", 409);
      const cat = cfg.docCats.includes(b.cat) ? b.cat : "אחר", ref = await saveFile(f, cat);
      v.docs.push({ ...ref, cat, note: txt(b.note, 300), t: Date.now(), who: me.name });
      v.events.push(ev("doc", "מסמך הועלה: " + ref.name, me.name, today(), { note: cat }));
      return save();
    }
    if (is("DELETE", "admin", "vols", "*", "docs", "*")) {
      const d = v.docs.find((x) => x.id === p[4]);
      if (!d) return err("המסמך לא נמצא", 404);
      v.docs = v.docs.filter((x) => x !== d); v.events.push(ev("doc", "מסמך נמחק: " + d.name, me.name));
      if (!(await list<App>("app/")).some((a) => a.files.some((f) => f.id === d.id))) await del("file/" + d.id); // still shown on the request it came with
      return save();
    }
    if (is("GET", "admin", "vols", "*", "link")) return json({ link: await renewLink(url.origin, v) });
    if (is("POST", "admin", "vols", "*", "invite")) {
      if (!v.email) return err("בכרטיס אין כתובת דוא\"ל");
      const link = await renewLink(url.origin, v);
      const e = await send({ to: [v.email], replyTo: me.email, subject: "חידוש החברות שלך ב-AB של ITCB", html: mailWrap(`<p>שלום ${E(v.first)},</p><p>החברות שלך בקבוצת ה-AB של ITCB בתוקף עד ${E(heDate(v.until))}. כדי לחדש אותה לשנה נוספת, יש למלא את טופס החידוש. הפרטים שלך כבר מולאו בו:</p><p><a href="${E(link)}">לטופס חידוש החברות</a></p>`) });
      if (e) return err(e, 502);
      v.events.push(ev("note", "נשלחה בקשת חידוש במייל", me.name)); return save();
    }
  }

  // ---- managers
  if (p[1] === "users") {
    const all = await list<User>("user/");
    if (is("GET", "admin", "users")) return json({ users: all.map(userOut) });
    if (is("POST", "admin", "users")) {
      const email = cleanEmail(b.email), name = txt(b.name, 60);
      if (!EMAIL.test(email)) return err("כתובת האימייל לא תקינה");
      if (!name) return err("חסר שם");
      const pw = tempPw();
      if (!(await putNew("user/" + email, { email, name, role: "admin", ...hashPw(pw), v: 1, mustChange: true, created: Date.now() } satisfies User))) return err("כבר יש משתמש עם האימייל הזה", 409);
      return json({ password: pw }, 201);
    }
    const u = all.find((x) => x.email === p[2]);
    if (!u) return err("המשתמש לא נמצא", 404);
    if (u.email === me.email) return err(m === "DELETE" ? "אי אפשר להסיר את עצמך" : "את הסיסמה שלך משנים דרך \"שינוי סיסמה\"", 409);
    if (is("DELETE", "admin", "users", "*")) { await del("user/" + u.email); return json({ ok: true }); }
    if (is("POST", "admin", "users", "*", "reset")) {
      const pw = tempPw(); Object.assign(u, hashPw(pw), { v: u.v + 1, mustChange: true });
      await put("user/" + u.email, u); return json({ password: pw });
    }
  }
  return err("לא נמצא", 404);
}
