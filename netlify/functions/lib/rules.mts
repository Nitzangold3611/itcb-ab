// The form's option lists and the checks on what a candidate sends.
import { get, put, type Fields } from "./store.mts";

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ITCB = ["שיווק", "יצירת בחינות", "יצירת שאלות לבחינה", "אקרדיטציה", "שמירה בבחינות", "כתיבת שאלות לבחינת ההסמכה באנגלית", "כתיבת שאלות לבחינת ההסמכה בעברית", "סקירה של שאלות לבחינת ההסמכה באנגלית", "סקירה של תרגום שאלות לבחינת ההסמכה", "שופט/ת בתחרות הבדיקות הישראלית ISTC", "עורך/ת תוכן במגזין \"עולם הבדיקות\"", "מוביל פעילויות מיטאפים/וובינרים בקהילת הבודקים TESTIL", "סדנאות הכנה לראיונות עבודה לבוגרי קורסים", "השתתפות בוועדת מעסיקים/סילבוסים של משרד התעסוקה", "הקלטה וקידום פודקאסטים", "הקלטה וקידום ערוץ הטיקטוק"];
const ISTQB = ["סילבוס לרמה בסיסית", "סילבוס לרמה מתקדמת", "מומחה - ניהול", "מומחה - אוטומציה", "שיווק", "תהליכים", "בחינות", "מילון מונחים", "ביקורת - אודיט"];
export const NO_ISTQB = "אין באפשרותי להתחייב כרגע על פעילות בארגון הבינלאומי";

export interface Cat { name: string; items: string[] }
export interface Config {
  intro: string; commit: string[]; hours: string[]; heard: string[];
  cats: Cat[]; // ITCB volunteering areas: a category opens its sub-categories. Used for both "previous" and "desired".
  prevItcb: string[]; wantItcb: string[]; // every sub-category, flat (worked out from cats)
  istqb: string[]; docCats: string[]; eb: string[]; // eb: Executive Board members, who vote on a request to join
  notify: string[]; open: boolean;
}
export const DEFAULTS: Config = {
  intro: "החברות ב-AB תקפה לשנה מיום ההצטרפות. בתום השנה יש למלא את הטופס מחדש ולהגישו למנהל קבוצת ה-AB של ITCB.",
  commit: ["להשתתף בפגישות AB (לפחות ב-50% מהפגישות בכל שנה)", "להיות פעיל בארגון – למשל: על ידי היענות לקריאות של חברי ה-EB לפעילויות ספציפיות או יוזמה של פעילויות נוספות (בכפוף לאישור ה-EB)"],
  hours: ["שעה בשבוע", "שעתיים בשבוע", "ארבע שעות בשבוע"],
  heard: ["פרסום", "מקום עבודה", "מכר", "קיבלתי הזמנה"],
  cats: [
    { name: "בחינות והסמכה", items: ["יצירת בחינות", "יצירת שאלות לבחינה", "שמירה בבחינות", "כתיבת שאלות לבחינת ההסמכה באנגלית", "כתיבת שאלות לבחינת ההסמכה בעברית", "סקירה של שאלות לבחינת ההסמכה באנגלית", "סקירה של תרגום שאלות לבחינת ההסמכה", "אקרדיטציה"] },
    { name: "תרגום", items: ["תרגום סילבוס הסמכה מאנגלית לעברית", "תרגום מבחני דוגמא מאנגלית לעברית", "תרגום מילון מונחים"] },
    { name: "קהילה ואירועים", items: ["שופט/ת בתחרות הבדיקות הישראלית ISTC", "מוביל פעילויות מיטאפים/וובינרים בקהילת הבודקים TESTIL", "סדנאות הכנה לראיונות עבודה לבוגרי קורסים"] },
    { name: "תוכן, מדיה ושיווק", items: ["שיווק", "עורך/ת תוכן במגזין \"עולם הבדיקות\"", "הקלטה וקידום פודקאסטים", "הקלטה וקידום ערוץ הטיקטוק"] },
    { name: "קשרי חוץ", items: ["השתתפות בוועדת מעסיקים/סילבוסים של משרד התעסוקה"] },
  ],
  prevItcb: [], wantItcb: [], istqb: ISTQB,
  docCats: ["קורות חיים", "מניפסט", "תעודה", "הסכם / התחייבות", "אחר"],
  notify: [], open: true, eb: [],
};
export const MANIFEST = ["רקע על המועמד/ת", "\"אני מאמין\" – עמדות על מקצוע הבדיקות בארץ ובעולם", "דברים שהיית מעוניינ/ת לשפר ביחס למקצוע ו/או ITCB", "מדוע אהיה המועמד/ת המתאימ/ה לתפקיד?", "מה הן תוכניותיי בארגון במידה ואתקבל?"];

export async function config(): Promise<Config> {
  const saved = (await get<Partial<Config>>("config/form")) ?? {}, c: Config = { ...DEFAULTS, ...saved };
  if (!saved.cats) { // lists that were edited before categories existed: nothing is lost, the additions get a category of their own
    const known = new Set(c.cats.flatMap((x) => x.items)), more = [...new Set([...(saved.wantItcb ?? []), ...(saved.prevItcb ?? [])])].filter((x) => !known.has(x));
    if (more.length) c.cats = [...c.cats, { name: "פעילויות נוספות", items: more }];
  }
  c.wantItcb = c.prevItcb = [...new Set(c.cats.flatMap((x) => x.items))];
  return c;
}
void ITCB;
const lines = (v: unknown, max: number, len = 120) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x ?? "").trim().slice(0, len)).filter(Boolean))].slice(0, max) : null);
export async function saveConfig(b: any): Promise<string | null> {
  const c = await config(), next: Config = { ...c };
  if (b.cats !== undefined) {
    const cats: Cat[] = (Array.isArray(b.cats) ? b.cats : []).map((x: any) => ({ name: String(x?.name ?? "").trim().slice(0, 80), items: lines(x?.items, 30) ?? [] })).filter((x: Cat) => x.name).slice(0, 20);
    if (!cats.length) return "צריך לפחות קטגוריה אחת של תחומי התנדבות";
    const empty = cats.find((x) => !x.items.length); if (empty) return `בקטגוריה "${empty.name}" אין תת-קטגוריות`;
    if (new Set(cats.map((x) => x.name)).size !== cats.length) return "יש שתי קטגוריות עם אותו שם";
    next.cats = cats;
  }
  for (const k of ["commit", "hours", "heard", "istqb", "docCats"] as const) { if (b[k] === undefined) continue; const l = lines(b[k], 40, k === "commit" ? 300 : 120); if (!l || !l.length) return "רשימה לא יכולה להיות ריקה"; next[k] = l; }
  if (b.notify !== undefined) { const l = lines(b.notify, 10); if (!l || l.some((e) => !EMAIL.test(e))) return "אחת מכתובות המייל להתראות לא תקינה"; next.notify = l.map((e) => e.toLowerCase()); }
  if (b.eb !== undefined) { const l = lines(b.eb, 30, 60); if (!l) return "רשימת חברי ה-EB לא תקינה"; next.eb = l; }
  if (b.intro !== undefined) next.intro = String(b.intro).trim().slice(0, 1000);
  if (b.open !== undefined) next.open = !!b.open;
  const { wantItcb, prevItcb, ...keep } = next; await put("config/form", keep); return null;
}

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max) : "");
const picks = (v: unknown, allowed: string[]) => (Array.isArray(v) ? allowed.filter((x) => v.includes(x)) : []);
/** Returns the cleaned answers, or a message that says what is missing. */
export function appFields(b: any, kind: "new" | "renew", c: Config): Fields | string {
  const f: Fields = {
    first: txt(b.first, 40), last: txt(b.last, 40), work: txt(b.work, 80), role: txt(b.role, 80), email: txt(b.email, 120).toLowerCase(), phone: txt(b.phone, 20), joinYear: Number(b.joinYear),
    prevItcb: [], prevItcbOther: "", prevIstqb: [], prevIstqbOther: "", contribute: "",
    m1: "", m2: "", m3: "", m4: "", m5: "", cert: "", certWhich: "", heard: [], heardOther: "", recommender: "", hours: "",
    wantItcb: picks(b.wantItcb, c.wantItcb), wantItcbOther: txt(b.wantItcbOther, 300), wantIstqb: [], wantIstqbOther: "", commit: b.commit === true,
  };
  const need = (v: string, what: string) => (v ? null : `חסר: ${what}`);
  const year = new Date().getFullYear();
  let e = need(f.first, "שם פרטי") ?? need(f.last, "שם משפחה") ?? need(f.work, "מקום עבודה נוכחי") ?? need(f.role, "תפקיד") ?? need(f.phone, "טלפון נייד");
  if (e) return e;
  if (!EMAIL.test(f.email)) return "כתובת הדוא\"ל לא תקינה";
  if (!/^[\d+\-() ]{9,20}$/.test(f.phone)) return "מספר הטלפון לא תקין";
  if (!Number.isInteger(f.joinYear) || f.joinYear < 2004 || f.joinYear > year + 1) return "צריך לבחור שנת הצטרפות ל-AB";
  if (kind === "renew") {
    f.prevItcb = picks(b.prevItcb, c.prevItcb); f.prevItcbOther = txt(b.prevItcbOther, 300);
    f.prevIstqb = picks(b.prevIstqb, c.istqb); f.prevIstqbOther = txt(b.prevIstqbOther, 300); f.contribute = txt(b.contribute, 2000);
    if (!f.prevItcb.length && !f.prevItcbOther) return "צריך לסמן לפחות פעילות קודמת אחת ב-ITCB, או לכתוב ב\"אחר\"";
    if (!f.prevIstqb.length && !f.prevIstqbOther) return "צריך לסמן לפחות פעילות קודמת אחת ב-ISTQB, או לכתוב ב\"אחר\"";
  } else {
    for (const k of ["m1", "m2", "m3", "m4", "m5"] as const) { f[k] = txt(b[k], 4000); if (!f[k]) return `חסרה תשובה במניפסט: ${MANIFEST[+k[1] - 1]}`; }
    f.cert = b.cert === "yes" ? "yes" : b.cert === "no" ? "no" : ""; f.certWhich = f.cert === "yes" ? txt(b.certWhich, 200) : "";
    if (!f.cert) return "צריך לענות אם יש לך תעודת הסמכה של ISTQB";
    if (f.cert === "yes" && !f.certWhich) return "צריך לכתוב איזו תעודת הסמכה של ISTQB יש לך";
    f.heard = picks(b.heard, c.heard); f.heardOther = txt(b.heardOther, 200); f.recommender = txt(b.recommender, 80); f.hours = c.hours.includes(b.hours) ? b.hours : "";
    f.wantIstqb = picks(b.wantIstqb, [...c.istqb, NO_ISTQB]); f.wantIstqbOther = txt(b.wantIstqbOther, 300);
    if (!f.heard.length && !f.heardOther) return "צריך לסמן מהיכן שמעת על ITCB";
    e = need(f.recommender, "שם הממליץ") ?? need(f.hours, "השקעת זמן שבועית"); if (e) return e;
    if (!f.wantIstqb.length && !f.wantIstqbOther) return "צריך לסמן פעילות רצויה ב-ISTQB, או לסמן שאין באפשרותך להתחייב כרגע";
  }
  if (!f.wantItcb.length) return "צריך לבחור לפחות תחום התנדבות אחד ב-ITCB: קטגוריה, ובתוכה תת-קטגוריה";
  if (!f.commit) return "צריך לאשר את ההתחייבות";
  return f;
}

// ---- files: PDF, Word and pictures, up to 4MB each
const KINDS: Record<string, string> = { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain" };
export const MAX_FILE = 4 * 1024 * 1024;
export function readFile(v: any, only?: string[]): { name: string; type: string; bytes: Uint8Array } | string {
  const name = txt(v?.name, 120).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_"), ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!name || !Object.hasOwn(KINDS, ext) || (only && !only.includes(ext))) return `סוג הקובץ לא נתמך. אפשר לצרף ${only ? only.join(", ").toUpperCase() : "PDF, Word, Excel, תמונה או טקסט"}`;
  if (typeof v.data !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(v.data)) return "הקובץ לא תקין";
  const bytes = new Uint8Array(Buffer.from(v.data, "base64"));
  if (!bytes.length) return "הקובץ ריק";
  if (bytes.length > MAX_FILE) return "הקובץ גדול מדי. הגודל המרבי הוא 4MB";
  return { name, type: KINDS[ext], bytes };
}

// ---- dates
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
export const plusYear = (d: string) => { const x = new Date(d + "T00:00:00Z"); x.setUTCFullYear(x.getUTCFullYear() + 1); return x.toISOString().slice(0, 10); };
export const heDate = (d: string | number) => (typeof d === "number" ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }).format(d) : d.split("-").reverse().join("."));
