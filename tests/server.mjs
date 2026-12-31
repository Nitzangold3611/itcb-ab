// Local site: public/ + the real API + a real (local) Netlify Blobs server. Nothing here touches Netlify or sends real email.
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
export const ENV = { ADMIN_EMAIL: "admin@test.local", ADMIN_PASSWORD: "First-Pass-123", ADMIN_NAME: "ניצן גולדנברג" };
// Stand-in for the mail service: records every message.
export const MAIL = { sent: [], fail: false };
const mailSrv = http.createServer(async (q, r) => { let b = ""; for await (const x of q) b += x; if (MAIL.fail) { r.writeHead(500); return r.end("{}"); } MAIL.sent.push(JSON.parse(b)); r.writeHead(201); r.end("{}"); });
export async function start(port = 0, mail = true) {
  await new Promise((k) => mailSrv.listen(0, k));
  if (mail) Object.assign(ENV, { BREVO_API_KEY: "test", BREVO_API: `http://localhost:${mailSrv.address().port}` });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blobs-")), token = "local";
  const blobs = new BlobsServer({ directory: dir, token, port: 0 }); const { port: bp } = await blobs.start();
  const edgeURL = `http://localhost:${bp}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL, uncachedEdgeURL: edgeURL, token, siteID: "test" })).toString("base64");
  globalThis.Netlify = { env: { get: (k) => (k in ENV ? ENV[k] : process.env[k]) } };
  const { default: handler } = await import("./.build/handler.mjs"), store = await import("./.build/store.mjs");
  // The tests use a fixed set of categories, so they do not depend on the real lists.
  store.useContext("production"); if (!process.env.REAL_LISTS) await store.put("config/form", { extras: ["שופט/ת בתחרות", "עריכה במגזין"], cats: [
    { name: "בחינות והסמכה", items: ["יצירת בחינות", "יצירת שאלות לבחינה", "שמירה בבחינות", "כתיבת שאלות לבחינת ההסמכה באנגלית", "כתיבת שאלות לבחינת ההסמכה בעברית", "סקירה של שאלות לבחינת ההסמכה באנגלית", "סקירה של תרגום שאלות לבחינת ההסמכה", "אקרדיטציה"] },
    { name: "תרגום", items: ["תרגום סילבוס הסמכה מאנגלית לעברית", "תרגום מבחני דוגמא מאנגלית לעברית", "תרגום מילון מונחים"] },
    { name: "קהילה ואירועים", items: ["שופט/ת בתחרות הבדיקות הישראלית ISTC", "מוביל פעילויות מיטאפים/וובינרים בקהילת הבודקים TESTIL", "סדנאות הכנה לראיונות עבודה לבוגרי קורסים"] },
    { name: "תוכן, מדיה ושיווק", items: ["שיווק", "עורך/ת תוכן במגזין \"עולם הבדיקות\"", "הקלטה וקידום פודקאסטים", "הקלטה וקידום ערוץ הטיקטוק"] },
    { name: "קשרי חוץ", items: ["השתתפות בוועדת מעסיקים/סילבוסים של משרד התעסוקה"] }] });
  const pub = path.resolve("public"), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
  const csp = fs.readFileSync("netlify.toml", "utf8").match(/Content-Security-Policy = "(.*)"/)[1];
  const srv = http.createServer(async (q, r) => {
    if (q.url === "/__mail") return r.end(JSON.stringify(MAIL.sent)); // tests only
    if (q.url.startsWith("/api/")) {
      const c = []; for await (const x of q) c.push(x);
      const a = await handler(new Request("http://" + q.headers.host + q.url, { method: q.method, headers: q.headers, body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(c) }), { ip: q.headers["x-test-ip"] || "127.0.0.1", deploy: { context: "production" } });
      r.writeHead(a.status, Object.fromEntries(a.headers)); return r.end(Buffer.from(await a.arrayBuffer()));
    }
    let f = q.url.split("?")[0]; f = path.join(pub, f === "/" ? "index.html" : f === "/admin" ? "admin.html" : f === "/me" ? "me.html" : f);
    if (!f.startsWith(pub) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": (T[path.extname(f)] || "application/octet-stream") + ";charset=utf-8", "content-security-policy": csp }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((k) => srv.listen(port, k));
  return { url: `http://localhost:${srv.address().port}`, store, stop: async () => { srv.closeAllConnections(); srv.close(); mailSrv.close(); await blobs.stop(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
if (process.argv[1]?.endsWith("server.mjs")) start(Number(process.argv[2] || 8898)).then((s) => console.log(s.url));
