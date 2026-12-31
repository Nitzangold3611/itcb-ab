import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { start, ENV, MAIL } from "./server.mjs";
let S, admin, n = 0;
const PDF = Buffer.from("%PDF-1.4 test").toString("base64");
const base = (o = {}) => ({ first: "דנה", last: "כהן" + ++n, work: "חברת בדיקות", role: "ראש צוות QA", email: `dana${n}@example.com`, phone: "052-1234567", joinYear: 2026, wantItcb: ["שיווק"], commit: true, ...o });
const NEW = (o = {}) => base({ kind: "new", m1: "רקע", m2: "אני מאמין", m3: "לשפר", m4: "מתאים", m5: "תוכניות", cert: "yes", certWhich: "CTFL", heard: ["מכר"], recommender: "ניצן גולדנברג", hours: "שעתיים בשבוע", wantIstqb: ["בחינות"], cv: { name: "קורות חיים.pdf", data: PDF }, ...o });
const RENEW = (o = {}) => base({ kind: "renew", joinYear: 2023, prevItcb: ["שיווק"], prevIstqb: ["בחינות"], contribute: "מיטאפים", ...o });
const call = async (m, p, body, cookie, h = {}) => { const r = await fetch(S.url + "/api/" + p, { method: m, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), "x-test-ip": "ip" + n, ...h }, body: body && JSON.stringify(body) }); const ct = r.headers.get("content-type") || ""; return { s: r.status, d: ct.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), c: r.headers.get("set-cookie")?.split(";")[0], h: r.headers }; };
const all = async () => (await call("GET", "admin/all", null, admin)).d;
const apply = async (b) => { const r = await call("POST", "apply", b); assert.equal(r.s, 201, JSON.stringify(r.d)); return (await all()).apps.find((a) => a.f.email === b.email); };
const setSt = (id, st, extra = {}) => call("POST", `admin/apps/${id}/status`, { st, ...extra }, admin);
before(async () => { S = await start(); }); after(() => S.stop());

test("the management area is closed without login", async () => { for (const [m, p] of [["GET", "admin/all"], ["POST", "admin/vols"], ["GET", "admin/users"], ["GET", "admin/file/x"], ["GET", "me"]]) assert.equal((await call(m, p, m === "POST" ? {} : null)).s, 401, p); });
test("first login forces a new password", async () => {
  const r = await call("POST", "login", { email: ENV.ADMIN_EMAIL, password: ENV.ADMIN_PASSWORD }); assert.equal(r.s, 200); assert.ok(r.d.user.mustChange);
  assert.equal((await call("GET", "admin/all", null, r.c)).s, 403);
  const p = await call("POST", "password", { current: ENV.ADMIN_PASSWORD, next: "Second-Pass-456" }, r.c); assert.equal(p.s, 200); admin = p.c;
  assert.equal((await call("GET", "me", null, r.c)).s, 401);
});
test("the public form data has the lists but not the notification addresses", async () => { const r = await call("GET", "form"); assert.equal(r.s, 200); assert.deepEqual(r.d.hours, ["שעה בשבוע", "שעתיים בשבוע", "ארבע שעות בשבוע"]); assert.equal(r.d.manifest, undefined); assert.match(r.d.fields.m2.label, /אני מאמין/); assert.equal(r.d.notify, undefined); assert.equal(r.d.cats.length, 5); assert.equal(r.d.cats[1].name, "תרגום"); assert.ok(r.d.cats[0].items.includes("שמירה בבחינות")); assert.deepEqual(r.d.wantItcb, r.d.cats.flatMap((c) => c.items)); assert.ok(r.d.prevItcb.includes("תרגום מילון מונחים")); assert.deepEqual(r.d.extras, ["שופט/ת בתחרות", "עריכה במגזין"]); assert.ok(r.d.prevItcb.includes("עריכה במגזין")); assert.ok(!r.d.wantItcb.includes("עריכה במגזין")); });
test("a new candidate must answer the manifest, attach a CV and confirm", async () => {
  for (const [o, re] of [[{ m3: "" }, /מניפסט/], [{ cv: undefined }, /קורות חיים/], [{ cv: { name: "a.exe", data: PDF } }, /סוג הקובץ/], [{ commit: false }, /התחייבות/], [{ cert: "yes", certWhich: "" }, /איזו/], [{ hours: "10 שעות" }, /השקעת זמן/], [{ email: "x" }, /דוא/], [{ wantItcb: ["לא ברשימה"] }, /תחום התנדבות/], [{ wantItcb: [], wantItcbOther: "רק אחר", wantExtra: ["עריכה במגזין"] }, /תחום התנדבות/], [{ kind: "x" }, /לבחור/]]) { const r = await call("POST", "apply", NEW(o)); assert.equal(r.s, 400); assert.match(r.d.error, re); }
  assert.equal((await all()).apps.length, 0);
});
test("a new request is saved with its CV, and both the candidate and the manager get an email", async () => {
  MAIL.sent.length = 0; const b = NEW({ wantItcbOther: "הרצאות בכנסים", wantExtra: ["עריכה במגזין", "לא ברשימה"] }), a = await apply(b);
  assert.equal(a.st, "new"); assert.equal(a.kind, "new"); assert.equal(a.f.wantItcbOther, "הרצאות בכנסים"); assert.deepEqual(a.f.wantExtra, ["עריכה במגזין"]); assert.equal(a.files[0].name, "קורות חיים.pdf"); assert.deepEqual(a.f.prevItcb, []);
  assert.equal(MAIL.sent.length, 2); assert.equal(MAIL.sent[0].to[0].email, b.email); assert.equal(MAIL.sent[1].to[0].email, ENV.ADMIN_EMAIL); assert.equal(MAIL.sent[1].attachment[0].name, "קורות חיים.pdf"); assert.match(MAIL.sent[1].htmlContent, /אני מאמין/); assert.match(MAIL.sent[1].htmlContent, /אחר: הרצאות בכנסים/); assert.match(MAIL.sent[1].htmlContent, /פעילויות אקסטרה<\/dt><dd>עריכה במגזין/);
  const f = await call("GET", "admin/file/" + a.files[0].id, null, admin); assert.equal(f.s, 200); assert.equal(f.d.toString(), "%PDF-1.4 test"); assert.equal((await call("GET", "admin/file/" + a.files[0].id)).s, 401);
  assert.equal((await call("POST", "apply", NEW({ email: b.email }))).s, 409);
});
test("a honeypot submission is dropped quietly, and a closed form refuses", async () => {
  const before = (await all()).apps.length; assert.equal((await call("POST", "apply", NEW({ website: "x" }))).s, 201); assert.equal((await all()).apps.length, before);
  await call("PUT", "admin/config", { open: false }, admin); assert.equal((await call("POST", "apply", NEW())).s, 403); await call("PUT", "admin/config", { open: true }, admin);
});
test("statuses, notes, and approval opens a volunteer card with the CV, manifest and timeline", async () => {
  const a = await apply(NEW());
  assert.equal((await setSt(a.id, "review")).d.app.st, "review"); assert.equal((await setSt(a.id, "review")).s, 409); assert.equal((await setSt(a.id, "bogus")).s, 400);
  assert.equal((await call("POST", `admin/apps/${a.id}/note`, { note: "לבדוק עם הממליץ" }, admin)).d.app.log.at(-1).note, "לבדוק עם הממליץ");
  MAIL.sent.length = 0; const r = await setSt(a.id, "approved", { notify: true, note: "ברוכה הבאה" }); assert.equal(r.s, 200); assert.equal(r.d.warn, null);
  const v = r.d.vol, { today } = await all(); assert.equal(v.since, today); assert.equal(v.until, `${+today.slice(0, 4) + 2}${today.slice(4)}`);
  assert.equal(v.docs[0].name, "קורות חיים.pdf"); assert.equal(v.manifest[1], "אני מאמין"); assert.equal(v.cert, "CTFL"); assert.equal(v.hours, "שעתיים בשבוע");
  assert.deepEqual(v.events.map((e) => e.type).sort(), ["applied", "doc", "joined"]);
  assert.match(MAIL.sent[0].subject, /אושרה/); assert.match(MAIL.sent[0].htmlContent, /ברוכה הבאה/);
  assert.equal((await setSt(a.id, "rejected")).s, 409); assert.equal((await call("DELETE", "admin/apps/" + a.id, null, admin)).s, 409);
});
test("a rejected request opens no card and can be deleted with its file", async () => {
  const a = await apply(NEW()), before = (await all()).vols.length; await setSt(a.id, "rejected");
  assert.equal((await all()).vols.length, before); assert.equal((await call("DELETE", "admin/apps/" + a.id, null, admin)).s, 200); assert.equal((await call("GET", "admin/file/" + a.files[0].id, null, admin)).s, 404);
});
test("export gives a ZIP with the details page and the CV; print view is a page", async () => {
  const a = await apply(NEW()), r = await call("GET", `admin/apps/${a.id}/export`, null, admin); assert.equal(r.s, 200); assert.equal(r.h.get("content-type"), "application/zip");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip-")), f = path.join(dir, "a.zip"); fs.writeFileSync(f, r.d);
  execFileSync("python3", ["-c", "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])", f, dir]);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["a.zip", "פרטי הבקשה.html", "קורות חיים.pdf"].sort()); assert.match(fs.readFileSync(path.join(dir, "פרטי הבקשה.html"), "utf8"), /מניפסט מועמד לחברות בארגון ITCB/); assert.equal(fs.readFileSync(path.join(dir, "קורות חיים.pdf"), "utf8"), "%PDF-1.4 test");
  const p = await fetch(S.url + `/api/admin/apps/${a.id}/print`, { headers: { cookie: admin } }); assert.match(await p.text(), /<h1>דנה/); assert.match(p.headers.get("content-security-policy"), /default-src 'none'/);
});
test("sending a request by email carries the details and the attached files, and is logged", async () => {
  const a = await apply(NEW()); MAIL.sent.length = 0;
  assert.equal((await call("POST", `admin/apps/${a.id}/send`, { to: ["bad"] }, admin)).s, 400);
  const r = await call("POST", `admin/apps/${a.id}/send`, { to: ["eb1@itcb.org.il", "EB2@itcb.org.il"], note: "לעיונכם <b>" }, admin); assert.equal(r.s, 200);
  const m = MAIL.sent[0]; assert.deepEqual(m.to.map((x) => x.email), ["eb1@itcb.org.il", "eb2@itcb.org.il"]); assert.equal(m.attachment[0].name, "קורות חיים.pdf"); assert.match(m.htmlContent, /לעיונכם &#60;b&#62;/); assert.match(m.htmlContent, /ראש צוות QA/);
  assert.match(r.d.app.log.at(-1).a, /נשלחה במייל אל eb1@itcb.org.il, eb2@itcb.org.il \(עם קובץ מצורף\)/);
  MAIL.fail = true; assert.equal((await call("POST", `admin/apps/${a.id}/send`, { to: ["eb1@itcb.org.il"] }, admin)).s, 502); MAIL.fail = false;
});
test("renewal: asks for previous activities, and approval of a member without a card opens one from the join year", async () => {
  assert.match((await call("POST", "apply", RENEW({ prevItcb: [] }))).d.error, /פעילות קודמת/);
  MAIL.sent.length = 0; const a = await apply(RENEW()); assert.equal(a.files.length, 0); assert.equal(a.f.m1, ""); assert.match(MAIL.sent[0].subject, /טופס חידוש החברות/); assert.doesNotMatch(MAIL.sent[0].subject + MAIL.sent[1].htmlContent, /טופס מועמדות|טופס המועמדות/);
  const v = (await setSt(a.id, "approved")).d.vol, { today } = await all(); assert.equal(v.since, "2023-01-01"); assert.equal(v.until, `${+today.slice(0, 4) + 2}${today.slice(4)}`); assert.ok(v.events.some((e) => e.type === "renewed"));
});
test("manual card, personal renewal link, and renewal extends the same card by a year from its expiry", async () => {
  const c = await call("POST", "admin/vols", { first: "יוסי", last: "לוי", email: "yossi@example.com", phone: "0501112222", since: "2026-03-10" }, admin); assert.equal(c.s, 201); const v = c.d.vol; assert.equal(v.until, "2028-03-10");
  assert.equal((await call("POST", "admin/vols", { first: "יוסי", last: "לוי", email: "yossi@example.com", since: "2026-03-10" }, admin)).s, 409);
  const { link } = (await call("GET", `admin/vols/${v.id}/link`, null, admin)).d, r = new URL(link).searchParams.get("r");
  const pre = await call("GET", "renew?r=" + r); assert.equal(pre.d.first, "יוסי"); assert.equal(pre.d.joinYear, 2026); assert.equal((await call("GET", "renew?r=" + r.slice(0, -2) + "xx")).s, 404);
  const a = await apply(RENEW({ first: "יוסי", last: "לוי", email: "yossi.new@example.com", r })); assert.equal(a.volId, v.id);
  const v2 = (await setSt(a.id, "approved")).d.vol; assert.equal(v2.id, v.id); assert.equal(v2.until, "2030-03-10"); assert.equal(v2.email, "yossi.new@example.com"); assert.equal((await all()).vols.filter((x) => x.last === "לוי").length, 1);
  MAIL.sent.length = 0; assert.equal((await call("POST", `admin/vols/${v.id}/invite`, {}, admin)).s, 200); assert.match(MAIL.sent[0].htmlContent, /\?r=/);
});
test("card: documents, volunteering, manual renewal, edits are all on the timeline", async () => {
  const v = (await call("POST", "admin/vols", { first: "מיכל", last: "אברהם", since: "2025-06-01", until: "2026-06-01" }, admin)).d.vol, u = `admin/vols/${v.id}`;
  assert.match((await call("POST", u + "/docs", { file: { name: "x.exe", data: PDF } }, admin)).d.error, /סוג הקובץ/);
  let r = await call("POST", u + "/docs", { file: { name: "תעודה.pdf", data: PDF }, cat: "תעודה", note: "CTFL" }, admin); const doc = r.d.vol.docs[0]; assert.equal(doc.cat, "תעודה");
  assert.equal((await call("GET", "admin/file/" + doc.id, null, admin)).d.toString(), "%PDF-1.4 test");
  r = await call("POST", u + "/events", { type: "volunteered", title: "שופט/ת בתחרות ISTC", d: "2026-05-20", hours: 6 }, admin); const e = r.d.vol.events.at(-1); assert.equal(e.hours, 6);
  assert.equal((await call("POST", u + "/events", { type: "volunteered", title: "" }, admin)).s, 400);
  r = await call("POST", u + "/events", { type: "renewed", d: "2026-05-25" }, admin); assert.equal(r.d.vol.until, "2028-06-01");
  r = await call("PUT", u, { first: "מיכל", last: "אברהם-כהן", since: "2025-06-01", until: "2028-06-01", phone: "0541234567" }, admin); assert.match(r.d.vol.events.at(-1).note, /שם משפחה, טלפון/);
  assert.equal((await call("DELETE", `${u}/events/${e.id}`, null, admin)).s, 200); assert.equal((await call("DELETE", `${u}/events/${r.d.vol.events[0].id}`, null, admin)).s, 409);
  assert.equal((await call("DELETE", `${u}/docs/${doc.id}`, null, admin)).s, 200); assert.equal((await call("GET", "admin/file/" + doc.id, null, admin)).s, 404);
  assert.equal((await call("DELETE", u, null, admin)).s, 200); assert.equal((await call("PUT", u, {}, admin)).s, 404);
});
test("deleting a card removes its requests and files", async () => {
  const a = await apply(NEW()), v = (await setSt(a.id, "approved")).d.vol; assert.equal((await call("DELETE", "admin/vols/" + v.id, null, admin)).s, 200);
  assert.equal((await call("GET", "admin/file/" + a.files[0].id, null, admin)).s, 404); assert.ok(!(await all()).apps.some((x) => x.id === a.id));
});
test("import adds members and reports bad or repeated rows", async () => {
  const r = await call("POST", "admin/import", { rows: [{ first: "אבי", last: "מזרחי", email: "avi@example.com", since: "2024-02-01" }, { first: "", last: "x", since: "2024-01-01" }, { first: "אבי", last: "מזרחי", email: "avi@example.com", since: "2024-02-01" }, { first: "רות", last: "דוד", since: "לא תאריך" }] }, admin);
  assert.equal(r.d.added, 1); assert.equal(r.d.skipped.length, 3); assert.equal((await all()).vols.find((v) => v.email === "avi@example.com").until, "2026-02-01");
});
test("settings: lists can be edited and reach the form; a second manager can be added", async () => {
  assert.equal((await call("PUT", "admin/config", { hours: [] }, admin)).s, 400); assert.equal((await call("PUT", "admin/config", { notify: ["x"] }, admin)).s, 400);
  for (const [cats, re] of [[[], /לפחות קטגוריה/], [[{ name: "ריקה", items: [] }], /אין תת-קטגוריות/], [[{ name: "א", items: ["x"] }, { name: "א", items: ["y"] }], /אותו שם/]]) assert.match((await call("PUT", "admin/config", { cats }, admin)).d.error, re);
  const cats = [{ name: "תוכן", items: ["שיווק", "פעילות חדשה"] }, { name: "בחינות", items: ["אקרדיטציה", "יצירת בחינות"] }];
  assert.equal((await call("PUT", "admin/config", { notify: ["Karin@itcb.org.il"], cats, extras: ["שיפוט"] }, admin)).s, 200); const fm = (await call("GET", "form")).d; assert.deepEqual(fm.cats, cats); assert.deepEqual(fm.extras, ["שיפוט"]); assert.equal((await call("PUT", "admin/config", { extras: [] }, admin)).s, 200); assert.deepEqual((await call("GET", "form")).d.extras, []); assert.deepEqual(fm.wantItcb, ["שיווק", "פעילות חדשה", "אקרדיטציה", "יצירת בחינות"]);
  assert.match((await call("POST", "apply", NEW({ wantItcb: ["שמירה בבחינות"] }))).d.error, /תחום התנדבות/);
  MAIL.sent.length = 0; await apply(NEW({ wantItcb: ["פעילות חדשה"] })); assert.equal(MAIL.sent[1].to[0].email, "karin@itcb.org.il");
  const u = await call("POST", "admin/users", { email: "karin@itcb.org.il", name: "קארין זלוף" }, admin); assert.equal(u.s, 201);
  const k = await call("POST", "login", { email: "karin@itcb.org.il", password: u.d.password }); assert.ok(k.d.user.mustChange);
  assert.equal((await call("DELETE", "admin/users/" + ENV.ADMIN_EMAIL, null, admin)).s, 409);
});
test("an import that was cut off (requests saved, cards not) heals on the next import", async () => {
  S.store.useContext("production"); const row = { t: "x", d: "2025-05-05", first: "חן", last: "ים", email: "hen@example.com", kind: "new" };
  await S.store.put("app/orphan-1", { id: "orphan-1", kind: "new", st: "approved", created: 1, f: { first: "חן", last: "ים", email: "hen@example.com" }, files: [], log: [], volId: "gone", src: "forms:x:חן ים" });
  const r = await call("POST", "admin/import-forms", { rows: [row], rule: "old" }, admin); assert.equal(r.d.added, 1); assert.equal(r.d.cards, 1);
  const d = await all(); assert.ok(!d.apps.some((a) => a.id === "orphan-1")); const v = d.vols.find((x) => x.email === "hen@example.com"); assert.equal(d.apps.filter((a) => a.volId === v.id).length, 1);
});
test("active list: cards on it stay active, the rest become not active, and nothing changes on an empty or unmatched list", async () => {
  const before = (await all()).vols, keep = before.filter((v) => v.email).slice(0, 2);
  assert.equal((await call("POST", "admin/active", { active: [] }, admin)).s, 400); assert.equal((await call("POST", "admin/active", { active: ["nobody@example.com"] }, admin)).s, 400);
  const dry = await call("POST", "admin/active", { active: [keep[0].email.toUpperCase(), `${keep[1].first}  ${keep[1].last}`, "ghost@example.com"], dry: true }, admin); assert.equal(dry.d.active, 2); assert.equal(dry.d.off, before.length - 2); assert.deepEqual(dry.d.missing, ["ghost@example.com"]);
  assert.deepEqual((await all()).vols.map((v) => v.inactive).sort(), before.map((v) => v.inactive).sort());
  const r = await call("POST", "admin/active", { active: [keep[0].email, `${keep[1].first} ${keep[1].last}`] }, admin); assert.equal(r.d.active, 2);
  const after = (await all()).vols; assert.equal(after.filter((v) => !v.inactive).length, 2); assert.equal(after.length, before.length); assert.equal(after.find((v) => v.id !== keep[0].id && v.id !== keep[1].id).events.at(-1).title, "סומן/ה כלא פעיל/ה");
  await call("POST", "admin/active", { active: before.filter((v) => !v.inactive).map((v) => v.email || `${v.first} ${v.last}`) }, admin);
});
test("approval steps of a join request: feedback, interview recommendations, EB vote summary; closed after the decision", async () => {
  const a = await apply(NEW()), rv = (b) => call("POST", `admin/apps/${a.id}/review`, b, admin);
  assert.equal((await rv({})).s, 400); assert.equal((await rv({ s1: { text: "", rec: "bogus" } })).s, 400); assert.equal((await call("POST", `admin/apps/${a.id}/review`, { s1: { text: "x" } })).s, 401);
  let r = await rv({ s1: { text: "מועמדת מצוינת", rec: "yes" } }); assert.equal(r.d.app.st, "review"); assert.equal(r.d.app.review.s1.by, "ניצן גולדנברג"); assert.match(r.d.app.log.at(-1).a, /שלב 1.*ממליץ/);
  assert.equal((await rv({ when: "מחר" })).s, 400); assert.equal((await rv({ when: "2027-01-12T18:30" })).d.app.review.when, "2027-01-12T18:30");
  assert.equal((await rv({ addRec: { who: "", text: "x" } })).s, 400); r = await rv({ addRec: { who: "דנה לוי", text: "ממליצה" } }); const rec = r.d.app.review.recs[0]; await rv({ addRec: { who: "יוסי", text: "x" } }); assert.equal((await rv({ delRec: "nope" })).s, 404);
  r = await rv({ delRec: r.d.app.review.recs.length && (await all()).apps.find((x) => x.id === a.id).review.recs[1].id }); assert.deepEqual(r.d.app.review.recs.map((x) => x.id), [rec.id]);
  assert.equal((await rv({ s3: { text: " " } })).s, 400); r = await rv({ s3: { text: "4 בעד, 1 נגד. אושר ברוב קולות" } }); assert.equal(r.d.app.review.s3.text, "4 בעד, 1 נגד. אושר ברוב קולות"); assert.match(r.d.app.log.at(-1).a, /שלב 3/); assert.equal(r.d.app.review.votes, undefined);
  MAIL.sent.length = 0; await call("POST", `admin/apps/${a.id}/send`, { to: ["eb@itcb.org.il"] }, admin); assert.doesNotMatch(MAIL.sent[0].htmlContent, /מועמדת מצוינת|דנה לוי|ברוב קולות/);
  const pr = await (await fetch(S.url + `/api/admin/apps/${a.id}/print`, { headers: { cookie: admin } })).text(); assert.match(pr, /תהליך האישור \(פנימי\)/); assert.match(pr, /דנה לוי: ממליצה/); assert.match(pr, /שלב 3 – הצבעת ה-Executive Board[^<]*<\/dt><dd>4 בעד, 1 נגד/);
  const v = (await setSt(a.id, "approved")).d.vol; assert.match(v.events.find((e) => e.type === "joined").note, /אחרי הצבעת ה-EB/);
  assert.equal((await rv({ s1: { text: "שינוי מאוחר" } })).s, 409);
  const rn = await apply(RENEW()); assert.equal((await call("POST", `admin/apps/${rn.id}/review`, { s1: { text: "x" } }, admin)).s, 409);
});
test("field settings: a heading can be renamed and a question made optional; name and email always stay a must", async () => {
  const F = (await call("GET", "form")).d.fields; assert.equal(F.work.label, "מקום עבודה נוכחי"); assert.equal(F.phone.req, true); assert.equal(F.contribute.req, false); assert.equal(F.wantExtra.req, false);
  assert.match((await call("PUT", "admin/config", { fields: { ...F, role: { label: " ", req: true } } }, admin)).d.error, /חסרה כותרת/);
  const next = { ...F, work: { label: "חברה", req: true }, phone: { ...F.phone, req: false }, joinYear: { ...F.joinYear, req: false }, m3: { label: "שאלה חדשה", req: false }, cv: { ...F.cv, req: false }, recommender: { ...F.recommender, req: false }, commit: { ...F.commit, req: false }, email: { label: "מייל", req: false }, contribute: { ...F.contribute, req: true } };
  assert.equal((await call("PUT", "admin/config", { fields: next }, admin)).s, 200); const G = (await call("GET", "form")).d.fields; assert.equal(G.email.req, true); assert.equal(G.email.label, "מייל"); assert.equal(G.phone.req, false);
  assert.match((await call("POST", "apply", NEW({ work: "" }))).d.error, /^חסר: חברה$/); assert.match((await call("POST", "apply", NEW({ email: "" }))).d.error, /דוא/); assert.match((await call("POST", "apply", NEW({ phone: "12" }))).d.error, /טלפון לא תקין/);
  MAIL.sent.length = 0; const a = await apply(NEW({ phone: "", joinYear: "", m3: "", cv: undefined, recommender: "", commit: false })); assert.equal(a.f.phone, ""); assert.equal(a.f.joinYear, 0); assert.equal(a.files.length, 0);
  assert.match(MAIL.sent[1].htmlContent, /<dt>חברה<\/dt>/); assert.match(MAIL.sent[1].htmlContent, /3\. שאלה חדשה/);
  assert.match((await call("POST", "apply", RENEW({ contribute: "" }))).d.error, /^חסר: היכן לדעתך/); const rn = await apply(RENEW({ contribute: "מיטאפים", joinYear: "" })), v = (await setSt(rn.id, "approved")).d.vol; assert.equal(v.since, (await all()).today);
  assert.equal((await call("PUT", "admin/config", { fields: F }, admin)).s, 200);
});
test("added, duplicated and removed fields: new questions are validated and saved with their heading; a removed question is no longer asked", async () => {
  const put = (b) => call("PUT", "admin/config", b, admin), q = (o) => ({ id: "cabc12345", label: "מידת חולצה", type: "select", options: ["S", "M", "L"], req: true, who: "all", ...o });
  for (const [custom, re] of [[[q({ id: "bad id" })], /לא תקין/], [[q(), q()], /לא תקין/], [[q({ label: " " })], /חסרה כותרת/], [[q({ options: ["S"] })], /שתי אפשרויות/], [Array.from({ length: 31 }, (_, i) => q({ id: "c" + String(i).padStart(7, "0") })), /עד 30/]]) assert.match((await put({ custom })).d.error, re);
  const custom = [q(), q({ id: "cnewonly1", label: "תחומי עניין", type: "multi", options: ["אוטומציה", "ביצועים", "אבטחה"], req: false, who: "new" }), q({ id: "crenew001", label: "הערות למחדשים", type: "long", options: ["x"], req: true, who: "renew" })];
  assert.equal((await put({ custom })).s, 200); const fm = (await call("GET", "form")).d; assert.equal(fm.custom.length, 3); assert.deepEqual(fm.custom[2].options, []);
  assert.match((await call("POST", "apply", NEW())).d.error, /^חסר: מידת חולצה$/); assert.match((await call("POST", "apply", NEW({ x: { cabc12345: "XXL" } }))).d.error, /מידת חולצה/);
  MAIL.sent.length = 0; const a = await apply(NEW({ x: { cabc12345: "M", cnewonly1: ["אבטחה", "לא קיים"], crenew001: "לא רלוונטי" } }));
  assert.deepEqual(a.f.x, [{ id: "cabc12345", label: "מידת חולצה", v: "M" }, { id: "cnewonly1", label: "תחומי עניין", v: ["אבטחה"] }]); assert.match(MAIL.sent[1].htmlContent, /שאלות נוספות<\/h2><dl><dt>מידת חולצה<\/dt><dd>M<\/dd><dt>תחומי עניין<\/dt><dd>אבטחה/);
  assert.match((await call("POST", "apply", RENEW({ x: { cabc12345: "S" } }))).d.error, /^חסר: הערות למחדשים$/);
  // removing built-in questions: they are not asked and not required; locked ones cannot be removed
  const F = fm.fields, off = (k) => ({ ...F[k], off: true });
  assert.equal((await put({ custom: [], fields: { ...F, recommender: off("recommender"), cv: off("cv"), m5: off("m5"), wantItcb: off("wantItcb"), commit: off("commit"), email: off("email"), joinYear: off("joinYear") } })).s, 200);
  const G = (await call("GET", "form")).d.fields; assert.equal(G.cv.off, true); assert.equal(G.cv.req, false); assert.equal(G.email.off, false); assert.equal(G.email.req, true);
  const b = await apply(NEW({ recommender: "", cv: undefined, m5: "", wantItcb: [], commit: false, joinYear: "" })); assert.equal(b.files.length, 0); assert.deepEqual(b.f.x, []); assert.equal((await setSt(b.id, "approved")).s, 200);
  // answers given to a question that was later deleted stay on the request, with their heading
  assert.equal((await all()).apps.find((x) => x.id === a.id).f.x[0].label, "מידת חולצה");
  assert.equal((await put({ fields: F })).s, 200); assert.equal((await call("GET", "form")).d.fields.cv.req, true);
});
test("a new candidate has no joining year, even if one is sent", async () => { const a = await apply(NEW({ joinYear: 2019 })); assert.equal(a.f.joinYear, 0); assert.equal((await setSt(a.id, "approved")).d.vol.since, (await all()).today); });

test("activities: who is assigned and when; a finished activity is on record for its members only", async () => {
  const mk = async (n) => (await call("POST", "admin/vols", { first: n, last: "פעיל", email: `${n}@act.example.com`, since: "2025-01-10" }, admin)).d.vol, [a1, a2] = [await mk("alef"), await mk("bet")];
  const A = (o) => call("POST", "admin/acts", { title: "כתיבת שאלות CTFL", cat: "בחינות והסמכה", item: "יצירת בחינות", planStart: "2026-10-01", planEnd: "2026-11-15", status: "planned", members: [a1.id, "no-such-id"], ...o }, admin);
  for (const [o, re] of [[{ title: " " }, /חסר שם/], [{ planEnd: "2026-09-01" }, /מוקדם/], [{ actStart: "אתמול" }, /לא תקין/], [{ status: "done", planStart: "", planEnd: "" }, /תאריך אחד/]]) assert.match((await A(o)).d.error, re);
  assert.equal((await call("POST", "admin/acts", { title: "x" })).s, 401);
  const act = (await A({})).d.act; assert.deepEqual(act.members, [a1.id]); assert.equal(act.by, "ניצן גולדנברג");
  const link = async (v) => new URL((await call("GET", `admin/vols/${v.id}/link`, null, admin)).d.link).searchParams.get("r"), pre = async (v) => (await call("GET", "renew?r=" + (await link(v)))).d;
  assert.deepEqual((await pre(a1)).logged, []); // planned: nothing on record yet
  const done = await call("PUT", "admin/acts/" + act.id, { ...act, status: "done", actStart: "2026-10-03", actEnd: "2026-11-20", hours: 12 }, admin); assert.equal(done.d.act.status, "done");
  assert.deepEqual((await pre(a1)).logged, [{ d: "2026-11-20", title: "כתיבת שאלות CTFL · יצירת בחינות", hours: 12, act: act.id }]); assert.deepEqual((await pre(a2)).logged, []);
  assert.equal((await all()).acts.length, 1); assert.equal((await call("DELETE", "admin/acts/" + act.id, null, admin)).s, 200); assert.equal((await call("PUT", "admin/acts/" + act.id, act, admin)).s, 404); assert.deepEqual((await pre(a1)).logged, []);
});

test("renewal by email: the personal link goes only to a member's address, the form opens with history and recorded activities, and each previous activity can carry a note", async () => {
  const v = (await call("POST", "admin/vols", { first: "נעמה", last: "שחר", email: "naama@example.com", phone: "0501231234", work: "חברה", role: "QA", since: "2024-03-01", until: "2027-01-31" }, admin)).d.vol;
  await call("POST", `admin/vols/${v.id}/events`, { type: "volunteered", title: "שיפוט בתחרות", d: (await all()).today, hours: 5 }, admin); await call("POST", `admin/vols/${v.id}/events`, { type: "volunteered", title: "ישן מדי", d: "2024-05-01" }, admin);
  await call("POST", "admin/acts", { title: "מיטאפ אוטומציה", status: "done", actEnd: "2026-06-10", members: [v.id] }, admin);
  assert.equal((await call("POST", "renew-link", { email: "x" })).s, 400);
  MAIL.sent.length = 0; assert.deepEqual((await call("POST", "renew-link", { email: "stranger@example.com" })).d, { mail: true }); assert.equal(MAIL.sent.length, 0);
  assert.deepEqual((await call("POST", "renew-link", { email: " Naama@Example.com " })).d, { mail: true }); assert.equal(MAIL.sent.length, 1); assert.equal(MAIL.sent[0].to[0].email, "naama@example.com");
  const r = MAIL.sent[0].htmlContent.match(/\?r=([\w.-]+)/)[1], pre = (await call("GET", "renew?r=" + r)).d;
  assert.equal(pre.since, "2024-03-01"); assert.equal(pre.until, "2027-01-31"); assert.deepEqual(pre.renewals, []); assert.deepEqual(pre.logged.map((x) => x.title), ["שיפוט בתחרות", "מיטאפ אוטומציה"]); assert.equal(pre.phone, "0501231234");
  const key = ENV.BREVO_API_KEY; delete ENV.BREVO_API_KEY; assert.deepEqual((await call("POST", "renew-link", { email: "naama@example.com" })).d, { mail: false }); ENV.BREVO_API_KEY = key;
  // through the link: no joining year is asked, the record is attached, notes are kept only for ticked activities
  const a = await apply(RENEW({ first: "נעמה", last: "שחר", email: "naama@example.com", joinYear: "", r, prevItcb: ["שיווק", "אקרדיטציה"], prevNotes: { "שיווק": "ניהלתי את עמוד הלינקדאין", "יצירת בחינות": "לא סומן" } }));
  assert.equal(a.volId, v.id); assert.equal(a.f.joinYear, 2024); assert.deepEqual(a.f.prevNotes, { "שיווק": "ניהלתי את עמוד הלינקדאין" }); assert.deepEqual(a.f.logged.map((x) => x.title), ["שיפוט בתחרות", "מיטאפ אוטומציה"]);
  const pr = await (await fetch(S.url + `/api/admin/apps/${a.id}/print`, { headers: { cookie: admin } })).text(); assert.match(pr, /שיווק: ניהלתי את עמוד הלינקדאין/); assert.match(pr, /פעילויות רשומות במערכת/); assert.match(pr, /מיטאפ אוטומציה/);
  assert.match((await call("POST", "apply", RENEW({ joinYear: "" }))).d.error, /שנת הצטרפות/); // by hand, without a link, the year is still asked
  const F = (await call("GET", "form")).d.fields; await call("PUT", "admin/config", { fields: { ...F, prevDetail: { ...F.prevDetail, req: true } } }, admin);
  assert.match((await call("POST", "apply", RENEW({ prevItcb: ["שיווק"] }))).d.error, /חסר פירוט: מה עשית ב"שיווק"/); await call("PUT", "admin/config", { fields: F }, admin);
  const v2 = (await setSt(a.id, "approved")).d.vol; assert.equal(v2.until, "2029-01-31"); assert.deepEqual((await call("GET", "renew?r=" + r)).d.renewals, [(await all()).today]);
});

test("personal area: invitation, choosing a password once, sign-in, profile; members and managers never cross", async () => {
  const v = (await call("POST", "admin/vols", { first: "אורי", last: "גבע", email: "uri@example.com", phone: "0507654321", since: "2026-06-01" }, admin)).d.vol, m = (mth, p, b, c) => call(mth, "m/" + p, b, c);
  await call("POST", `admin/vols/${v.id}/docs`, { file: { name: "תעודה.pdf", data: PDF }, cat: "תעודה" }, admin); const other = (await all()).vols.find((x) => x.docs.length && x.id !== v.id);
  assert.equal((await m("GET", "me")).s, 401); assert.equal((await m("POST", "login", { email: "uri@example.com", password: "whatever-123" })).s, 401);
  MAIL.sent.length = 0; const inv = await call("POST", `admin/vols/${v.id}/login-invite`, {}, admin); assert.equal(inv.s, 200); assert.equal(inv.d.sent, true); assert.equal(inv.d.login.set, false); assert.equal(MAIL.sent[0].to[0].email, "uri@example.com");
  const t = new URL(inv.d.link).searchParams.get("t"); assert.ok(MAIL.sent[0].htmlContent.includes(t)); assert.ok(inv.d.link.startsWith(S.url + "/me?t="));
  assert.match((await m("POST", "set", { t, password: "short" })).d.error, /10 תווים/); assert.equal((await m("POST", "set", { t: t.slice(0, -3) + "abc", password: "Member-Pass-1" })).s, 403);
  const set = await m("POST", "set", { t, password: "Member-Pass-1" }); assert.equal(set.s, 200); const mc = set.c; assert.match(mc, /^itcb_ab_m=/);
  assert.equal((await m("POST", "set", { t, password: "Another-Pass-2" })).s, 403); // the link worked once
  const me = (await m("GET", "me", null, mc)).d.me; assert.equal(me.first, "אורי"); assert.equal(me.since, "2026-06-01"); assert.equal(me.until, "2028-06-01"); assert.equal(me.health.color, "green"); assert.equal(me.docs.length, 1); assert.match(me.renewUrl, /^\/\?r=/); assert.equal(me.pending, null);
  assert.equal(JSON.stringify(me).includes("hash"), false); assert.equal(JSON.stringify(await all()).includes('"hash"'), false); assert.equal((await all()).logins[v.id].set, true);
  // a member's session opens nothing of the managers', and the other way round
  for (const p of ["admin/all", "admin/users", "me", "admin/vols/" + v.id + "/link"]) assert.equal((await call("GET", p, null, mc)).s, 401, p);
  assert.equal((await m("GET", "me", null, admin)).s, 401); assert.equal((await call("POST", "admin/acts", { title: "x" }, mc)).s, 401);
  assert.equal((await m("GET", "file/" + me.docs[0].id, null, mc)).d.toString(), "%PDF-1.4 test"); assert.equal((await m("GET", "file/" + other.docs.find((d) => !d.url).id, null, mc)).s, 404);
  assert.match((await m("PUT", "me", { phone: "12" }, mc)).d.error, /טלפון/); const up = await m("PUT", "me", { phone: "050-1112233", work: "מקום חדש", role: "", first: "האקר" }, mc); assert.equal(up.d.me.work, "מקום חדש"); assert.equal(up.d.me.first, "אורי");
  assert.match((await all()).vols.find((x) => x.id === v.id).events.at(-1).title, /עודכנו באזור האישי/);
  // sign-in with the chosen password; a renewal request shows as pending
  assert.equal((await m("POST", "login", { email: "uri@example.com", password: "wrong-pass-123" })).s, 401); const li = await m("POST", "login", { email: "URI@example.com", password: "Member-Pass-1" }); assert.equal(li.s, 200);
  await apply(RENEW({ first: "אורי", last: "גבע", email: "uri@example.com", r: me.renewUrl.slice(4) })); assert.deepEqual((await m("GET", "me", null, li.c)).d.me.pending.kind, "renew");
  // forgot password: a new one-time link by email; the new password ends the old session
  MAIL.sent.length = 0; assert.equal((await m("POST", "forgot", { email: "nobody@example.com" })).s, 200); assert.equal(MAIL.sent.length, 0); assert.equal((await m("POST", "forgot", { email: "uri@example.com" })).s, 200);
  const t2 = MAIL.sent[0].htmlContent.match(/me\?t=([\w.-]+)/)[1]; assert.notEqual(t2, t); const s2 = await m("POST", "set", { t: t2, password: "Member-Pass-2" }); assert.equal(s2.s, 200); assert.equal((await m("GET", "me", null, mc)).s, 401); assert.equal((await m("GET", "me", null, s2.c)).s, 200);
  // marked not active: signed out, cannot sign in, cannot be invited
  await call("POST", "admin/active", { active: (await all()).vols.filter((x) => !x.inactive && x.id !== v.id).map((x) => x.email || `${x.first} ${x.last}`) }, admin);
  assert.equal((await m("GET", "me", null, s2.c)).s, 401); assert.equal((await m("POST", "login", { email: "uri@example.com", password: "Member-Pass-2" })).s, 403); assert.equal((await call("POST", `admin/vols/${v.id}/login-invite`, {}, admin)).s, 409);
  const noMail = (await call("POST", "admin/vols", { first: "בלי", last: "דואל", since: "2026-01-01" }, admin)).d.vol; assert.equal((await call("POST", `admin/vols/${noMail.id}/login-invite`, {}, admin)).s, 400);
});

test("membership colour: green when active lately, blue then yellow with nothing on record, red near the end or after it", async () => {
  const { health, doneBy } = await import("./.build/rules.mjs"), H = { blue: 9, yellow: 15, red: 3 }, now = "2026-12-31";
  const V = (o) => ({ id: "v1", since: "2025-01-01", until: "2028-01-01", inactive: false, events: [], ...o }), vol = (d) => ({ type: "volunteered", d, title: "x" }), c = (v, acts = []) => health(v, doneBy(v, acts, now), H, now).color;
  assert.equal(c(V({ events: [vol("2026-10-01")] })), "green"); assert.equal(c(V({ events: [vol("2026-03-01")] })), "blue"); assert.equal(c(V({ events: [vol("2025-08-01")] })), "yellow");
  assert.equal(c(V({ since: "2026-11-01" })), "green"); assert.equal(c(V({})), "yellow"); assert.equal(c(V({ events: [{ type: "renewed", d: "2026-09-01", title: "" }] })), "green");
  assert.equal(c(V({ until: "2027-03-01", events: [vol("2026-12-01")] })), "red"); assert.equal(c(V({ until: "2026-12-01" })), "red"); assert.equal(c(V({ inactive: true })), "off");
  const act = (o) => ({ id: "a", title: "פעילות", cat: "", item: "", planStart: "", planEnd: "", actStart: "", actEnd: "", hours: 0, members: ["v1"], status: "done", notes: "", ...o });
  assert.equal(c(V({}), [act({ actEnd: "2026-11-01" })]), "green"); assert.equal(c(V({}), [act({ actEnd: "2026-11-01", members: ["other"] })]), "yellow"); assert.equal(c(V({}), [act({ planStart: "2026-11-01", status: "planned" })]), "yellow"); assert.equal(c(V({}), [act({ actEnd: "2027-02-01" })]), "yellow");
  assert.match(health(V({ events: [vol("2026-03-01")] }), [{ d: "2026-03-01", title: "x" }], H, now).text, /לפני 10 חודשים/);
});

test("AB meetings: details, summary, papers and attendance; attendance reaches the card data and the member's own area", async () => {
  const mk = async (n) => (await call("POST", "admin/vols", { first: n, last: "ישיבות", email: `${n}@meet.example.com`, since: "2025-01-10" }, admin)).d.vol, [v1, v2] = [await mk("gimel"), await mk("dalet")], now = (await all()).today;
  const M = (o) => call("POST", "admin/meets", { title: "ישיבת AB רבעון 4", d: now, time: "18:30", place: "Zoom", agenda: "סדר יום", ...o }, admin);
  for (const [o, re] of [[{ title: " " }, /חסר נושא/], [{ d: "מחר" }, /חסר תאריך/], [{ time: "25:00" }, /השעה/]]) assert.match((await M(o)).d.error, re);
  assert.equal((await call("POST", "admin/meets", { title: "x", d: now })).s, 401);
  const m = (await M({ att: { [v1.id]: "yes", [v2.id]: "maybe", "no-such-id": "yes" } })).d.meet; assert.deepEqual(m.att, { [v1.id]: "yes" }); assert.equal(m.by, "ניצן גולדנברג"); assert.deepEqual(m.docs, []);
  const up = await call("PUT", "admin/meets/" + m.id, { ...m, summary: "סיכום הישיבה", decisions: "לאשר תקציב", tasks: "להכין מצגת", att: { [v1.id]: "yes", [v2.id]: "excused" } }, admin); assert.equal(up.d.meet.summary, "סיכום הישיבה"); assert.equal(up.d.meet.att[v2.id], "excused");
  await M({ title: "ישיבה קודמת", d: "2026-09-01", att: { [v1.id]: "no", [v2.id]: "no" } }); await M({ title: "ישיבה ישנה", d: "2025-06-01", att: { [v1.id]: "no" } }); await M({ title: "ישיבה עתידית", d: "2030-01-01", att: { [v1.id]: "yes" } });
  const { attendance } = await import("./.build/rules.mjs"), ms = (await all()).meets; assert.equal(ms.length, 4);
  assert.deepEqual(attendance(v1.id, ms, now), { held: 2, came: 1, pct: 50 }); assert.deepEqual(attendance(v2.id, ms, now), { held: 2, came: 0, pct: 0 }); assert.deepEqual(attendance("nobody", ms, now), { held: 0, came: 0, pct: null });
  // papers: only a signed-in manager opens them; deleting removes the file
  const d = await call("POST", `admin/meets/${m.id}/docs`, { file: { name: "פרוטוקול.pdf", data: PDF }, note: "פרוטוקול" }, admin); assert.equal(d.d.meet.docs.length, 1); const fid = d.d.meet.docs[0].id; assert.equal(d.d.meet.summary, "סיכום הישיבה");
  assert.match((await call("POST", `admin/meets/${m.id}/docs`, { file: { name: "x.exe", data: PDF } }, admin)).d.error, /סוג הקובץ/);
  assert.equal((await call("GET", "admin/file/" + fid, null, admin)).d.toString(), "%PDF-1.4 test"); assert.equal((await call("GET", "admin/file/" + fid)).s, 401);
  // the member sees own attendance, never the summary or the papers
  const inv = await call("POST", `admin/vols/${v1.id}/login-invite`, {}, admin), mc = (await call("POST", "m/set", { t: new URL(inv.d.link).searchParams.get("t"), password: "Meeting-Pass-1" })).c, me = (await call("GET", "m/me", null, mc)).d.me;
  assert.deepEqual(me.attendance, { held: 2, came: 1, pct: 50 }); assert.deepEqual(me.meetings.map((x) => [x.title, x.att]), [["ישיבה עתידית", "yes"], ["ישיבת AB רבעון 4", "yes"], ["ישיבה קודמת", "no"], ["ישיבה ישנה", "no"]]); assert.equal(JSON.stringify(me).includes("סיכום הישיבה"), false);
  assert.equal((await call("GET", "m/file/" + fid, null, mc)).s, 404); assert.equal((await call("GET", "admin/file/" + fid, null, mc)).s, 401);
  assert.equal((await call("DELETE", `admin/meets/${m.id}/docs/${fid}`, null, admin)).d.meet.docs.length, 0); assert.equal((await call("GET", "admin/file/" + fid, null, admin)).s, 404);
  const d2 = (await call("POST", `admin/meets/${m.id}/docs`, { file: { name: "מצגת.pdf", data: PDF } }, admin)).d.meet.docs[0].id; assert.equal((await call("DELETE", "admin/meets/" + m.id, null, admin)).s, 200); assert.equal((await call("GET", "admin/file/" + d2, null, admin)).s, 404); assert.equal((await call("PUT", "admin/meets/" + m.id, m, admin)).s, 404);
  for (const x of (await all()).meets) await call("DELETE", "admin/meets/" + x.id, null, admin);
});

test("settings: membership term and colour thresholds", async () => {
  const put = (b) => call("PUT", "admin/config", b, admin); assert.equal((await call("GET", "form")).d.term, 2); assert.deepEqual((await all()).config.health, { blue: 9, yellow: 15, red: 3 });
  assert.equal((await put({ term: 7 })).s, 400); assert.equal((await put({ health: { blue: 10, yellow: 5, red: 3 } })).s, 400); assert.equal((await put({ health: { blue: 4, yellow: 8, red: 2 }, term: 1 })).s, 200);
  const v = (await call("POST", "admin/vols", { first: "שנה", last: "אחת", since: "2026-05-05" }, admin)).d.vol; assert.equal(v.until, "2027-05-05");
  assert.equal((await put({ health: { blue: 9, yellow: 15, red: 3 }, term: 2 })).s, 200);
});

test("requests from another site are refused", async () => { assert.equal((await call("POST", "apply", NEW(), null, { origin: "https://evil.example" })).s, 403); });
test("Google Forms history: one card per person with a line per year, merged by email or name, and a second import adds nothing", async () => {
  const R = (o) => ({ t: o.d + " 10:00", first: "רון", last: "שדה", work: "חברה", role: "QA", email: "ron@example.com", phone: "0500000000", kind: "renew", joinYear: "2015", prevItcb: ["שיווק"], wantItcb: ["אקרדיטציה"], commit: true, ...o });
  const rows = [R({ d: "2022-06-01" }), R({ d: "2025-03-05", email: "ron", joinYear: "לא זוכר, נראה לי 2014", first: "רון ", wantItcb: ["יצירת בחינות"] }),
    R({ d: "2023-05-31", first: "טל", last: "נוי", email: "tal@example.com", kind: "new", joinYear: "", hours: "שלוש שעות בשבוע", recommender: "ניצן", cv: "https://drive.google.com/open?id=abc", manifest: "javascript:alert(1)" }), R({ d: "", first: "בלי", last: "תאריך" })];
  const r = await call("POST", "admin/import-forms", { rows, rule: "old" }, admin); assert.equal(r.s, 200); assert.equal(r.d.added, 3); assert.equal(r.d.cards, 2); assert.equal(r.d.skipped.length, 1);
  const d = await all(), ron = d.vols.find((v) => v.last === "שדה"), tal = d.vols.find((v) => v.last === "נוי");
  assert.equal(ron.since, "2014-01-01"); assert.equal(ron.until, "2026-12-31"); assert.equal(ron.email, "ron@example.com"); assert.deepEqual(ron.wantItcb, ["יצירת בחינות"]); assert.deepEqual(ron.events.filter((e) => e.type === "renewed").map((e) => e.d), ["2022-06-01", "2025-03-05"]);
  assert.equal(tal.since, "2023-05-31"); assert.equal(tal.until, "2024-12-31"); assert.equal(tal.docs.length, 1); assert.equal(tal.docs[0].url, "https://drive.google.com/open?id=abc"); assert.equal(tal.hours, "שלוש שעות בשבוע");
  const apps = d.apps.filter((a) => a.volId === ron.id); assert.equal(apps.length, 2); assert.ok(apps.every((a) => a.st === "approved"));
  const again = await call("POST", "admin/import-forms", { rows, rule: "old" }, admin); assert.equal(again.d.added, 0); assert.equal((await all()).vols.filter((v) => v.last === "שדה").length, 1);
  const y = await call("POST", "admin/import-forms", { rows: [R({ d: "2026-02-10", first: "גל", last: "אור", email: "gal@example.com", kind: "new" })], rule: "year" }, admin); assert.equal((await all()).vols.find((v) => v.last === "אור").until, "2028-02-10"); assert.equal(y.d.cards, 1);
  assert.equal((await call("POST", "admin/import-forms", { rows, rule: "date" }, admin)).s, 400);
  const yr = +(await all()).today.slice(0, 4), f = await call("POST", "admin/import-forms", { rows: [R({ d: `${yr - 1}-03-05`, first: "נועה", last: "בר", email: "noa@example.com" }), R({ d: `${yr - 4}-06-01`, first: "עדי", last: "גל", email: "adi@example.com" })], rule: "date", until: `${yr + 1}-01-31` }, admin);
  assert.equal(f.d.expired, 1);
  const act = await call("POST", "admin/import-forms", { rows: [R({ d: `${yr - 1}-04-01`, first: "שיר", last: "לב", email: "shir@example.com" }), R({ d: `${yr - 1}-04-02`, first: "דן", last: "רז", email: "dan@example.com" }), R({ d: `${yr - 1}-04-03`, first: "מאי", last: "טל", email: "" })], rule: "date", until: `${yr + 1}-01-31`, active: [" SHIR@example.com", "מאי  טל"] }, admin);
  assert.equal(act.d.inactive, 1); const w = (await all()).vols; assert.equal(w.find((x) => x.last === "רז").inactive, true); assert.equal(w.find((x) => x.last === "לב").inactive, false); assert.equal(w.find((x) => x.first === "מאי").inactive, false);
  const v = (await all()).vols; assert.equal(v.find((x) => x.last === "בר").until, `${yr + 1}-01-31`); assert.equal(v.find((x) => x.last === "גל").until, `${yr - 3}-12-31`);
});
