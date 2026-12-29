// Shared by the form and the management area.
export const $ = (i) => document.getElementById(i);
export const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export async function api(path, method = 'GET', body) {
  let r, d = {};
  try { r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); } catch { throw Object.assign(new Error('אין חיבור לאתר. אפשר לבדוק את האינטרנט ולנסות שוב'), { status: 0 }); }
  try { d = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(d.error || (r.status === 429 ? 'יותר מדי בקשות. אפשר לנסות שוב בעוד דקה' : r.status === 413 ? 'הקובץ גדול מדי. הגודל המרבי הוא 4MB' : 'משהו השתבש. אפשר לנסות שוב')), { status: r.status });
  return d;
}
let tm; export const toast = (t) => { $('toast').textContent = t; clearTimeout(tm); tm = setTimeout(() => ($('toast').textContent = ''), 5000); };
export const MAX = 4 * 1024 * 1024;
/** A chosen file, ready to send. */
export function fileOf(input) {
  const f = input.files[0]; if (!f) return Promise.resolve(null);
  if (f.size > MAX) return Promise.reject(new Error('הקובץ גדול מדי. הגודל המרבי הוא 4MB'));
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, data: String(r.result).split(',')[1] || '' }); r.onerror = () => no(new Error('לא הצלחנו לקרוא את הקובץ')); r.readAsDataURL(f); });
}
export const heDate = (d) => (d ? d.split('-').reverse().join('.') : '');
export const heTime = (t) => new Intl.DateTimeFormat('he-IL', { dateStyle: 'short', timeStyle: 'short' }).format(t);
