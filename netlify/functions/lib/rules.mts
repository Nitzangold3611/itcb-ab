// The form's option lists and the checks on what a candidate sends.
import { get, put, type Fields, type Vol, type Act } from "./store.mts";

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ITCB = ["שיווק", "יצירת בחינות", "יצירת שאלות לבחינה", "אקרדיטציה", "שמירה בבחינות", "כתיבת שאלות לבחינת ההסמכה באנגלית", "כתיבת שאלות לבחינת ההסמכה בעברית", "סקירה של שאלות לבחינת ההסמכה באנגלית", "סקירה של תרגום שאלות לבחינת ההסמכה", "שופט/ת בתחרות הבדיקות הישראלית ISTC", "עורך/ת תוכן במגזין \"עולם הבדיקות\"", "מוביל פעילויות מיטאפים/וובינרים בקהילת הבודקים TESTIL", "סדנאות הכנה לראיונות עבודה לבוגרי קורסים", "השתתפות בוועדת מעסיקים/סילבוסים של משרד התעסוקה", "הקלטה וקידום פודקאסטים", "הקלטה וקידום ערוץ הטיקטוק"];
const ISTQB = ["סילבוס לרמה בסיסית", "סילבוס לרמה מתקדמת", "מומחה - ניהול", "מומחה - אוטומציה", "שיווק", "תהליכים", "בחינות", "מילון מונחים", "ביקורת - אודיט"];
export const NO_ISTQB = "אין באפשרותי להתחייב כרגע על פעילות בארגון הבינלאומי";

export interface Cat { name: string; items: string[] }
export interface Config {
  intro: string; commit: string[]; hours: string[]; heard: string[];
  cats: Cat[]; // ITCB volunteering areas: a category opens its sub-categories. Used for both "previous" and "desired".
  extras: string[]; // optional extra activities, a list to tick
  prevItcb: string[]; wantItcb: string[]; // every sub-category, flat (worked out from cats; "previous" also allows the extras)
  istqb: string[]; docCats: string[];
  fields: Labels; // heading and must/optional of every question, after the manager's changes
  custom: Custom[];
  term: number; // length of a membership, in years
  health: { blue: number; yellow: number; red: number }; // months without activity for blue / yellow, and months before the end of membership for red
  notify: string[]; open: boolean;
}
export const DEFAULTS: Config = {
  intro: "החברות ב-AB תקפה לשנתיים מיום ההצטרפות. בתום התקופה יש למלא את טופס החידוש ולהגישו למנהל קבוצת ה-AB של ITCB.",
  commit: ["להשתתף בפגישות AB (לפחות ב-50% מהפגישות בכל שנה)", "להיות פעיל בארגון – למשל: על ידי היענות לקריאות של חברי ה-EB לפעילויות ספציפיות או יוזמה של פעילויות נוספות (בכפוף לאישור ה-EB)"],
  hours: ["שעה בשבוע", "שעתיים בשבוע", "ארבע שעות בשבוע"],
  heard: ["פרסום", "מקום עבודה", "מכר", "קיבלתי הזמנה"],
  // The areas and their wording are the manager's own list, as he entered it on the site (30.12.2026), grouped into categories.
  cats: [
    { name: "הסמכה ואקרדיטציה", items: ["קידום בחינות הסמכה בחברות הייטק", "חבר/ה בצוות אקרדיטציה לחומרי לימוד", "שמירה בבחינות (לא למדריכים)"] },
    { name: "בחינות ההסמכה", items: ["כתיבת שאלות לבחינות ההסמכה באנגלית", "כתיבת שאלות לבחינות ההסמכה בעברית", "סקירה של שאלות לבחינות ההסמכה באנגלית", "סקירה של שאלות לבחינות ההסמכה בעברית", "תרגום של שאלות לבחינות הסמכה לעברית", "סקירה של תרגום שאלות לבחינות ההסמכה בעברית"] },
    { name: "בחינות דוגמא", items: ["כתיבת שאלות לבחינות דוגמא להסמכה באנגלית", "כתיבת שאלות לבחינות דוגמא להסמכה בעברית", "סקירה של שאלות לבחינות דוגמא להסמכה באנגלית", "סקירה של שאלות לבחינות דוגמא להסמכה בעברית", "תרגום של שאלות לבחינות דוגמא להסמכה לעברית", "סקירה של תרגום שאלות לבחינות דוגמא להסמכה בעברית"] },
    { name: "סילבוסים", items: ["תרגום סילבוסים לעברית", "סקירת סילבוסים באנגלית (עבור ISTQB)", "סקירת סילבוסים בעברית"] },
    { name: "מילון מונחים", items: ["תרגום מילון מונחים לעברית", "סקירת תרגום למילון מונחים לעברית"] },
    { name: "תחרויות", items: ["חבר בצוות תחרות בדיקות - ISTC", "חבר בצוות תחרות בדיקות אוטומציה - ITAC"] },
  ],
  // Optional activities: a list to tick, never required. The first line is the manager's own note, kept as he asked until he removes it.
  extras: ["אקסטרא (כבונוס ולא כשדה חובה)", "שופט בתחרות הבדיקות -sutc", "שופט בתחרות בדיקות האוטומציה itac", "עורך במגזין ״עולם הבדיקות", "חבר בצוות הפודקאסט (מראיין, עורך פרק)"],
  prevItcb: [], wantItcb: [], istqb: ISTQB,
  docCats: ["קורות חיים", "מניפסט", "תעודה", "הסכם / התחייבות", "אחר"],
  notify: [], open: true, fields: {}, custom: [], term: 2, health: { blue: 9, yellow: 15, red: 3 },
};
export const MANIFEST = ["רקע על המועמד/ת", "\"אני מאמין\" – עמדות על מקצוע הבדיקות בארץ ובעולם", "דברים שהיית מעוניינ/ת לשפר ביחס למקצוע ו/או ITCB", "מדוע אהיה המועמד/ת המתאימ/ה לתפקיד?", "מה הן תוכניותיי בארגון במידה ואתקבל?"];

// Every question of the form: its default heading, whether it must be answered, and who sees it.
// The manager can change the heading and the must/optional flag in the settings. "lock": the system cannot work without it.
export interface FieldDef { label: string; req: boolean; lock?: boolean; who: "all" | "new" | "renew" }
export const FIELDS: Record<string, FieldDef> = {
  first: { label: "שם פרטי", req: true, lock: true, who: "all" }, last: { label: "שם משפחה", req: true, lock: true, who: "all" },
  work: { label: "מקום עבודה נוכחי", req: true, who: "all" }, role: { label: "תפקיד", req: true, who: "all" },
  email: { label: "כתובת דוא\"ל", req: true, lock: true, who: "all" }, phone: { label: "טלפון נייד", req: true, who: "all" },
  kind: { label: "סוג הבקשה", req: true, lock: true, who: "all" }, joinYear: { label: "שנת הצטרפות ל-AB", req: true, who: "all" },
  m1: { label: MANIFEST[0], req: true, who: "new" }, m2: { label: MANIFEST[1], req: true, who: "new" }, m3: { label: MANIFEST[2], req: true, who: "new" }, m4: { label: MANIFEST[3], req: true, who: "new" }, m5: { label: MANIFEST[4], req: true, who: "new" },
  cert: { label: "האם יש לך תעודת הסמכה של ISTQB?", req: true, who: "new" },
  heard: { label: "מהיכן שמעת על ITCB", req: true, who: "new" }, recommender: { label: "שם ממליץ החבר/ה ב-AB או ב-EB", req: true, who: "new" },
  hours: { label: "השקעת זמן שבועית לפעילות הארגון", req: true, who: "new" }, cv: { label: "נא לצרף קובץ קו\"ח (בפורמט PDF או WORD)", req: true, who: "new" },
  prevItcb: { label: "פעילויות קודמות ב-ITCB (מתקופת חידוש החברות האחרונה)", req: true, who: "renew" }, prevIstqb: { label: "פעילויות קודמות ב-ISTQB (מתקופת חידוש החברות האחרונה)", req: true, who: "renew" },
  wantItcb: { label: "תחומי התנדבות רצויים מבחינתך ב-ITCB", req: true, who: "all" }, wantExtra: { label: "פעילויות אקסטרה", req: false, who: "all" },
  prevDetail: { label: "מה עשית בתחום הזה?", req: false, who: "renew" },
  wantIstqb: { label: "פעילויות רצויות מבחינתך ב-ISTQB", req: true, who: "new" }, contribute: { label: "היכן לדעתך תוכל/י לתרום בארגון ITCB", req: false, who: "renew" },
  commit: { label: "בתקופת חברותי, אני מתחייב/ת:", req: true, who: "all" },
};
export type Labels = Record<string, { label: string; req: boolean; off?: boolean }>; // off: removed from the form by the manager (can be put back)
/** A question the manager added in the settings. */
export interface Custom { id: string; label: string; type: "text" | "long" | "select" | "multi"; options: string[]; req: boolean; who: "all" | "new" | "renew" }

const OLD_INTRO = "החברות ב-AB תקפה לשנה מיום ההצטרפות. בתום השנה יש למלא את הטופס מחדש ולהגישו למנהל קבוצת ה-AB של ITCB.";
let TERM = 2;
export async function config(): Promise<Config> {
  // The flat activity lists that were saved before categories existed are not used any more: their content is in the default categories above.
  const c: Config = { ...DEFAULTS, ...((await get<Partial<Config>>("config/form")) ?? {}) };
  if (c.intro === OLD_INTRO) c.intro = DEFAULTS.intro; // the opening text from when membership was for one year
  TERM = c.term;
  const saved = c.fields ?? {}; c.fields = {};
  for (const [k, d] of Object.entries(FIELDS)) { const off = !d.lock && !!saved[k]?.off; c.fields[k] = { label: saved[k]?.label || d.label, req: d.lock ? true : off ? false : saved[k]?.req ?? d.req, off }; }
  c.wantItcb = [...new Set(c.cats.flatMap((x) => x.items))]; c.prevItcb = [...new Set([...c.wantItcb, ...c.extras])];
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
  if (b.fields !== undefined) {
    if (!b.fields || typeof b.fields !== "object") return "הגדרות השדות לא תקינות";
    const f: Labels = {};
    for (const [k, d] of Object.entries(FIELDS)) { const x = b.fields[k] ?? c.fields[k], label = String(x?.label ?? "").trim().slice(0, 300); if (!label) return `לשדה "${d.label}" חסרה כותרת`; f[k] = { label, req: d.lock ? true : !!x.req, off: d.lock ? false : !!x.off }; }
    next.fields = f;
  }
  if (b.term !== undefined) { const t = Number(b.term); if (![1, 2, 3, 4, 5].includes(t)) return "תקופת החברות צריכה להיות בין שנה לחמש שנים"; next.term = t; }
  if (b.health !== undefined) {
    const h = { blue: Number(b.health?.blue), yellow: Number(b.health?.yellow), red: Number(b.health?.red) };
    if (![h.blue, h.yellow, h.red].every((n) => Number.isFinite(n) && n >= 0 && n <= 36) || h.yellow < h.blue) return "ספי הצבעים לא תקינים: מספרי חודשים בין 0 ל-36, והצהוב לא קטן מהכחול";
    next.health = h;
  }
  if (b.custom !== undefined) {
    if (!Array.isArray(b.custom) || b.custom.length > 30) return "אפשר להוסיף עד 30 שדות";
    const out: Custom[] = [];
    for (const x of b.custom) {
      const label = String(x?.label ?? "").trim().slice(0, 300), type = ["text", "long", "select", "multi"].includes(x?.type) ? x.type : "text", options = type === "select" || type === "multi" ? lines(x?.options, 40) ?? [] : [];
      if (!/^c[a-z0-9]{6,12}$/.test(String(x?.id)) || out.some((y) => y.id === x.id)) return "אחד השדות החדשים לא תקין";
      if (!label) return "לשדה חדש חסרה כותרת";
      if ((type === "select" || type === "multi") && options.length < 2) return `לשדה "${label}" צריך לפחות שתי אפשרויות לבחירה`;
      out.push({ id: x.id, label, type, options, req: !!x.req, who: x.who === "new" || x.who === "renew" ? x.who : "all" });
    }
    next.custom = out;
  }
  if (b.extras !== undefined) { const l = lines(b.extras, 40); if (!l) return "רשימת פעילויות האקסטרה לא תקינה"; next.extras = l; }
  for (const k of ["commit", "hours", "heard", "istqb", "docCats"] as const) { if (b[k] === undefined) continue; const l = lines(b[k], 40, k === "commit" ? 300 : 120); if (!l || !l.length) return "רשימה לא יכולה להיות ריקה"; next[k] = l; }
  if (b.notify !== undefined) { const l = lines(b.notify, 10); if (!l || l.some((e) => !EMAIL.test(e))) return "אחת מכתובות המייל להתראות לא תקינה"; next.notify = l.map((e) => e.toLowerCase()); }
  if (b.intro !== undefined) next.intro = String(b.intro).trim().slice(0, 1000);
  if (b.open !== undefined) next.open = !!b.open;
  const { wantItcb, prevItcb, ...keep } = next; await put("config/form", keep); return null;
}

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max) : "");
const picks = (v: unknown, allowed: string[]) => (Array.isArray(v) ? allowed.filter((x) => v.includes(x)) : []);
/** Returns the cleaned answers, or a message that says what is missing. */
/** known: the renewal came through the member's personal link, so the system already has the joining date. */
export function appFields(b: any, kind: "new" | "renew", c: Config, known = false): Fields | string {
  const f: Fields = {
    first: txt(b.first, 40), last: txt(b.last, 40), work: txt(b.work, 80), role: txt(b.role, 80), email: txt(b.email, 120).toLowerCase(), phone: txt(b.phone, 20), joinYear: Number(b.joinYear) || 0,
    prevItcb: [], prevItcbOther: "", prevIstqb: [], prevIstqbOther: "", contribute: "", prevNotes: {},
    m1: "", m2: "", m3: "", m4: "", m5: "", cert: "", certWhich: "", heard: [], heardOther: "", recommender: "", hours: "",
    wantItcb: picks(b.wantItcb, c.wantItcb), wantExtra: picks(b.wantExtra, c.extras), wantItcbOther: txt(b.wantItcbOther, 300), wantIstqb: [], wantIstqbOther: "", commit: b.commit === true,
  };
  const F = c.fields, must = (k: string) => F[k].req;
  /** A text answer that the settings mark as a must. */
  const need = (k: "first" | "last" | "work" | "role" | "phone" | "recommender" | "hours" | "contribute") => (must(k) && !f[k] ? `חסר: ${F[k].label}` : null);
  const year = new Date().getFullYear();
  let e = need("first") ?? need("last") ?? need("work") ?? need("role") ?? need("phone");
  if (e) return e;
  if (!EMAIL.test(f.email)) return "כתובת הדוא\"ל לא תקינה";
  if (f.phone && !/^[\d+\-() ]{9,20}$/.test(f.phone)) return "מספר הטלפון לא תקין";
  if (kind === "renew" && !known && (f.joinYear ? !Number.isInteger(f.joinYear) || f.joinYear < 2004 || f.joinYear > year + 1 : must("joinYear"))) return `צריך לבחור: ${F.joinYear.label}`;
  if (kind === "new") f.joinYear = 0; // a new candidate has no joining year yet: it is set on approval
  if (kind === "renew") {
    f.prevItcb = picks(b.prevItcb, c.prevItcb); f.prevItcbOther = txt(b.prevItcbOther, 300);
    f.prevIstqb = picks(b.prevIstqb, c.istqb); f.prevIstqbOther = txt(b.prevIstqbOther, 300); f.contribute = txt(b.contribute, 2000);
    if (must("prevItcb") && !f.prevItcb.length && !f.prevItcbOther) return "צריך לסמן לפחות פעילות קודמת אחת ב-ITCB, או לכתוב ב\"אחר\"";
    if (must("prevIstqb") && !f.prevIstqb.length && !f.prevIstqbOther) return "צריך לסמן לפחות פעילות קודמת אחת ב-ISTQB, או לכתוב ב\"אחר\"";
    for (const it of f.prevItcb) { const n = txt(b.prevNotes?.[it], 300); if (n) f.prevNotes![it] = n; else if (must("prevDetail")) return `חסר פירוט: מה עשית ב"${it}"`; }
    e = need("contribute"); if (e) return e;
  } else {
    for (const k of ["m1", "m2", "m3", "m4", "m5"] as const) { f[k] = txt(b[k], 4000); if (must(k) && !f[k]) return `חסרה תשובה במניפסט: ${F[k].label}`; }
    f.cert = b.cert === "yes" ? "yes" : b.cert === "no" ? "no" : ""; f.certWhich = f.cert === "yes" ? txt(b.certWhich, 200) : "";
    if (must("cert") && !f.cert) return `צריך לענות: ${F.cert.label}`;
    if (f.cert === "yes" && !f.certWhich) return "צריך לכתוב איזו תעודת הסמכה של ISTQB יש לך";
    f.heard = picks(b.heard, c.heard); f.heardOther = txt(b.heardOther, 200); f.recommender = txt(b.recommender, 80); f.hours = c.hours.includes(b.hours) ? b.hours : "";
    f.wantIstqb = picks(b.wantIstqb, [...c.istqb, NO_ISTQB]); f.wantIstqbOther = txt(b.wantIstqbOther, 300);
    if (must("heard") && !f.heard.length && !f.heardOther) return `צריך לסמן: ${F.heard.label}`;
    e = need("recommender") ?? need("hours"); if (e) return e;
    if (must("wantIstqb") && !f.wantIstqb.length && !f.wantIstqbOther) return "צריך לסמן פעילות רצויה ב-ISTQB, או לסמן שאין באפשרותך להתחייב כרגע";
  }
  if (must("wantItcb") && !f.wantItcb.length) return "צריך לבחור לפחות תחום התנדבות אחד ב-ITCB: קטגוריה, ובתוכה תת-קטגוריה";
  if (must("wantExtra") && !f.wantExtra!.length) return `צריך לסמן לפחות אחת: ${F.wantExtra.label}`;
  if (must("commit") && !f.commit) return "צריך לאשר את ההתחייבות";
  f.x = [];
  for (const q of c.custom) {
    if (q.who !== "all" && q.who !== kind) continue;
    const raw = b.x?.[q.id], v = q.type === "multi" ? picks(raw, q.options) : q.type === "select" ? (q.options.includes(raw) ? (raw as string) : "") : txt(raw, q.type === "long" ? 4000 : 300);
    if (q.req && !v.length) return `חסר: ${q.label}`;
    f.x.push({ id: q.id, label: q.label, v });
  }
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
/** The end of a membership that starts (or is renewed) on this date. */
export const plusTerm = (d: string) => { const x = new Date(d + "T00:00:00Z"); x.setUTCFullYear(x.getUTCFullYear() + TERM); return x.toISOString().slice(0, 10); };
export const heDate = (d: string | number) => (typeof d === "number" ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }).format(d) : d.split("-").reverse().join("."));

// ---- what a member did, and the colour of their membership
export interface Done { d: string; title: string; hours?: number; act?: string }
/** Attendance at the AB meetings of the last 12 months that already took place and where the member was on the list. The commitment is half of them. */
export function attendance(id: string, meets: { d: string; att: Record<string, string> }[], now = today()) {
  const from = `${+now.slice(0, 4) - 1}${now.slice(4)}`, mine = meets.filter((m) => m.d <= now && m.d > from && m.att[id]), came = mine.filter((m) => m.att[id] === "yes").length;
  return { held: mine.length, came, pct: mine.length ? Math.round((came / mine.length) * 100) : null as number | null };
}
/** Everything on record for one member: volunteering noted on the card, and activities they were assigned to that started or ended. */
export function doneBy(v: Vol, acts: Act[], now = today()): Done[] {
  const out: Done[] = v.events.filter((e) => e.type === "volunteered").map((e) => ({ d: e.d, title: e.title, ...(e.hours ? { hours: e.hours } : {}) }));
  for (const a of acts) {
    if (!a.members.includes(v.id) || (a.status !== "done" && a.status !== "active")) continue;
    const d = a.status === "done" ? a.actEnd || a.planEnd || a.actStart || a.planStart : a.actStart || a.planStart;
    if (d && d <= now) out.push({ d, title: [a.title, a.item || a.cat].filter(Boolean).join(" · "), ...(a.hours ? { hours: a.hours } : {}), act: a.id });
  }
  return out.sort((x, y) => y.d.localeCompare(x.d));
}
const months = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / (30.4375 * 864e5);
export interface Health { color: "green" | "blue" | "yellow" | "red" | "off"; text: string; last: string | null; idle: number; left: number }
/** green: active lately. blue / yellow: a while with nothing on record. red: membership about to end, or ended. */
export function health(v: Vol, done: Done[], h: Config["health"], now = today()): Health {
  const last = done[0]?.d ?? null, renewed = v.events.filter((e) => e.type === "renewed" && e.d <= now).map((e) => e.d).sort().pop();
  const from = last ?? (renewed && renewed > v.since ? renewed : v.since), idle = Math.max(0, months(from, now)), left = months(now, v.until);
  const m = (n: number) => (n < 1 ? "פחות מחודש" : n < 1.5 ? "חודש" : `${Math.round(n)} חודשים`);
  if (v.inactive) return { color: "off", text: "לא פעיל/ה", last, idle, left };
  if (left < 0) return { color: "red", text: "החברות פגה. צריך לחדש", last, idle, left };
  if (left <= h.red) return { color: "red", text: `החברות מסתיימת בעוד ${m(left)}. זה הזמן לחדש`, last, idle, left };
  const what = last ? `הפעילות האחרונה הייתה לפני ${m(idle)}` : `עוד לא נרשמה פעילות, ${m(idle)} מאז ${renewed && renewed > v.since ? "החידוש" : "ההצטרפות"}`;
  return { color: idle >= h.yellow ? "yellow" : idle >= h.blue ? "blue" : "green", text: last && idle < h.blue ? `פעיל/ה: ${what}` : what, last, idle, left };
}
