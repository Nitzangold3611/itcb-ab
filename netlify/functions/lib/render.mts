// One request as a readable page: used for the export file, the print view and the body of the email.
import type { App, Fields, Review } from "./store.mts";
import { MANIFEST, heDate } from "./rules.mts";

export const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const KIND = { new: "מועמדות ראשונה", renew: "חידוש חברות" } as const;
export const ST = { new: "חדשה", review: "בבדיקה", missing: "חסרים פרטים", approved: "אושרה", rejected: "נדחתה", cancelled: "בוטלה" } as const;
const many = (a: string[], other: string, label = "אחר") => [...a, ...(other ? [label + ": " + other] : [])].join("\n") || "—";

/** Question and answer pairs, in the order of the form. */
export function rows(a: App): [string, [string, string][]][] {
  const f: Fields = a.f, out: [string, [string, string][]][] = [];
  out.push(["פרטים", [["שם", `${f.first} ${f.last}`], ["מקום עבודה נוכחי", f.work], ["תפקיד", f.role], ["דוא\"ל", f.email], ["טלפון נייד", f.phone], ["מועמדות AB", KIND[a.kind]], ["שנת הצטרפות ל-AB", String(f.joinYear)]]]);
  if (a.kind === "new") {
    if (f.m1 || f.cert) out.push(["מניפסט מועמד לחברות בארגון ITCB – קבוצת AB", [...MANIFEST.map((q, i): [string, string] => [`${i + 1}. ${q}`, f[("m" + (i + 1)) as "m1"]]), ["6. האם יש לך תעודת הסמכה של ISTQB?", f.cert === "yes" ? "כן: " + f.certWhich : "לא"]]]);
    out.push(["לחברים חדשים ב-AB", [["מהיכן שמעת על ITCB", many(f.heard, f.heardOther)], ["שם ממליץ החבר/ה ב-AB או ב-EB", f.recommender], ["השקעת זמן שבועית לפעילות הארגון", f.hours], ["תחומי התנדבות רצויים ב-ITCB", many(f.wantItcb, f.wantItcbOther, "פעילויות אקסטרה")], ["פעילויות רצויות ב-ISTQB", many(f.wantIstqb, f.wantIstqbOther)]]]);
  } else {
    out.push(["למחדשי חברות ב-AB", [["פעילויות קודמות ב-ITCB (מתקופת חידוש החברות האחרונה)", many(f.prevItcb, f.prevItcbOther)], ["פעילויות קודמות ב-ISTQB (מתקופת חידוש החברות האחרונה)", many(f.prevIstqb, f.prevIstqbOther)], ["תחומי התנדבות רצויים ב-ITCB", many(f.wantItcb, f.wantItcbOther, "פעילויות אקסטרה")], ["היכן לדעתך תוכל/י לתרום בארגון ITCB", f.contribute || "—"]]]);
  }
  out.push(["התחייבות", [["בתקופת חברותי, אני מתחייב/ת", f.commit ? "מאשר/ת" : "לא אושר"]]]);
  if (a.files.length) out.push(["קבצים מצורפים", a.files.map((x): [string, string] => [x.label, x.url ?? x.name])]);
  return out;
}

const CSS = "body{font:16px/1.55 Arial,Helvetica,sans-serif;color:#151936;margin:0;padding:24px;background:#fff}main{max-width:760px;margin:auto}img{height:54px}h1{font-size:24px;margin:14px 0 2px;color:#0010a8}h2{font-size:17px;margin:26px 0 6px;padding-bottom:5px;border-bottom:2px solid #ff5a2c}p.s{margin:0;color:#4a4f6e}dt{font-weight:700;margin-top:12px}dd{margin:2px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.n{background:#e8eafb;padding:12px 16px;border-radius:8px;white-space:pre-wrap;margin:16px 0}@media print{body{padding:0}h2{break-after:avoid}}";
export const REC = { yes: "ממליץ/ה לקבל", no: "לא ממליץ/ה לקבל", more: "נדרש בירור נוסף" } as const;
export const tally = (r: Review | undefined, eb: string[]) => { const names = [...new Set([...eb, ...Object.keys(r?.votes ?? {})])], yes = names.filter((n) => r?.votes[n] === "yes").length, no = names.filter((n) => r?.votes[n] === "no").length; return { names, yes, no, wait: names.length - yes - no }; };
/** The approval steps, for the internal export and print view. Never part of an email. */
export function reviewHtml(a: App, eb: string[]) {
  const r = a.review; if (!r || (!r.s1 && !r.recs.length && !Object.keys(r.votes).length)) return "";
  const t = tally(r, eb);
  return `<h2>תהליך האישור (פנימי)</h2><dl>` +
    (r.s1 ? `<dt>שלב 1 – משוב מנהל/ת הקבוצה (${E(r.s1.by)})</dt><dd>${E([REC[r.s1.rec as keyof typeof REC], r.s1.text].filter(Boolean).join("\n"))}</dd>` : "") +
    (r.when || r.recs.length ? `<dt>שלב 2 – ראיון בזום${r.when ? " (" + E(heDate(r.when.slice(0, 10))) + (r.when.slice(11) ? " " + E(r.when.slice(11)) : "") + ")" : ""}</dt><dd>${E(r.recs.map((x) => `${x.who}: ${x.text}`).join("\n") || "—")}</dd>` : "") +
    (t.yes + t.no ? `<dt>שלב 3 – הצבעת ה-Executive Board: ${t.yes} אישרו, ${t.no} לא אישרו${t.wait ? `, ${t.wait} טרם הצביעו` : ""}</dt><dd>${E(t.names.map((n) => `${n}: ${r.votes[n] === "yes" ? "אישר/ה" : r.votes[n] === "no" ? "לא אישר/ה" : "טרם הצביע/ה"}`).join("\n"))}</dd>` : "") + `</dl>`;
}
export function appBody(a: App, note = "") {
  return `<h1>${E(a.f.first)} ${E(a.f.last)} – ${KIND[a.kind]}</h1><p class="s">טופס מועמדות ל-AB (Advisory Board) · הוגש ב-${E(heDate(a.created))} · סטטוס: ${ST[a.st]}</p>${note ? `<div class="n">${E(note)}</div>` : ""}` +
    rows(a).map(([h, r]) => `<h2>${E(h)}</h2><dl>${r.map(([q, v]) => `<dt>${E(q)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`).join("");
}
export const appPage = (a: App, o: { logo?: string; script?: boolean; note?: string; eb?: string[] } = {}) =>
  `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(a.f.first)} ${E(a.f.last)} – ${KIND[a.kind]}</title><style>${CSS}</style></head><body><main>${o.logo ? `<img src="${E(o.logo)}" alt="ITCB AB">` : ""}${appBody(a, o.note)}${o.eb ? reviewHtml(a, o.eb) : ""}</main>${o.script ? '<script src="/assets/print.js"></script>' : ""}</body></html>`;
/** Email body: the same content, right-to-left, with styles that mail apps keep. */
export const mailWrap = (inner: string) => `<div dir="rtl" style="font:16px/1.55 Arial,Helvetica,sans-serif;color:#151936;text-align:right;max-width:680px"><style>${CSS.replace(/body\{[^}]*\}/, "")}</style>${inner}<p style="color:#4a4f6e;font-size:13px;margin-top:28px;border-top:1px solid #e0e3ef;padding-top:10px">ITCB – קבוצת AB (Advisory Board)</p></div>`;
