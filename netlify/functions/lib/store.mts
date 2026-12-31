// Data layer. One blob per record.
// app/<id> applications   vol/<id> volunteer cards   file/<id> uploaded files
// user/<email>   config/*   login/<ip+email>
import { getStore } from "@netlify/blobs";

export type AppStatus = "new" | "review" | "missing" | "approved" | "rejected" | "cancelled";
export interface FileRef { id: string; name: string; type: string; size: number; label: string; url?: string } // url: a file that still sits in Google Drive (imported history)
export interface LogLine { t: number; who: string; a: string; note?: string }
/** What the candidate filled in. */
export interface Fields {
  first: string; last: string; work: string; role: string; email: string; phone: string; joinYear: number;
  prevItcb: string[]; prevItcbOther: string; prevIstqb: string[]; prevIstqbOther: string; contribute: string;
  m1: string; m2: string; m3: string; m4: string; m5: string; cert: "yes" | "no" | ""; certWhich: string;
  heard: string[]; heardOther: string; recommender: string; hours: string;
  wantItcb: string[]; wantExtra?: string[] /* optional extra activities; missing on older requests */; wantItcbOther: string; wantIstqb: string[]; wantIstqbOther: string; commit: boolean;
  prevNotes?: Record<string, string>; // renewal: what the member did in each previous activity they ticked
  logged?: { d: string; title: string; hours?: number }[]; // renewal through a personal link: the activities the system had on record at that moment
  x?: { id: string; label: string; v: string | string[] }[]; // answers to questions the manager added, each kept with its heading at the time
}
/** The three approval steps of a request to join: manager feedback, Zoom interview, Executive Board vote (a free-text summary). */
export interface Review { s1?: { text: string; rec: string; by: string; at: number }; when?: string; recs: { id: string; who: string; text: string; by: string; at: number }[]; s3?: { text: string; by: string; at: number } }
export interface App { id: string; kind: "new" | "renew"; st: AppStatus; created: number; f: Fields; files: FileRef[]; log: LogLine[]; volId?: string; src?: string; review?: Review } // src: the row it was imported from, so a second import adds nothing twice
export type EventType = "joined" | "applied" | "renewed" | "volunteered" | "doc" | "updated" | "note" | "status";
export interface Ev { id: string; d: string; type: EventType; title: string; note?: string; hours?: number; who: string; at: number }
export interface Doc extends FileRef { cat: string; note: string; t: number; who: string }
export interface Vol {
  id: string; first: string; last: string; email: string; phone: string; work: string; role: string;
  since: string; until: string; inactive: boolean; // dates as YYYY-MM-DD; membership runs one year from joining or from the last renewal
  hours: string; recommender: string; wantItcb: string[]; wantIstqb: string[]; cert: string; manifest: string[]; notes: string;
  events: Ev[]; docs: Doc[]; created: number;
}
/** An activity the manager runs: what it is, who is assigned, and when (planned and actual). */
export interface Act { id: string; title: string; cat: string; item: string; planStart: string; planEnd: string; actStart: string; actEnd: string; hours: number; members: string[]; status: "planned" | "active" | "done" | "cancelled"; notes: string; created: number; by: string }
/** An AB meeting (four a year): what was planned, what was said and decided, its papers, and who came. att holds only the members who were on the list. */
export type Att = "yes" | "no" | "excused";
export interface Meet { id: string; d: string; time: string; place: string; title: string; agenda: string; summary: string; decisions: string; tasks: string; docs: Doc[]; att: Record<string, Att>; created: number; by: string }
/** A member's sign-in to the personal area. Kept apart from the card, so the card never carries a password hash. v 0 = invited, password not chosen yet. */
export interface MAuth { id: string; salt: string; hash: string; v: number; invited?: number; lastLogin?: number }
export interface User { email: string; name: string; role: "admin"; salt: string; hash: string; v: number; mustChange: boolean; created: number; lastLogin?: number }

let name = "itcb-ab-dev";
// Blobs stores are shared by all deploys of a site: previews and dev get their own store.
export const useContext = (ctx?: string) => { name = ctx === "production" ? "itcb-ab" : "itcb-ab-dev"; };
const s = () => getStore({ name, consistency: "strong" });

export const get = <T,>(key: string) => s().get(key, { type: "json" }) as Promise<T | null>;
export const put = (key: string, v: unknown) => s().setJSON(key, v);
export const putNew = async (key: string, v: unknown) => (await s().setJSON(key, v, { onlyIfNew: true })).modified;
export const putBytes = (key: string, b: Uint8Array) => s().set(key, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
export async function getBytes(key: string) { const r = await s().get(key, { type: "arrayBuffer" }); return r ? new Uint8Array(r) : null; }
export const del = (key: string) => s().delete(key);
export async function list<T>(prefix: string): Promise<T[]> {
  const { blobs } = await s().list({ prefix });
  const all = await Promise.all(blobs.map((b) => get<T>(b.key)));
  return all.filter((x): x is Awaited<T> & NonNullable<T> => x !== null) as T[];
}
