// One request as a readable page: used for the export file, the print view and the body of the email.
import type { App, Fields } from "./store.mts";
import { FIELDS, heDate, type Labels } from "./rules.mts";

export const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const KIND = { new: "מועמדות ראשונה", renew: "חידוש חברות" } as const;
export const ST = { new: "חדשה", review: "בבדיקה", missing: "חסרים פרטים", approved: "אושרה", rejected: "נדחתה", cancelled: "בוטלה" } as const;
const many = (a: string[], other: string, label = "אחר") => [...a, ...(other ? [label + ": " + other] : [])].join("\n") || "—";

const DEF: Labels = Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, { label: d.label, req: d.req }]));
/** Question and answer pairs, in the order of the form, under the headings set in the settings. */
export function rows(a: App, L: Labels = DEF): [string, [string, string][]][] {
  const f: Fields = a.f, out: [string, [string, string][]][] = [], l = (k: string) => (L[k] ?? DEF[k]).label;
  out.push(["פרטים", [["שם", `${f.first} ${f.last}`], [l("work"), f.work], [l("role"), f.role], [l("email"), f.email], [l("phone"), f.phone], [l("kind"), KIND[a.kind]], [l("joinYear"), f.joinYear ? String(f.joinYear) : "—"]]]);
  const want: [string, string][] = [[l("wantItcb"), many(f.wantItcb, f.wantItcbOther)], [l("wantExtra"), many(f.wantExtra ?? [], "")]];
  if (a.kind === "new") {
    if (f.m1 || f.m2 || f.m3 || f.m4 || f.m5 || f.cert) out.push(["מניפסט מועמד לחברות בארגון ITCB – קבוצת AB", [...(["m1", "m2", "m3", "m4", "m5"] as const).map((k, i): [string, string] => [`${i + 1}. ${l(k)}`, f[k] || "—"]), ["6. " + l("cert"), f.cert === "yes" ? "כן: " + f.certWhich : f.cert === "no" ? "לא" : "—"]]]);
    out.push(["לחברים חדשים ב-AB", [[l("heard"), many(f.heard, f.heardOther)], [l("recommender"), f.recommender || "—"], [l("hours"), f.hours || "—"], ...want, [l("wantIstqb"), many(f.wantIstqb, f.wantIstqbOther)]]]);
  } else {
    out.push(["למחדשי חברות ב-AB", [[l("prevItcb"), many(f.prevItcb.map((x) => (f.prevNotes?.[x] ? `${x}: ${f.prevNotes[x]}` : x)), f.prevItcbOther)], ...(f.logged ? [["פעילויות רשומות במערכת (שנה אחרונה)", f.logged.map((x) => `${heDate(x.d)} · ${x.title}${x.hours ? ` (${x.hours} שעות)` : ""}`).join("\n") || "לא נרשמו"] as [string, string]] : []), [l("prevIstqb"), many(f.prevIstqb, f.prevIstqbOther)], ...want, [l("contribute"), f.contribute || "—"]]]);
  }
  if (f.x?.length) out.push(["שאלות נוספות", f.x.map((q): [string, string] => [q.label, (Array.isArray(q.v) ? q.v.join("\n") : q.v) || "—"])]);
  out.push(["התחייבות", [[l("commit"), f.commit ? "מאשר/ת" : "לא אושר"]]]);
  if (a.files.length) out.push(["קבצים מצורפים", a.files.map((x): [string, string] => [x.label, x.url ?? x.name])]);
  return out;
}

const CSS = "body{font:16px/1.55 Arial,Helvetica,sans-serif;color:#151936;margin:0;padding:24px;background:#fff}main{max-width:760px;margin:auto}img{height:54px}h1{font-size:24px;margin:14px 0 2px;color:#0010a8}h2{font-size:17px;margin:26px 0 6px;padding-bottom:5px;border-bottom:2px solid #ff5a2c}p.s{margin:0;color:#4a4f6e}dt{font-weight:700;margin-top:12px}dd{margin:2px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.n{background:#e8eafb;padding:12px 16px;border-radius:8px;white-space:pre-wrap;margin:16px 0}@media print{body{padding:0}h2{break-after:avoid}}";
export const REC = { yes: "ממליץ/ה לקבל", no: "לא ממליץ/ה לקבל", more: "נדרש בירור נוסף" } as const;
/** The approval steps, for the internal export and print view. Never part of an email. */
export function reviewHtml(a: App) {
  const r = a.review; if (!r || (!r.s1 && !r.recs.length && !r.when && !r.s3)) return "";
  return `<h2>תהליך האישור (פנימי)</h2><dl>` +
    (r.s1 ? `<dt>שלב 1 – משוב מנהל/ת הקבוצה (${E(r.s1.by)})</dt><dd>${E([REC[r.s1.rec as keyof typeof REC], r.s1.text].filter(Boolean).join("\n"))}</dd>` : "") +
    (r.when || r.recs.length ? `<dt>שלב 2 – ראיון בזום${r.when ? " (" + E(heDate(r.when.slice(0, 10))) + (r.when.slice(11) ? " " + E(r.when.slice(11)) : "") + ")" : ""}</dt><dd>${E(r.recs.map((x) => `${x.who}: ${x.text}`).join("\n") || "—")}</dd>` : "") +
    (r.s3 ? `<dt>שלב 3 – הצבעת ה-Executive Board (${E(r.s3.by)})</dt><dd>${E(r.s3.text)}</dd>` : "") + `</dl>`;
}
export function appBody(a: App, note = "", L?: Labels) {
  return `<h1>${E(a.f.first)} ${E(a.f.last)} – ${KIND[a.kind]}</h1><p class="s">${a.kind === "new" ? "טופס מועמדות ל-AB" : "טופס חידוש חברות ב-AB"} (Advisory Board) · הוגש ב-${E(heDate(a.created))} · סטטוס: ${ST[a.st]}</p>${note ? `<div class="n">${E(note)}</div>` : ""}` +
    rows(a, L).map(([h, r]) => `<h2>${E(h)}</h2><dl>${r.map(([q, v]) => `<dt>${E(q)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`).join("");
}
export const appPage = (a: App, o: { logo?: string; script?: boolean; note?: string; internal?: boolean; labels?: Labels } = {}) =>
  `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(a.f.first)} ${E(a.f.last)} – ${KIND[a.kind]}</title><style>${CSS}</style></head><body><main>${o.logo ? `<img src="${E(o.logo)}" alt="ITCB AB">` : ""}${appBody(a, o.note, o.labels)}${o.internal ? reviewHtml(a) : ""}</main>${o.script ? '<script src="/assets/print.js"></script>' : ""}</body></html>`;
/** Email body: the same content, right-to-left, with styles that mail apps keep. */
export const mailWrap = (inner: string) => `<div dir="rtl" style="font:16px/1.55 Arial,Helvetica,sans-serif;color:#151936;text-align:right;max-width:680px"><style>${CSS.replace(/body\{[^}]*\}/, "")}</style>${inner}<p style="color:#4a4f6e;font-size:13px;margin-top:28px;border-top:1px solid #e0e3ef;padding-top:10px">ITCB – קבוצת AB (Advisory Board)</p></div>`;
