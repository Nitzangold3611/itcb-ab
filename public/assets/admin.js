// Management area: requests, volunteer cards, settings, managers.
import { $, E, api, toast, fileOf, heDate, heTime } from './shared.js';

const app = $('app'), dlg = $('dlg');
const ST = { new: 'חדשה', review: 'בבדיקה', missing: 'חסרים פרטים', approved: 'אושרה', rejected: 'נדחתה', cancelled: 'בוטלה' }, KIND = { new: 'מועמדות ראשונה', renew: 'חידוש חברות' };
const EV = { joined: 'הצטרפות', applied: 'טופס', renewed: 'חידוש', volunteered: 'התנדבות', doc: 'מסמך', updated: 'עדכון', note: 'הערה', status: 'סטטוס', meeting: 'ישיבה' };
const MANIFEST0 = ['רקע על המועמד/ת', '"אני מאמין" – עמדות על מקצוע הבדיקות בארץ ובעולם', 'דברים שהיית מעוניינ/ת לשפר ביחס למקצוע ו/או ITCB', 'מדוע אהיה המועמד/ת המתאימ/ה לתפקיד?', 'מה הן תוכניותיי בארגון במידה ואתקבל?'];
const REC = { yes: 'ממליץ/ה לקבל', no: 'לא ממליץ/ה לקבל', more: 'נדרש בירור נוסף' };
/** Where a request to join stands in its three approval steps. */
function stageOf(a) { const r = a.review || { recs: [] }, d1 = !!r.s1, d2 = r.recs.length > 0, d3 = !!r.s3; return { r, d1, d2, d3, now: !d1 ? 1 : !d2 ? 2 : !d3 ? 3 : 4 }; }
const STAGE = ['', 'שלב 1: משוב מנהל/ת', 'שלב 2: ראיון בזום', 'שלב 3: הצבעת ה-EB', 'ממתינה להחלטה סופית'];
const MANIFEST = { map: (fn) => MANIFEST0.map((m, i) => fn(D.config.fields?.['m' + (i + 1)]?.label || m, i)) }; // manifest headings as set in the settings
let me, D = { apps: [], vols: [], acts: [], logins: {}, config: {}, mail: false, today: '' }, tab = 'apps', filter = 'open', vfilter = 'all', q = '';

const TERM = () => ({ 1: 'שנה', 2: 'שנתיים' })[D.config.term] || D.config.term + ' שנים';
/** Everything on record for one member: volunteering noted on the card, and activities they were assigned to. Same rules as on the server. */
function doneBy(v) { const out = v.events.filter((e) => e.type === 'volunteered').map((e) => ({ d: e.d, title: e.title, hours: e.hours, ev: e }));
  for (const a of D.acts) { if (!a.members.includes(v.id) || !['done', 'active'].includes(a.status)) continue; const d = a.status === 'done' ? a.actEnd || a.planEnd || a.actStart || a.planStart : a.actStart || a.planStart; if (d && d <= D.today) out.push({ d, title: [a.title, a.item || a.cat].filter(Boolean).join(' · '), hours: a.hours, act: a.id }); }
  return out.sort((x, y) => y.d.localeCompare(x.d)); }
const mon = (a, b) => (Date.parse(b) - Date.parse(a)) / (30.4375 * 864e5);
const COLOR = { green: ['#0b6b3a', 'ירוק'], blue: ['#1d4ed8', 'כחול'], yellow: ['#b58900', 'צהוב'], red: ['#b3261e', 'אדום'], off: ['#9aa0c2', 'לא פעיל'] };
/** The colour of a membership: green active lately, blue / yellow a while with nothing on record, red about to end or ended. */
function health(v) { const done = doneBy(v), last = done[0]?.d || null, renewed = v.events.filter((e) => e.type === 'renewed' && e.d <= D.today).map((e) => e.d).sort().pop(), h = D.config.health;
  const from = last || (renewed && renewed > v.since ? renewed : v.since), idle = Math.max(0, mon(from, D.today)), left = mon(D.today, v.until), m = (n) => (n < 1 ? 'פחות מחודש' : n < 1.5 ? 'חודש' : Math.round(n) + ' חודשים');
  if (v.inactive) return { c: 'off', t: 'לא פעיל/ה', last };
  if (left < 0) return { c: 'red', t: 'החברות פגה. צריך לחדש', last };
  if (left <= h.red) return { c: 'red', t: `החברות מסתיימת בעוד ${m(left)}. זה הזמן לחדש`, last };
  const what = last ? `הפעילות האחרונה הייתה לפני ${m(idle)}` : `עוד לא נרשמה פעילות, ${m(idle)} מאז ${renewed && renewed > v.since ? 'החידוש' : 'ההצטרפות'}`;
  return { c: idle >= h.yellow ? 'yellow' : idle >= h.blue ? 'blue' : 'green', t: what, last }; }
const dot = (h) => `<span class="hdot" style="background:${COLOR[h.c][0]}" title="${COLOR[h.c][1]}: ${E(h.t)}"></span>`;
const plus = (d, days) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
/** Membership state of a card, from its dates. */
const vst = (v) => (v.inactive ? ['off', 'לא פעיל'] : v.until < D.today ? ['expired', 'פג תוקף'] : v.until <= plus(D.today, 30) ? ['soon', 'לחידוש בקרוב'] : ['active', 'פעיל']);
const many = (a, o, l = 'אחר') => [...(a || []), ...(o ? [l + ': ' + o] : [])].join('\n') || '—';
const dl = (rows) => `<dl>${rows.filter(Boolean).map(([a, b]) => `<dt>${E(a)}</dt><dd><bdi>${E(b || '—')}</bdi></dd>`).join('')}</dl>`;
const fileLink = (f) => f.url ? `<a href="${E(f.url)}" target="_blank" rel="noopener">פתיחה ב-Google Drive</a>` : `<a href="/api/admin/file/${E(f.id)}" download>${E(f.name)}</a> <span class="note">(${Math.max(1, Math.round(f.size / 1024))}KB)</span>`;
const say = (e) => toast(e.message);
/** Two clicks for anything that cannot be undone. */
function armed(b) { if (b.classList.contains('arm')) return true; const t = b.textContent; b.classList.add('arm'); b.textContent = 'ללחוץ שוב לאישור'; setTimeout(() => { b.classList.remove('arm'); b.textContent = t; }, 4000); return false; }
async function busy(b, fn) { b.disabled = true; try { await fn(); } catch (e) { if (e.status === 401) return boot(); (dlg.open ? dlg.querySelector('.bad') : null) ? (dlg.querySelector('.bad').textContent = e.message) : say(e); } finally { b.disabled = false; } }

// ---------- sign in ----------
async function boot() {
  try { me = (await api('me')).user; } catch { me = null; }
  if (!me) return login();
  if (me.mustChange) return password(true);
  $('who').innerHTML = `<span>${E(me.name)}</span><button class="sm" id="pw">שינוי סיסמה</button><button class="sm" id="out">יציאה</button>`;
  $('pw').onclick = () => password(false); $('out').onclick = async () => { await api('logout', 'POST', {}); me = null; $('who').innerHTML = ''; login(); };
  await load();
}
function login() {
  app.innerHTML = `<div class="card login"><h1>כניסת מנהלים</h1><form id="lf"><label>אימייל<input id="le" type="email" dir="ltr" required autocomplete="username"></label><label>סיסמה<input id="lp" type="password" dir="ltr" required autocomplete="current-password"></label><p class="bad" role="alert"></p><button class="go">כניסה</button></form></div>`;
  $('lf').onsubmit = async (e) => { e.preventDefault(); try { await api('login', 'POST', { email: $('le').value, password: $('lp').value }); boot(); } catch (x) { app.querySelector('.bad').textContent = x.message; } };
}
function password(forced) {
  const h = `<h2 id="dt">${forced ? 'בחירת סיסמה חדשה' : 'שינוי סיסמה'}</h2>${forced ? '<p class="sub">זו הכניסה הראשונה שלך. צריך לבחור סיסמה חדשה כדי להמשיך.</p>' : ''}<form id="cp" style="display:grid;gap:14px;margin-top:16px"><label>הסיסמה הנוכחית<input id="c1" type="password" dir="ltr" required autocomplete="current-password"></label><label>סיסמה חדשה (10 תווים לפחות)<input id="c2" type="password" dir="ltr" required minlength="10" autocomplete="new-password"></label><label>שוב הסיסמה החדשה<input id="c3" type="password" dir="ltr" required autocomplete="new-password"></label><p class="bad" role="alert"></p><div class="acts"><button class="go">שמירה</button>${forced ? '' : '<button type="button" data-x>ביטול</button>'}</div></form>`;
  if (forced) app.innerHTML = `<div class="card login">${h}</div>`; else open(h);
  $('cp').onsubmit = async (e) => { e.preventDefault(); const bad = $('cp').querySelector('.bad'); if ($('c2').value !== $('c3').value) return (bad.textContent = 'הסיסמאות החדשות לא זהות'); try { await api('password', 'POST', { current: $('c1').value, next: $('c2').value }); dlg.close(); toast('הסיסמה עודכנה'); boot(); } catch (x) { bad.textContent = x.message; } };
}
const open = (html) => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-x]')) dlg.close(); });

async function load() { D = await api('admin/all'); draw(); }
const TABS = [['apps', 'בקשות'], ['vols', 'מתנדבים'], ['acts', 'פעילויות'], ['meets', 'ישיבות'], ['settings', 'הגדרות'], ['users', 'מנהלים']];
function draw() {
  const waiting = D.apps.filter((a) => ['new', 'review', 'missing'].includes(a.st)).length, act = D.vols.filter((v) => ['active', 'soon'].includes(vst(v)[0])).length, soon = D.vols.filter((v) => ['soon', 'expired'].includes(vst(v)[0])).length;
  app.innerHTML = `<div class="stats"><div class="stat"><b>${waiting}</b><span>בקשות בטיפול</span></div><div class="stat"><b>${act}</b><span>מתנדבים פעילים</span></div><div class="stat"><b>${soon}</b><span>ממתינים לחידוש</span></div></div>
<div class="tabs">${TABS.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}${k === 'apps' && waiting ? ` (${waiting})` : ''}</button>`).join('')}</div><div id="view"></div>`;
  app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
  ({ apps: drawApps, vols: drawVols, acts: drawActs, meets: drawMeets, settings: drawSettings, users: drawUsers })[tab]();
}

// ---------- requests ----------
const AF = [['open', 'בטיפול', (a) => ['new', 'review', 'missing'].includes(a.st)], ['approved', 'אושרו', (a) => a.st === 'approved'], ['closed', 'נדחו / בוטלו', (a) => ['rejected', 'cancelled'].includes(a.st)], ['all', 'הכול', () => true]];
function drawApps() {
  const f = AF.find((x) => x[0] === filter), list = D.apps.filter(f[2]).sort((a, b) => b.created - a.created);
  $('view').innerHTML = `<div class="head"><div class="chips">${AF.map(([k, t, fn]) => `<button data-f="${k}" aria-pressed="${filter === k}">${t} (${D.apps.filter(fn).length})</button>`).join('')}</div><div class="acts"><a class="btn sm" href="/" target="_blank">פתיחת הטופס</a><button class="sm" id="copyForm">העתקת קישור לטופס</button></div></div>
<div class="card">${list.length ? list.map((a) => `<button class="item" data-app="${a.id}"><b>${E(a.f.first)} ${E(a.f.last)}</b><span class="pill ${a.st}">${ST[a.st]}</span><span class="meta">${KIND[a.kind]}${a.kind === 'new' && ['new', 'review', 'missing'].includes(a.st) ? ' · ' + STAGE[stageOf(a).now] : ''} · ${E(a.f.work)} · הוגשה ${heTime(a.created)}</span></button>`).join('') : '<p class="empty">אין בקשות ברשימה הזו.</p>'}</div>`;
  $('view').querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; drawApps(); }));
  $('view').querySelectorAll('[data-app]').forEach((b) => (b.onclick = () => showApp(b.dataset.app)));
  $('copyForm').onclick = () => navigator.clipboard.writeText(location.origin + '/').then(() => toast('הקישור לטופס הועתק'), () => toast(location.origin + '/'));
}
function showApp(id) {
  const a = D.apps.find((x) => x.id === id), f = a.f, isNew = a.kind === 'new', done = a.st === 'approved', vol = a.volId && D.vols.find((v) => v.id === a.volId);
  const next = Object.keys(ST).filter((s) => s !== 'new' && s !== a.st);
  const S = stageOf(a), r = S.r, open_ = ['new', 'review', 'missing'].includes(a.st), cls = (n, d) => (d ? 'done' : S.now === n && open_ ? 'now' : '');
  const sent = a.log.filter((l) => l.a.startsWith('נשלחה במייל'));
  const flow = !isNew ? '' : `<div class="blk"><h3>תהליך האישור</h3>
<ol class="steps"><li class="${cls(1, S.d1)}"><b>שלב 1</b>משוב מנהל/ת הקבוצה</li><li class="${cls(2, S.d2)}"><b>שלב 2</b>ראיון בזום</li><li class="${cls(3, S.d3)}"><b>שלב 3</b>הצבעת ה-EB</li><li class="${done ? 'done' : S.now === 4 && open_ ? 'now' : ''}"><b>סיום</b>${a.st === 'approved' ? 'אושר' : a.st === 'rejected' ? 'לא אושר' : 'אושר / לא אושר'}</li></ol>
<div class="step ${cls(1, false)}" id="st1"><h4>שלב 1 – משוב מנהל/ת הקבוצה או הסגנית</h4>${r.s1 ? `<p class="note">נשמר ${heTime(r.s1.at)} · ${E(r.s1.by)}</p>` : ''}
${open_ ? `<label>משוב והתרשמות<textarea id="f1" rows="4" maxlength="4000">${E(r.s1?.text || '')}</textarea></label><div class="inline"><label>המלצה<select id="r1"><option value="">ללא</option>${Object.entries(REC).map(([k, t]) => `<option value="${k}" ${r.s1?.rec === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><button class="go" data-do="s1">שמירת המשוב</button></div>` : r.s1 ? dl([['המלצה', REC[r.s1.rec]], ['משוב', r.s1.text]]) : '<p class="note">לא נרשם משוב.</p>'}</div>
<div class="step ${cls(2, false)}" id="st2"><h4>שלב 2 – ראיון בזום</h4>
${sent.length ? `<p class="note">${sent.map((l) => E(l.a) + ' · ' + heTime(l.t)).join('<br>')}</p>` : open_ ? '<p class="note">הבקשה עוד לא נשלחה למראיינים.</p>' : ''}
${open_ ? `<div class="inline" style="grid-template-columns:minmax(0,1fr)"><label>שליחת הבקשה במייל למראיינים (כתובות מופרדות בפסיק)<input id="mTo" dir="ltr" placeholder="name@itcb.org.il, name2@itcb.org.il"></label><label>הערה אישית (לא חובה)<textarea id="mNote" rows="2"></textarea></label><p class="note">יישלחו פרטי הבקשה${a.files.length ? ' והקבצים המצורפים' : ''}. המשוב משלב 1 לא נשלח.</p><div class="acts"><button class="sm go" data-do="send" ${D.mail ? '' : 'disabled'}>שליחה</button></div></div>
<div class="inline"><label>מועד הראיון<input id="w2" type="datetime-local" value="${E(r.when || '')}"></label><button data-do="when">שמירת המועד</button></div>` : r.when ? `<p class="note">מועד הראיון: ${heDate(r.when.slice(0, 10))} ${E(r.when.slice(11))}</p>` : ''}
<p style="margin-top:12px"><b>המלצות המראיינים (${r.recs.length})</b></p>${r.recs.map((x) => `<div class="rec"><b>${E(x.who)}</b>${open_ ? ` <button class="x" style="all:unset;cursor:pointer;color:var(--bad);font-size:14px;text-decoration:underline;margin-inline-start:8px" data-delrec="${x.id}">מחיקה</button>` : ''}<br><span style="white-space:pre-wrap">${E(x.text)}</span></div>`).join('') || '<p class="note">עוד לא נרשמו המלצות.</p>'}
${open_ ? `<div class="inline"><label>שם המראיין/ת<input id="rw" maxlength="60"></label><label style="grid-column:span 2">ההמלצה<textarea id="rt" rows="2" maxlength="2000"></textarea></label><button class="go" data-do="addRec">הוספת המלצה</button></div>` : ''}</div>
<div class="step ${cls(3, false)}" id="st3"><h4>שלב 3 – הצבעת חברי ה-Executive Board</h4>${r.s3 ? `<p class="note">נשמר ${heTime(r.s3.at)} · ${E(r.s3.by)}</p>` : ''}
${open_ ? `<label>סיכום ההצבעה<textarea id="f3" rows="3" maxlength="4000">${E(r.s3?.text || '')}</textarea></label><div class="acts" style="margin-top:10px"><button class="go" data-do="s3">שמירה</button></div>` : r.s3 ? `<p style="white-space:pre-wrap">${E(r.s3.text)}</p>` : '<p class="note">לא נרשם סיכום.</p>'}</div>
${open_ ? `<div class="step ${S.now === 4 ? 'now' : ''}"><h4>החלטה סופית</h4><label>הערה (תישלח למועמד/ת אם מסמנים שליחת מייל)<input id="fn" maxlength="2000"></label><label class="tick"><input type="checkbox" id="fnf" ${D.mail ? 'checked' : 'disabled'}><span>לשלוח מייל למועמד/ת</span></label><div class="acts"><button class="go" style="background:var(--ok);border-color:var(--ok)" data-do="final" data-st="approved">אושר</button><button class="danger" data-do="final" data-st="rejected">לא אושר</button></div></div>` : ''}</div>`;
  open(`<div class="head"><div><h2 id="dt">${E(f.first)} ${E(f.last)}</h2><p class="note">${KIND[a.kind]} · הוגשה ${heTime(a.created)}</p></div><span class="pill ${a.st}">${ST[a.st]}</span></div>
${!D.mail ? '<p class="warnbox">שליחת מיילים עוד לא מחוברת, לכן מיילים לא יישלחו מהמערכת.</p>' : ''}
<div class="acts"><a class="btn sm" href="/api/admin/apps/${a.id}/export">ייצוא (ZIP עם הקבצים)</a><a class="btn sm" href="/api/admin/apps/${a.id}/print" target="_blank">הדפסה / שמירה כ-PDF</a>${isNew && open_ ? '' : '<button class="sm" data-do="mail">שליחה במייל</button>'}${vol ? `<button class="sm go" data-do="card">לכרטיס המתנדב</button>` : ''}</div>
${isNew && open_ ? '' : `<div id="mailBox" hidden class="inline" style="grid-template-columns:minmax(0,1fr)"><label>למי לשלוח? (כתובות מופרדות בפסיק)<input id="mTo" dir="ltr" placeholder="name@itcb.org.il, name2@itcb.org.il"></label><label>הערה אישית (לא חובה)<textarea id="mNote" rows="2"></textarea></label><p class="note">יישלחו כל פרטי הבקשה${a.files.length ? ' והקבצים המצורפים: ' + a.files.map((x) => E(x.name)).join(', ') : ''}.</p><div class="acts"><button class="go sm" data-do="send">שליחה</button></div></div>`}
<p class="bad" role="alert"></p>
${flow}
${done ? '' : `<div class="blk"><h3>${isNew ? 'סטטוס אחר' : 'שינוי סטטוס'}</h3><div class="inline"><label>סטטוס חדש<select id="st">${next.filter((s) => !isNew || !['approved', 'rejected'].includes(s)).map((s) => `<option value="${s}">${ST[s]}${s === 'approved' ? (a.volId || D.vols.some((v) => v.email === f.email) ? ' (מעדכן את הכרטיס הקיים)' : ' (פותח כרטיס מתנדב)') : ''}</option>`).join('')}</select></label><label style="grid-column:span 2">הערה<input id="stNote" maxlength="2000"></label><label class="tick" id="nfBox"><input type="checkbox" id="nf" ${D.mail ? 'checked' : 'disabled'}><span>לשלוח מייל למועמד/ת</span></label><button class="go" data-do="status">עדכון</button></div></div>`}
<div class="blk"><h3>פרטים</h3>${dl([['מקום עבודה נוכחי', f.work], ['תפקיד', f.role], ['דוא"ל', f.email], ['טלפון נייד', f.phone], ['שנת הצטרפות ל-AB', f.joinYear], isNew && ['ממליץ', f.recommender], isNew && ['השקעת זמן שבועית', f.hours], isNew && ['מהיכן שמע/ה על ITCB', many(f.heard, f.heardOther)]])}</div>
${isNew ? `<div class="blk"><h3>מניפסט</h3>${dl([...MANIFEST.map((m, i) => [`${i + 1}. ${m}`, f['m' + (i + 1)]]), ['6. תעודת הסמכה של ISTQB', f.cert === 'yes' ? 'כן: ' + f.certWhich : 'לא']])}</div>` : ''}
<div class="blk"><h3>פעילויות</h3>${dl([!isNew && ['קודמות ב-ITCB', many((f.prevItcb || []).map((x) => (f.prevNotes?.[x] ? `${x}: ${f.prevNotes[x]}` : x)), f.prevItcbOther)], !isNew && f.logged && ['פעילויות רשומות במערכת (שנה אחרונה)', f.logged.map((x) => `${heDate(x.d)} · ${x.title}${x.hours ? ` (${x.hours} שעות)` : ''}`).join('\n') || 'לא נרשמו'], !isNew && ['קודמות ב-ISTQB', many(f.prevIstqb, f.prevIstqbOther)], ['רצויות ב-ITCB', many(f.wantItcb, f.wantItcbOther)], (f.wantExtra || []).length && ['פעילויות אקסטרה', f.wantExtra.join('\n')], isNew && ['רצויות ב-ISTQB', many(f.wantIstqb, f.wantIstqbOther)], !isNew && ['היכן לתרום', f.contribute], ['התחייבות', f.commit ? 'מאשר/ת' : 'לא אושר']])}</div>
${(f.x || []).length ? `<div class="blk"><h3>שאלות נוספות</h3>${dl(f.x.map((q) => [q.label, Array.isArray(q.v) ? q.v.join('\n') : q.v]))}</div>` : ''}
<div class="blk"><h3>קבצים מצורפים</h3>${a.files.length ? a.files.map((x) => `<div class="doc"><div><b>${E(x.label)}</b><br>${fileLink(x)}</div></div>`).join('') : '<p class="note">לא צורפו קבצים.</p>'}</div>
<div class="blk"><h3>היסטוריית הבקשה</h3><ul class="tl">${[...a.log].reverse().map((l) => `<li><time>${heTime(l.t)} · ${E(l.who)}</time><b>${E(l.a)}</b>${l.note ? `<small>${E(l.note)}</small>` : ''}</li>`).join('')}</ul>
<div class="inline"><label style="grid-column:span 2">הערה פנימית<input id="note" maxlength="2000"></label><button data-do="note">הוספת הערה</button></div></div>
<div class="acts" style="margin-top:22px"><button data-x>סגירה</button>${['rejected', 'cancelled'].includes(a.st) ? '<button class="danger" data-do="del">מחיקת הבקשה</button>' : ''}</div>`);
  const put = (r) => { Object.assign(a, r.app); if (r.vol) { const i = D.vols.findIndex((v) => v.id === r.vol.id); i < 0 ? D.vols.push(r.vol) : (D.vols[i] = r.vol); } draw(); showApp(id); };
  const st = $('st'), fit = () => { if (st) $('nfBox').hidden = !['approved', 'rejected', 'missing'].includes(st.value); }; if (st) { st.onchange = fit; fit(); }
  dlg.querySelectorAll('[data-delrec]').forEach((b) => (b.onclick = () => busy(b, async () => { const at = dlg.scrollTop; put(await api(`admin/apps/${id}/review`, 'POST', { delRec: b.dataset.delrec })); dlg.scrollTop = at; })));
  dlg.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => busy(b, async () => {
    const k = b.dataset.do;
    // The window is redrawn after every save: keep the place, and whatever was typed in the other steps and not saved yet.
    const redraw = (res, clear = []) => { const at = dlg.scrollTop, typed = [...dlg.querySelectorAll('input[id]:not([type=file]):not([type=checkbox]),textarea[id],select[id]')].map((x) => [x.id, x.value]); put(res); for (const [i, v] of typed) if (!clear.includes(i) && $(i)) $(i).value = v; dlg.scrollTop = at; };
    const rv = async (body, msg, clear) => { redraw(await api(`admin/apps/${id}/review`, 'POST', body), clear); toast(msg); };
    if (k === 'mail') { $('mailBox').hidden = !$('mailBox').hidden; if (!$('mailBox').hidden) $('mTo').focus(); }
    if (k === 'card') showVol(a.volId);
    if (k === 'send') { const r = await api(`admin/apps/${id}/send`, 'POST', { to: $('mTo').value.split(/[,;\s]+/).filter(Boolean), note: $('mNote').value }); redraw(r, ['mTo', 'mNote']); toast('הבקשה נשלחה במייל'); }
    if (k === 'status') { const s = st.value, r = await api(`admin/apps/${id}/status`, 'POST', { st: s, note: $('stNote').value, notify: !$('nfBox').hidden && $('nf').checked }); put(r); toast(r.warn || (s === 'approved' ? 'הבקשה אושרה והכרטיס עודכן' : 'הסטטוס עודכן')); }
    if (k === 's1') await rv({ s1: { text: $('f1').value, rec: $('r1').value } }, 'המשוב נשמר');
    if (k === 'when') await rv({ when: $('w2').value }, 'מועד הראיון נשמר');
    if (k === 'addRec') await rv({ addRec: { who: $('rw').value, text: $('rt').value } }, 'ההמלצה נוספה', ['rw', 'rt']);
    if (k === 's3') await rv({ s3: { text: $('f3').value } }, 'סיכום ההצבעה נשמר');
    if (k === 'final' && armed(b)) { const s = b.dataset.st, r2 = await api(`admin/apps/${id}/status`, 'POST', { st: s, note: $('fn').value, notify: $('fnf').checked }); put(r2); toast(r2.warn || (s === 'approved' ? 'הבקשה אושרה ונפתח כרטיס מתנדב' : 'הבקשה סומנה "לא אושר"')); }
    if (k === 'note') { put(await api(`admin/apps/${id}/note`, 'POST', { note: $('note').value })); }
    if (k === 'del' && armed(b)) { await api('admin/apps/' + id, 'DELETE'); D.apps = D.apps.filter((x) => x.id !== id); dlg.close(); draw(); toast('הבקשה נמחקה'); }
  })));
}

// ---------- volunteers ----------
const VF = [['all', 'כולם', () => true], ['active', 'פעילים', (v) => vst(v)[0] === 'active'], ['soon', 'לחידוש בקרוב', (v) => vst(v)[0] === 'soon'], ['expired', 'פג תוקף', (v) => vst(v)[0] === 'expired'], ['off', 'לא פעילים', (v) => vst(v)[0] === 'off']];
function drawVols() {
  const f = VF.find((x) => x[0] === vfilter), s = q.trim().toLowerCase();
  const list = D.vols.filter(f[2]).filter((v) => !s || `${v.first} ${v.last} ${v.email} ${v.work} ${v.phone}`.toLowerCase().includes(s)).sort((a, b) => (a.first + a.last).localeCompare(b.first + b.last, 'he'));
  $('view').innerHTML = `<div class="head"><div class="chips">${VF.map(([k, t, fn]) => `<button data-f="${k}" aria-pressed="${vfilter === k}">${t} (${D.vols.filter(fn).length})</button>`).join('')}</div><div class="acts"><button class="go sm" id="addV">הוספת מתנדב</button><button class="sm" id="impV">ייבוא מ-Excel</button><button class="sm" id="actV">עדכון רשימת הפעילים</button><button class="sm" id="expV">ייצוא ל-CSV</button></div></div>
<label class="note" style="display:block;margin-bottom:12px">חיפוש<input id="q" type="search" value="${E(q)}" placeholder="שם, מייל, מקום עבודה"></label>
<div class="card" id="vl">${list.length ? list.map((v) => { const [c, t] = vst(v); return `<button class="item" data-vol="${v.id}"><b>${dot(health(v))} ${E(v.first)} ${E(v.last)}</b><span class="pill ${c}">${t}</span><span class="meta">${E([v.role, v.work].filter(Boolean).join(', ') || 'ללא פרטי עבודה')} · חבר/ה מ-${heDate(v.since)} · בתוקף עד ${heDate(v.until)}</span></button>`; }).join('') : `<p class="empty">${D.vols.length ? 'אין מתנדבים שמתאימים לסינון.' : 'עוד אין כרטיסי מתנדבים. כרטיס נפתח כשמאשרים בקשה, ואפשר גם להוסיף ידנית או לייבא מ-Excel.'}</p>`}</div>`;
  $('view').querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { vfilter = b.dataset.f; drawVols(); }));
  $('view').querySelectorAll('[data-vol]').forEach((b) => (b.onclick = () => showVol(b.dataset.vol)));
  $('q').oninput = (e) => { q = e.target.value; const at = e.target.selectionStart; drawVols(); $('q').focus(); $('q').setSelectionRange(at, at); };
  $('addV').onclick = () => editVol(null); $('impV').onclick = importer; $('actV').onclick = activeList;
  $('expV').onclick = () => { const rows = [['שם פרטי', 'שם משפחה', 'דוא"ל', 'טלפון', 'מקום עבודה', 'תפקיד', 'חבר/ה מתאריך', 'בתוקף עד', 'סטטוס', 'השקעת זמן', 'הסמכת ISTQB', 'פעילויות רצויות ב-ITCB'], ...D.vols.map((v) => [v.first, v.last, v.email, v.phone, v.work, v.role, v.since, v.until, vst(v)[1], v.hours, v.cert, v.wantItcb.join('; ')])]; const u = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' })); Object.assign(document.createElement('a'), { href: u, download: 'מתנדבי AB.csv' }).click(); URL.revokeObjectURL(u); };
}
const setVol = (v) => { const i = D.vols.findIndex((x) => x.id === v.id); i < 0 ? D.vols.push(v) : (D.vols[i] = v); draw(); };
function showVol(id) {
  const v = D.vols.find((x) => x.id === id), [c, t] = vst(v), u = 'admin/vols/' + id;
  const evs = [...v.events].sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at), done = doneBy(v), H = health(v), L = D.logins[id], hrs = done.reduce((s, e) => s + (e.hours || 0), 0), acts = done.length, renews = v.events.filter((e) => e.type === 'renewed').length;
  const apps = D.apps.filter((a) => a.volId === id), AT = attOf(id), mts = D.meets.filter((m) => m.att[id]).map((m) => ({ id: m.id, d: m.d, type: 'meeting', title: `ישיבת AB: ${m.title}`, note: ATT[m.att[id]], who: '', at: 0, meet: 1 }));
  open(`<div class="head"><div><h2 id="dt">${E(v.first)} ${E(v.last)}</h2><p class="note">${E([v.role, v.work].filter(Boolean).join(', '))}</p></div><span class="pill ${c}">${t}</span></div>
<p class="hbar" style="border-color:${COLOR[H.c][0]}">${dot(H)} <b>${COLOR[H.c][1]}</b> · ${E(H.t)}</p>
<div class="stats"><div class="stat"><b>${heDate(v.since)}</b><span>חבר/ה בארגון מתאריך</span></div><div class="stat"><b>${heDate(v.until)}</b><span>החברות בתוקף עד</span></div><div class="stat"><b>${renews}</b><span>חידושי חברות</span></div><div class="stat"><b>${acts}</b><span>התנדבויות${hrs ? ` · ${hrs} שעות` : ''}</span></div>${AT.held ? `<div class="stat"><b style="${AT.pct < 50 ? 'color:var(--bad,#b3261e)' : ''}">${AT.pct}%</b><span>נוכחות בישיבות · ${AT.came} מתוך ${AT.held}</span></div>` : ''}</div>
<div class="acts"><button class="sm go" data-do="edit">עריכת פרטים</button><button class="sm" data-do="renewBox">חידוש חברות</button><button class="sm" data-do="link">העתקת קישור חידוש אישי</button><button class="sm" data-do="login" ${v.email && !v.inactive ? '' : 'disabled'}>${L?.set ? 'קישור לסיסמה חדשה (אזור אישי)' : 'הזמנה לאזור האישי'}</button><button class="sm" data-do="invite" ${D.mail && v.email ? '' : 'disabled'}>שליחת בקשת חידוש במייל</button></div>
<p class="note" style="margin-top:8px">אזור אישי: ${L?.set ? `פעיל${L.lastLogin ? ', כניסה אחרונה ' + heTime(L.lastLogin) : ''}` : L?.invited ? `הוזמן/ה ${heTime(L.invited)}, עוד לא נבחרה סיסמה` : 'עוד לא הוזמן/ה'}</p><div id="loginBox" hidden class="inline" style="grid-template-columns:minmax(0,1fr)"></div>
<div id="renewBox" hidden class="inline"><label>תאריך החידוש<input id="rd" type="date" value="${D.today}"></label><label style="grid-column:span 2">הערה<input id="rn" maxlength="600"></label><button class="go" data-do="renew">חידוש החברות</button><p class="note" style="grid-column:1/-1">החברות תוארך ב${TERM()} מתום התוקף הנוכחי. אם התוקף כבר פג, ב${TERM()} מתאריך החידוש.</p></div>
<p class="bad" role="alert"></p>
<div class="blk"><h3>פרטים</h3>${dl([['דוא"ל', v.email], ['טלפון נייד', v.phone], ['השקעת זמן שבועית', v.hours], ['ממליץ', v.recommender], ['הסמכת ISTQB', v.cert], ['פעילויות רצויות ב-ITCB', v.wantItcb.join('\n')], ['פעילויות רצויות ב-ISTQB', v.wantIstqb.join('\n')], ['הערות', v.notes]])}</div>
${v.manifest.length ? `<details class="blk"><summary><b>מניפסט</b></summary>${dl(MANIFEST.map((m, i) => [`${i + 1}. ${m}`, v.manifest[i]]))}</details>` : ''}
<div class="blk"><h3>מסמכים (${v.docs.length})</h3>${v.docs.length ? v.docs.map((d) => `<div class="doc"><div><b>${E(d.cat)}</b> ${d.note ? `<span class="note">· ${E(d.note)}</span>` : ''}<br>${fileLink(d)}<br><span class="note">הועלה ${heTime(d.t)} · ${E(d.who)}</span></div><button class="sm danger" data-doc="${d.id}">מחיקה</button></div>`).join('') : '<p class="note">עוד אין מסמכים בכרטיס.</p>'}
<div class="inline"><label>קובץ (עד 4MB)<input id="df" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.xlsx,.txt"></label><label>סוג<select id="dc">${D.config.docCats.map((x) => `<option>${E(x)}</option>`).join('')}</select></label><label>תיאור<input id="dn" maxlength="300"></label><button class="go" data-do="doc">העלאת מסמך</button></div></div>
<div class="blk"><h3>השתלשלות העניינים</h3>
<div class="inline"><label>מה לרשום?<select id="et"><option value="volunteered">התנדבות בפעילות</option><option value="note">הערה</option></select></label><label>תאריך<input id="ed" type="date" value="${D.today}" max="${plus(D.today, 366)}"></label><label id="etBox">פעילות<input id="ett" list="actList" maxlength="160"><datalist id="actList">${D.config.wantItcb.map((x) => `<option value="${E(x)}">`).join('')}</datalist></label><label id="ehBox">שעות<input id="eh" type="number" min="0" max="500" step="0.5" inputmode="decimal"></label><label style="grid-column:1/-1">פירוט<input id="en" maxlength="600"></label><button class="go" data-do="event">הוספה</button></div>
<ul class="tl">${[...evs, ...done.filter((x) => x.act).map((x) => ({ id: x.act, d: x.d, type: 'volunteered', title: x.title, hours: x.hours, who: 'מודול הפעילויות', at: 0, mod: 1 })), ...mts].sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at).map((e) => `<li class="${e.type}"><time>${heDate(e.d)} · ${EV[e.type]}${e.who ? ' · ' + E(e.who) : ''}</time><b>${E(e.title)}</b>${e.hours ? ` <span class="pill">${e.hours} שעות</span>` : ''}${e.meet ? `<button class="x" style="color:var(--navy)" data-meet="${e.id}">לישיבה</button>` : e.mod ? `<button class="x" style="color:var(--navy)" data-act="${e.id}">לפעילות</button>` : ['volunteered', 'note'].includes(e.type) ? `<button class="x" data-ev="${e.id}">מחיקה</button>` : ''}${e.note ? `<small>${E(e.note)}</small>` : ''}</li>`).join('')}</ul></div>
${apps.length ? `<div class="blk"><h3>טפסים שהוגשו</h3>${apps.sort((a, b) => b.created - a.created).map((a) => `<button class="item" data-app="${a.id}"><b>${KIND[a.kind]}</b><span class="pill ${a.st}">${ST[a.st]}</span><span class="meta">הוגש ${heTime(a.created)}</span></button>`).join('')}</div>` : ''}
<div class="acts" style="margin-top:22px"><button data-x>סגירה</button><button class="danger" data-do="del">מחיקת הכרטיס וכל המסמכים</button></div>`);
  const put = (r) => { setVol(r.vol); showVol(id); };
  $('et').onchange = () => { const n = $('et').value === 'note'; $('ehBox').hidden = n; $('etBox').firstChild.textContent = n ? 'הערה' : 'פעילות'; };
  dlg.querySelectorAll('[data-app]').forEach((b) => (b.onclick = () => showApp(b.dataset.app)));
  dlg.querySelectorAll('[data-doc]').forEach((b) => (b.onclick = () => armed(b) && busy(b, async () => put(await api(`${u}/docs/${b.dataset.doc}`, 'DELETE')))));
  dlg.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => editAct(D.acts.find((a) => a.id === b.dataset.act))));
  dlg.querySelectorAll('[data-meet]').forEach((b) => (b.onclick = () => editMeet(D.meets.find((m) => m.id === b.dataset.meet))));
  dlg.querySelectorAll('[data-ev]').forEach((b) => (b.onclick = () => busy(b, async () => put(await api(`${u}/events/${b.dataset.ev}`, 'DELETE')))));
  dlg.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => busy(b, async () => {
    const k = b.dataset.do;
    if (k === 'edit') editVol(v);
    if (k === 'renewBox') $('renewBox').hidden = !$('renewBox').hidden;
    if (k === 'renew') { put(await api(u + '/events', 'POST', { type: 'renewed', d: $('rd').value, note: $('rn').value })); toast('החברות חודשה'); }
    if (k === 'login') { const r = await api(u + '/login-invite', 'POST', {}); D.logins[id] = r.login; setVol(r.vol); showVol(id); const box = $('loginBox'); box.hidden = false;
      box.innerHTML = `<p><b>${r.sent ? 'ההזמנה נשלחה במייל אל ' + E(v.email) + '.' : 'המייל לא נשלח: ' + E(r.warn) + '.'}</b> אפשר גם להעביר את הקישור בעצמך. הוא עובד פעם אחת, ומוביל לבחירת סיסמה:</p><input id="ll" dir="ltr" readonly value="${E(r.link)}"><div class="acts"><button class="sm go" id="lc">העתקת הקישור</button></div>`;
      $('lc').onclick = () => navigator.clipboard.writeText(r.link).then(() => toast('הקישור הועתק'), () => $('ll').select()); box.scrollIntoView({ block: 'center' }); }
    if (k === 'link') { const { link } = await api(u + '/link'); navigator.clipboard.writeText(link).then(() => toast('קישור החידוש האישי הועתק'), () => prompt('קישור החידוש האישי:', link)); }
    if (k === 'invite') { put(await api(u + '/invite', 'POST', {})); toast('בקשת החידוש נשלחה אל ' + v.email); }
    if (k === 'doc') { const file = await fileOf($('df')); if (!file) throw new Error('צריך לבחור קובץ'); put(await api(u + '/docs', 'POST', { file, cat: $('dc').value, note: $('dn').value })); toast('המסמך הועלה'); }
    if (k === 'event') { put(await api(u + '/events', 'POST', { type: $('et').value, d: $('ed').value, title: $('ett').value, hours: $('eh').value, note: $('en').value })); }
    if (k === 'del' && armed(b)) { await api(u, 'DELETE'); D.vols = D.vols.filter((x) => x.id !== id); D.apps = D.apps.filter((a) => a.volId !== id); dlg.close(); draw(); toast('הכרטיס נמחק'); }
  })));
}
function editVol(v) {
  const g = (k) => E(v?.[k] ?? '');
  open(`<h2 id="dt">${v ? 'עריכת פרטים' : 'הוספת מתנדב'}</h2><form id="vf" style="margin-top:16px"><div class="fg">
<label>שם פרטי *<input id="v_first" required maxlength="40" value="${g('first')}"></label><label>שם משפחה *<input id="v_last" required maxlength="40" value="${g('last')}"></label>
<label>דוא"ל<input id="v_email" type="email" dir="ltr" maxlength="120" value="${g('email')}"></label><label>טלפון נייד<input id="v_phone" dir="ltr" maxlength="20" value="${g('phone')}"></label>
<label>מקום עבודה<input id="v_work" maxlength="80" value="${g('work')}"></label><label>תפקיד<input id="v_role" maxlength="80" value="${g('role')}"></label>
<label>חבר/ה בארגון מתאריך *<input id="v_since" type="date" required value="${g('since')}"></label><label>החברות בתוקף עד<input id="v_until" type="date" value="${g('until')}"></label>
<label>השקעת זמן שבועית<select id="v_hours"><option value="">לא צוין</option>${D.config.hours.map((x) => `<option ${v?.hours === x ? 'selected' : ''}>${E(x)}</option>`).join('')}</select></label><label>הסמכת ISTQB<input id="v_cert" maxlength="200" value="${g('cert')}"></label>
<label class="w">ממליץ<input id="v_recommender" maxlength="80" value="${g('recommender')}"></label>
<label class="w">פעילויות רצויות ב-ITCB (שורה לכל פעילות)<textarea id="v_want" rows="3">${E((v?.wantItcb || []).join('\n'))}</textarea></label>
<label class="w">הערות<textarea id="v_notes" rows="3" maxlength="4000">${g('notes')}</textarea></label>
<label class="tick w"><input type="checkbox" id="v_inactive" ${v?.inactive ? 'checked' : ''}><span>לא פעיל/ה (עזב/ה את הקבוצה)</span></label></div>
${v ? '' : '<p class="note" style="margin-top:8px">בלי תאריך תוקף, החברות תהיה בתוקף ${TERM()} מתאריך ההצטרפות.</p>'}
<p class="bad" role="alert"></p><div class="acts"><button class="go">שמירה</button><button type="button" id="vx">ביטול</button></div></form>`);
  $('vx').onclick = () => (v ? showVol(v.id) : dlg.close());
  $('vf').onsubmit = async (e) => { e.preventDefault(); const b = Object.fromEntries(['first', 'last', 'email', 'phone', 'work', 'role', 'since', 'until', 'hours', 'cert', 'recommender', 'notes'].map((k) => [k, $('v_' + k).value.trim()])); b.inactive = $('v_inactive').checked; b.wantItcb = $('v_want').value.split('\n').map((x) => x.trim()).filter(Boolean); if (v) b.wantIstqb = v.wantIstqb;
    try { const r = v ? await api('admin/vols/' + v.id, 'PUT', b) : await api('admin/vols', 'POST', b); setVol(r.vol); showVol(r.vol.id); toast(v ? 'הפרטים נשמרו' : 'הכרטיס נוסף'); } catch (x) { $('vf').querySelector('.bad').textContent = x.message; } };
}

function activeList() {
  open(`<h2 id="dt">עדכון רשימת הפעילים</h2><p class="sub">מייל או שם מלא בכל שורה. מי שברשימה יסומן פעיל, וכל שאר הכרטיסים יסומנו "לא פעיל". הכרטיסים וההיסטוריה נשמרים, ואפשר להחזיר כל אחד לפעיל מהכרטיס שלו.</p>
<label style="margin-top:14px">החברים הפעילים<textarea id="al" rows="10" dir="auto">${E(D.vols.filter((v) => !v.inactive).map((v) => v.email || v.first + ' ' + v.last).join('\n'))}</textarea></label><p class="note">כרגע מופיעים כאן כל מי שלא מסומן "לא פעיל". מוחקים את מי שכבר לא פעיל.</p><p class="bad" role="alert"></p><div id="ap"></div><div class="acts" style="margin-top:16px"><button class="go" id="ag">בדיקה</button><button data-x>ביטול</button></div>`);
  const list = () => $('al').value.split('\n').map((x) => x.trim()).filter(Boolean); let checked = '';
  $('al').oninput = () => { checked = ''; $('ag').textContent = 'בדיקה'; $('ap').innerHTML = ''; };
  $('ag').onclick = () => busy($('ag'), async () => { dlg.querySelector('.bad').textContent = ''; const active = list();
    if (checked !== active.join('|')) { const r = await api('admin/active', 'POST', { active, dry: true }); checked = active.join('|'); $('ap').innerHTML = `<p style="margin-top:10px"><b>${r.active} יישארו פעילים, ${r.off} יסומנו "לא פעיל".</b></p>${r.missing.length ? `<p class="warnbox" style="margin-top:8px">לא נמצא כרטיס עבור: ${r.missing.map(E).join(', ')}</p>` : ''}`; $('ag').textContent = 'אישור ועדכון'; return; }
    const r = await api('admin/active', 'POST', { active }); await load(); dlg.close(); toast(`עודכן: ${r.active} פעילים, ${r.off} לא פעילים`); });
}

// ---------- activities ----------
// ---------- AB meetings ----------
const ATT = { yes: 'נכח/ה', no: 'נעדר/ה', excused: 'הודיע/ה מראש' };
function attOf(id) { const from = `${+D.today.slice(0, 4) - 1}${D.today.slice(4)}`, mine = D.meets.filter((m) => m.d <= D.today && m.d > from && m.att[id]), came = mine.filter((m) => m.att[id] === 'yes').length; return { held: mine.length, came, pct: mine.length ? Math.round((came / mine.length) * 100) : null }; }
function drawMeets() {
  const list = [...D.meets].sort((a, b) => b.d.localeCompare(a.d)), cnt = (m, k) => Object.values(m.att).filter((x) => x === k).length, yr = D.today.slice(0, 4);
  const rows = D.vols.filter((v) => !v.inactive).map((v) => ({ v, a: attOf(v.id) })).filter((x) => x.a.held).sort((x, y) => x.a.pct - y.a.pct);
  $('view').innerHTML = `<div class="head"><p class="note">${list.filter((m) => m.d.startsWith(yr)).length} ישיבות ב-${yr} (מתוכננות 4 בשנה)</p><div class="acts"><button class="go sm" id="addM">ישיבה חדשה</button></div></div>
<div class="card">${list.length ? list.map((m) => `<button class="item" data-m="${m.id}"><b>${E(m.title)}</b><span class="pill ${m.d > D.today ? 'review' : m.summary ? 'approved' : 'missing'}">${m.d > D.today ? 'מתוכננת' : m.summary ? 'סוכמה' : 'חסר סיכום'}</span><span class="meta">${heDate(m.d)}${m.time ? ' · ' + m.time : ''}${m.place ? ' · ' + E(m.place) : ''}${Object.keys(m.att).length ? ` · נכחו ${cnt(m, 'yes')} מתוך ${Object.keys(m.att).length}` : ''}${m.docs.length ? ` · ${m.docs.length} מסמכים` : ''}</span></button>`).join('') : '<p class="empty">עוד אין ישיבות. לכל ישיבה אפשר לרשום סדר יום, סיכום, החלטות ומשימות, לצרף מסמכים ולסמן נוכחות.</p>'}</div>
${rows.length ? `<div class="card"><h2>נוכחות ב-12 החודשים האחרונים</h2><p class="sub">ההתחייבות היא להשתתף בלפחות 50% מהישיבות.</p>${rows.map(({ v, a }) => `<div class="doc"><div><b>${E(v.first)} ${E(v.last)}</b><br><span class="note">${a.came} מתוך ${a.held} ישיבות</span></div><span class="pill ${a.pct >= 50 ? 'approved' : 'rejected'}">${a.pct}%</span></div>`).join('')}<div class="acts" style="margin-top:14px"><button class="sm" id="expM">ייצוא נוכחות ל-CSV</button></div></div>` : ''}`;
  $('view').querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => editMeet(D.meets.find((m) => m.id === b.dataset.m))));
  $('addM').onclick = () => editMeet(null);
  if ($('expM')) $('expM').onclick = () => { const ms = [...D.meets].filter((m) => m.d <= D.today).sort((a, b) => a.d.localeCompare(b.d)), r = [['שם', ...ms.map((m) => `${heDate(m.d)} ${m.title}`), 'נכח/ה', 'מתוך', 'אחוז (12 חודשים)'], ...D.vols.filter((v) => ms.some((m) => m.att[v.id])).map((v) => { const a = attOf(v.id); return [`${v.first} ${v.last}`, ...ms.map((m) => ATT[m.att[v.id]] || ''), a.came, a.held, a.pct ?? '']; })];
    const u = URL.createObjectURL(new Blob(['\ufeff' + r.map((x) => x.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' })); Object.assign(document.createElement('a'), { href: u, download: 'נוכחות בישיבות AB.csv' }).click(); URL.revokeObjectURL(u); };
}
function editMeet(m, keep) {
  const g = (k) => E(keep?.[k] ?? m?.[k] ?? ''), att = keep?.att ?? m?.att ?? {}, vols = D.vols.filter((v) => !v.inactive || m?.att[v.id]).sort((x, y) => (x.first + x.last).localeCompare(y.first + y.last, 'he'));
  open(`<h2 id="dt">${m ? 'ישיבת AB' : 'ישיבה חדשה'}</h2><form id="mf" style="margin-top:16px"><div class="fg">
<label class="w">נושא הישיבה *<input id="m_title" required maxlength="160" value="${g('title')}" placeholder="למשל: ישיבת AB רבעון 1"></label>
<label>תאריך *<input id="m_d" type="date" required value="${g('d')}"></label><label>שעה<input id="m_time" type="time" value="${g('time')}"></label>
<label class="w">מקום או קישור<input id="m_place" maxlength="200" value="${g('place')}" placeholder="Zoom / כתובת"></label>
<label class="w">סדר יום<textarea id="m_agenda" rows="3" maxlength="4000">${g('agenda')}</textarea></label>
<label class="w">סיכום הישיבה<textarea id="m_summary" rows="7" maxlength="20000">${g('summary')}</textarea></label>
<label class="w">החלטות<textarea id="m_decisions" rows="3" maxlength="6000" placeholder="החלטה בכל שורה">${g('decisions')}</textarea></label>
<label class="w">משימות להמשך<textarea id="m_tasks" rows="3" maxlength="6000" placeholder="משימה בכל שורה: מה, מי, עד מתי">${g('tasks')}</textarea></label>
<fieldset class="w"><legend>נוכחות</legend>${vols.length ? `<div class="acts" style="margin:0 0 10px"><button type="button" class="sm" id="m_all">כולם נכחו</button><button type="button" class="sm" id="m_none">ניקוי</button></div>${vols.map((v) => `<div class="doc"><div><b>${E(v.first)} ${E(v.last)}</b></div><select data-att="${v.id}" aria-label="נוכחות ${E(v.first)} ${E(v.last)}"><option value="">לא סומן</option>${Object.entries(ATT).map(([k, t]) => `<option value="${k}" ${att[v.id] === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}` : '<p class="note">אין עדיין חברים פעילים.</p>'}<p class="note" style="margin-top:8px">ברשימה: החברים הפעילים היום. מי שלא סומן לא נספר באחוז הנוכחות.</p></fieldset></div>
<p class="bad" role="alert"></p><div class="acts"><button class="go">שמירה</button><button type="button" data-x>סגירה</button>${m ? '<button type="button" class="danger" id="m_del">מחיקת הישיבה</button>' : ''}</div></form>
${m ? `<div class="blk"><h3>מסמכים (${m.docs.length})</h3>${m.docs.length ? m.docs.map((d) => `<div class="doc"><div>${fileLink(d)}${d.note ? `<br><span class="note">${E(d.note)}</span>` : ''}<br><span class="note">הועלה ${heTime(d.t)} · ${E(d.who)}</span></div><button class="sm danger" data-md="${d.id}">מחיקה</button></div>`).join('') : '<p class="note">עוד אין מסמכים לישיבה (פרוטוקול, מצגת).</p>'}
<div class="inline"><label>קובץ (עד 4MB)<input id="m_file" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.xlsx,.txt"></label><label style="grid-column:span 2">תיאור<input id="m_note" maxlength="300"></label><button class="go" id="m_up">העלאת מסמך</button></div><p class="bad" id="m_derr" role="alert"></p></div>` : '<p class="note" style="margin-top:14px">מסמכים אפשר לצרף אחרי השמירה הראשונה.</p>'}`);
  const body = () => ({ title: $('m_title').value, d: $('m_d').value, time: $('m_time').value, place: $('m_place').value, agenda: $('m_agenda').value, summary: $('m_summary').value, decisions: $('m_decisions').value, tasks: $('m_tasks').value, att: Object.fromEntries([...dlg.querySelectorAll('[data-att]')].filter((x) => x.value).map((x) => [x.dataset.att, x.value])) });
  const setM = (x) => { const i = D.meets.findIndex((y) => y.id === x.id); i < 0 ? D.meets.push(x) : (D.meets[i] = x); };
  if ($('m_all')) { $('m_all').onclick = () => dlg.querySelectorAll('[data-att]').forEach((x) => (x.value = 'yes')); $('m_none').onclick = () => dlg.querySelectorAll('[data-att]').forEach((x) => (x.value = '')); }
  $('mf').onsubmit = async (e) => { e.preventDefault();
    try { const r = m ? await api('admin/meets/' + m.id, 'PUT', body()) : await api('admin/meets', 'POST', body()); setM(r.meet); dlg.close(); tab = 'meets'; draw(); toast(m ? 'הישיבה עודכנה' : 'הישיבה נוספה'); } catch (x) { $('mf').querySelector('.bad').textContent = x.message; } };
  if (!m) return;
  // uploading or deleting a paper redraws the window: what was typed and not saved yet stays
  const again = (r) => { const k = body(); setM(r.meet); editMeet(r.meet, k); };
  $('m_del').onclick = () => armed($('m_del')) && busy($('m_del'), async () => { await api('admin/meets/' + m.id, 'DELETE'); D.meets = D.meets.filter((x) => x.id !== m.id); dlg.close(); draw(); toast('הישיבה נמחקה'); });
  $('m_up').onclick = () => busy($('m_up'), async () => { $('m_derr').textContent = ''; try { const file = await fileOf($('m_file')); if (!file) throw new Error('צריך לבחור קובץ'); again(await api(`admin/meets/${m.id}/docs`, 'POST', { file, note: $('m_note').value })); toast('המסמך הועלה'); } catch (x) { $('m_derr').textContent = x.message; } });
  dlg.querySelectorAll('[data-md]').forEach((b) => (b.onclick = () => armed(b) && busy(b, async () => again(await api(`admin/meets/${m.id}/docs/${b.dataset.md}`, 'DELETE')))));
}

const AST = { planned: 'מתוכננת', active: 'בביצוע', done: 'הסתיימה', cancelled: 'בוטלה' }, ACL = { planned: 'review', active: 'new', done: 'approved', cancelled: 'cancelled' };
let afilter = 'all';
function drawActs() {
  const name = (id) => { const v = D.vols.find((x) => x.id === id); return v ? `${v.first} ${v.last}` : null; }, when = (a) => a.actStart || a.planStart || '';
  const list = D.acts.filter((a) => afilter === 'all' || a.status === afilter).sort((a, b) => when(b).localeCompare(when(a)) || b.created - a.created);
  $('view').innerHTML = `<div class="head"><div class="chips">${[['all', 'הכול'], ...Object.entries(AST)].map(([k, t]) => `<button data-f="${k}" aria-pressed="${afilter === k}">${t} (${D.acts.filter((a) => k === 'all' || a.status === k).length})</button>`).join('')}</div><div class="acts"><button class="go sm" id="addA">פעילות חדשה</button></div></div>
<div class="card">${list.length ? list.map((a) => `<button class="item" data-a="${a.id}"><b>${E(a.title)}</b><span class="pill ${ACL[a.status]}">${AST[a.status]}</span><span class="meta">${E([a.cat, a.item].filter(Boolean).join(' · ') || 'ללא קטגוריה')} · ${when(a) ? heDate(when(a)) + (a.actEnd || a.planEnd ? ' עד ' + heDate(a.actEnd || a.planEnd) : '') : 'בלי תאריך'} · ${a.members.map(name).filter(Boolean).join(', ') || 'אין משובצים'}</span></button>`).join('') : `<p class="empty">${D.acts.length ? 'אין פעילויות בסינון הזה.' : 'עוד אין פעילויות. פעילות שמסתיימת נרשמת אוטומטית לכל מי ששובץ אליה, ומשפיעה על צבע החברות ועל טופס החידוש שלו.'}</p>`}</div>`;
  $('view').querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { afilter = b.dataset.f; drawActs(); }));
  $('view').querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => editAct(D.acts.find((a) => a.id === b.dataset.a))));
  $('addA').onclick = () => editAct(null);
}
function editAct(a) {
  const g = (k) => E(a?.[k] ?? ''), cats = D.config.cats, vols = D.vols.filter((v) => !v.inactive || a?.members.includes(v.id)).sort((x, y) => (x.first + x.last).localeCompare(y.first + y.last, 'he'));
  const items = (c) => `<option value="">בחירה</option>${(c === 'פעילויות אקסטרה' ? D.config.extras : cats.find((x) => x.name === c)?.items || []).map((i) => `<option ${a?.item === i ? 'selected' : ''}>${E(i)}</option>`).join('')}`;
  open(`<h2 id="dt">${a ? 'עריכת פעילות' : 'פעילות חדשה'}</h2><form id="af" style="margin-top:16px"><div class="fg">
<label class="w">שם הפעילות *<input id="a_title" required maxlength="160" value="${g('title')}" placeholder="למשל: כתיבת שאלות לבחינת CTFL, מחזור אביב"></label>
<label>קטגוריה<select id="a_cat"><option value="">ללא</option>${[...cats.map((c) => c.name), 'פעילויות אקסטרה'].map((n) => `<option ${a?.cat === n ? 'selected' : ''}>${E(n)}</option>`).join('')}</select></label><label>תחום<select id="a_item">${items(a?.cat)}</select></label>
<label>התחלה מתוכננת<input id="a_planStart" type="date" value="${g('planStart')}"></label><label>סיום מתוכנן<input id="a_planEnd" type="date" value="${g('planEnd')}"></label>
<label>התחלה בפועל<input id="a_actStart" type="date" value="${g('actStart')}"></label><label>סיום בפועל<input id="a_actEnd" type="date" value="${g('actEnd')}"></label>
<label>סטטוס<select id="a_status">${Object.entries(AST).map(([k, t]) => `<option value="${k}" ${(a?.status || 'planned') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>שעות לכל משתתף (לא חובה)<input id="a_hours" type="number" min="0" max="1000" step="0.5" inputmode="decimal" value="${a?.hours || ''}"></label>
<fieldset class="w"><legend>מי משובץ?</legend><div class="pick">${vols.map((v) => `<label class="tick"><input type="checkbox" name="a_m" value="${v.id}" ${a?.members.includes(v.id) ? 'checked' : ''}><span>${E(v.first)} ${E(v.last)}</span></label>`).join('') || '<p class="note">אין עדיין כרטיסי מתנדבים.</p>'}</div></fieldset>
<label class="w">הערות<textarea id="a_notes" rows="3" maxlength="2000">${g('notes')}</textarea></label></div>
<p class="note" style="margin-top:8px">כשהסטטוס הוא "בביצוע" או "הסתיימה", הפעילות נרשמת לכל המשובצים: בכרטיס, באזור האישי, בצבע החברות ובטופס החידוש.</p>
<p class="bad" role="alert"></p><div class="acts"><button class="go">שמירה</button><button type="button" data-x>ביטול</button>${a ? '<button type="button" class="danger" id="a_del">מחיקת הפעילות</button>' : ''}</div></form>`);
  $('a_cat').onchange = () => ($('a_item').innerHTML = items($('a_cat').value));
  $('af').onsubmit = async (e) => { e.preventDefault(); const b = Object.fromEntries(['title', 'cat', 'item', 'planStart', 'planEnd', 'actStart', 'actEnd', 'status', 'hours', 'notes'].map((k) => [k, $('a_' + k).value.trim()])); b.members = [...dlg.querySelectorAll('[name=a_m]:checked')].map((x) => x.value);
    try { const r = a ? await api('admin/acts/' + a.id, 'PUT', b) : await api('admin/acts', 'POST', b); const i = D.acts.findIndex((x) => x.id === r.act.id); i < 0 ? D.acts.push(r.act) : (D.acts[i] = r.act); dlg.close(); tab = 'acts'; draw(); toast(a ? 'הפעילות עודכנה' : 'הפעילות נוספה'); } catch (x) { $('af').querySelector('.bad').textContent = x.message; } };
  if (a) $('a_del').onclick = () => armed($('a_del')) && busy($('a_del'), async () => { await api('admin/acts/' + a.id, 'DELETE'); D.acts = D.acts.filter((x) => x.id !== a.id); dlg.close(); draw(); toast('הפעילות נמחקה'); });
}

// ---------- import of existing members ----------
const COLS = { first: ['שם פרטי', 'first'], last: ['שם משפחה', 'last'], name: ['שם מלא', 'שם', 'name'], email: ['דוא', 'מייל', 'email', 'mail'], phone: ['טלפון', 'נייד', 'phone', 'mobile'], work: ['מקום עבודה', 'חברה', 'company', 'work'], role: ['תפקיד', 'role', 'title'], since: ['הצטרפות', 'חבר מ', 'חברה מ', 'since', 'joined'], until: ['תוקף', 'until', 'expiry'] };
const asDate = (x) => { if (x == null || x === '') return ''; if (x instanceof Date) return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; if (typeof x === 'number' && x > 20000 && x < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(x) * 864e5).toISOString().slice(0, 10); const s = String(x).trim(); let m; if (/^\d{4}$/.test(s)) return s + '-01-01'; if (/^\d{5}$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + +s * 864e5).toISOString().slice(0, 10); if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return s; };
function csv(t) { const rows = []; let row = [], c = '', inq = false; t = t.replace(/^\ufeff/, '').replace(/^## .*\r?\n/, ''); const l1 = t.split('\n')[0], sep = [',', '\t', ';'].sort((a, b) => l1.split(b).length - l1.split(a).length)[0]; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (inq) { if (ch === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') inq = false; else c += ch; } else if (ch === '"' && c === '') inq = true; else if (ch === sep) { row.push(c); c = ''; } else if (ch === '\n') { row.push(c); rows.push(row); row = []; c = ''; } else if (ch !== '\r') c += ch; } if (c || row.length) { row.push(c); rows.push(row); } return rows; }
const loadXlsx = () => window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => no(new Error('לא הצלחנו לטעון את קורא ה-Excel. אפשר לשמור את הקובץ כ-CSV ולנסות שוב')); document.head.append(s); });
function importer() {
  open(`<h2 id="dt">ייבוא חברים קיימים</h2><p class="sub">אפשר להעלות את גיליון התשובות של Google Forms כמו שהוא (Excel או CSV), והמערכת תזהה אותו. לרשימת חברים רגילה: קובץ Excel או CSV עם שורת כותרות. העמודות שמזוהות: שם פרטי, שם משפחה (או שם מלא), דוא"ל, טלפון, מקום עבודה, תפקיד, תאריך הצטרפות, תוקף. תאריך הצטרפות הוא חובה, ואפשר לכתוב גם שנה בלבד.</p>
<label style="margin-top:14px">קובץ<input id="if" type="file" accept=".xlsx,.xls,.csv"></label><p class="bad" role="alert"></p><div id="prev"></div><div class="acts" style="margin-top:16px"><button class="go" id="ig" disabled>ייבוא</button><button data-x>סגירה</button></div>`);
  let rows = [], mode = 'members';
  /** The answers sheet of the old Google Form: one row per answer, some people answered in several years. */
  function forms(t) {
    const h = t[0].map((x) => String(x)), all = (n) => h.map((x, i) => (x.includes(n) ? i : -1)).filter((i) => i >= 0), one = (n) => all(n)[0] ?? -1;
    const c = { t: 0, first: one('שם פרטי'), last: one('שם משפחה'), work: one('מקום עבודה נוכחי'), role: one('תפקיד'), email: one('דוא'), phone: one('טלפון'), kind: one('מועמדות AB'), joinYear: one('שנת הצטרפות'), prevItcb: one('פעילויות קודמות ב-ITCB'), prevIstqb: one('פעילויות קודמות ב-ISTQB'), contribute: one('היכן לדעתך'), heard: one('מהיכן שמעת'), heardOther: one('מקור שלא'), recommender: one('ממליץ'), hours: one('השקעת זמן'), cv: one('קו"ח'), manifest: one('מניפסט') };
    const wI = all('פעילויות רצויות מבחינתך ב-ITCB'), wQ = all('פעילויות רצויות מבחינתך ב-ISTQB'), cm = all('מתחייב');
    const s = (r, i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : ''), L = (v) => v.split(/,\s+/).map((x) => x.trim()).filter(Boolean), pick = (r, cols, d = 0) => { for (const i of cols) if (s(r, i + d) || s(r, i)) return s(r, i + d); return ''; };
    rows = t.slice(1).filter((r) => r[0] !== '' && r[0] != null).map((r) => ({ t: String(r[0] instanceof Date ? r[0].toISOString() : r[0]), d: asDate(r[0] instanceof Date || typeof r[0] === 'number' ? r[0] : String(r[0]).split(' ')[0]), first: s(r, c.first), last: s(r, c.last), work: s(r, c.work), role: s(r, c.role), email: s(r, c.email), phone: s(r, c.phone), kind: s(r, c.kind).includes('חידוש') ? 'renew' : 'new', joinYear: s(r, c.joinYear),
      prevItcb: L(s(r, c.prevItcb)), prevItcbOther: s(r, c.prevItcb + 1), prevIstqb: L(s(r, c.prevIstqb)), contribute: s(r, c.contribute), heard: L(s(r, c.heard)), heardOther: s(r, c.heardOther), recommender: s(r, c.recommender), hours: s(r, c.hours), cv: s(r, c.cv), manifest: s(r, c.manifest),
      wantItcb: L(pick(r, wI)), wantItcbOther: pick(r, wI, 1), wantIstqb: L(pick(r, wQ)), wantIstqbOther: pick(r, wQ, 1), commit: cm.some((i) => s(r, i)) }));
    if (!rows.length) throw new Error('בקובץ אין תשובות');
    mode = 'forms'; const people = new Set(rows.map((r) => r.email.toLowerCase() || r.first + r.last)).size, years = [...new Set(rows.map((r) => r.d.slice(0, 4)))].sort();
    $('prev').innerHTML = `<p style="margin:12px 0 6px"><b>זוהה גיליון התשובות של Google Forms:</b> ${rows.length} תשובות של כ-${people} אנשים, מהשנים ${years[0]}–${years.at(-1)}.</p><p class="note">כל תשובה תיכנס כבקשה מאושרת, ולכל אדם ייפתח כרטיס אחד עם ההיסטוריה שלו לפי שנים. קו"ח ומניפסט יופיעו כקישורים ל-Google Drive.</p>
<label style="margin-top:12px">עד מתי החברות בתוקף, לפי הטופס האחרון של כל אחד?<select id="rule"><option value="date">תאריך אחד לכל החברים הנוכחיים</option><option value="old">עד סוף השנה שאחרי הטופס (שנתיים קלנדריות)</option><option value="year">תקופת חברות מלאה (${TERM()}) מיום הטופס</option></select></label><label id="untilBox" style="margin-top:10px">החברות בתוקף עד<input id="until" type="date" value="2027-01-31"></label><p class="note" id="untilNote">מי שהטופס האחרון שלו מ-2022–2023 ולא חידש יסומן "פג תוקף".</p>
<label style="margin-top:12px">מי פעיל היום? (לא חובה: מייל או שם מלא בכל שורה. כל השאר יסומנו "לא פעיל", והכרטיס וההיסטוריה שלהם נשמרים)<textarea id="active" rows="4" dir="auto"></textarea></label>
<div class="scroll" style="margin-top:10px"><table><thead><tr><th>תאריך</th><th>שם</th><th>סוג</th><th>שנת הצטרפות</th></tr></thead><tbody>${rows.slice(0, 6).map((r) => `<tr><td>${E(heDate(r.d))}</td><td>${E(r.first)} ${E(r.last)}</td><td>${r.kind === 'new' ? 'מועמדות ראשונה' : 'חידוש'}</td><td>${E(r.joinYear)}</td></tr>`).join('')}</tbody></table></div>`;
    $('rule').onchange = () => { $('untilBox').hidden = $('untilNote').hidden = $('rule').value !== 'date'; };
    $('ig').disabled = false;
  }
  $('if').onchange = async () => { const bad = dlg.querySelector('.bad'); bad.textContent = ''; rows = []; mode = 'members'; $('ig').disabled = true; $('prev').innerHTML = '';
    try { const f = $('if').files[0]; if (!f) return; let t;
      if (/\.csv$/i.test(f.name)) t = csv(await f.text()); else { await loadXlsx(); const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true }); t = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }
      t = t.filter((r) => r.some((c) => String(c).trim())); if (t.length < 2) throw new Error('בקובץ אין שורות נתונים');
      if (String(t[0][0]).includes('חותמת זמן')) return forms(t);
      const head = t[0].map((h) => String(h).trim().toLowerCase()), at = Object.fromEntries(Object.entries(COLS).map(([k, names]) => [k, head.findIndex((h) => names.some((n) => h.includes(n)))]));
      if (at.first >= 0 && at.name === at.first) at.name = -1;
      if (at.since < 0) throw new Error('לא מצאנו עמודה של תאריך הצטרפות');
      if (at.first < 0 && at.name < 0) throw new Error('לא מצאנו עמודה של שם');
      rows = t.slice(1).map((r) => { const g = (k) => (at[k] >= 0 ? String(r[at[k]] instanceof Date ? asDate(r[at[k]]) : r[at[k]] ?? '').trim() : ''); let first = g('first'), last = g('last'); if (!first && at.name >= 0) { const p = g('name').split(/\s+/); first = p.shift() || ''; last = p.join(' '); } return { first, last, email: g('email'), phone: g('phone'), work: g('work'), role: g('role'), since: asDate(at.since >= 0 ? r[at.since] : ''), until: asDate(at.until >= 0 ? r[at.until] : '') }; });
      $('prev').innerHTML = `<p class="note" style="margin:12px 0 6px">${rows.length} שורות. תצוגה מקדימה:</p><div class="scroll"><table><thead><tr><th>שם</th><th>דוא"ל</th><th>הצטרפות</th><th>תוקף</th></tr></thead><tbody>${rows.slice(0, 8).map((r) => `<tr><td>${E(r.first)} ${E(r.last)}</td><td dir="ltr">${E(r.email)}</td><td>${E(heDate(r.since))}</td><td>${E(heDate(r.until) || TERM() + ' מההצטרפות')}</td></tr>`).join('')}</tbody></table></div>`; $('ig').disabled = false;
    } catch (e) { bad.textContent = e.message; } };
  $('ig').onclick = () => busy($('ig'), async () => {
    if (mode === 'forms') { const r = await api('admin/import-forms', 'POST', { rows, rule: $('rule').value, until: $('until').value, active: $('active').value.split('\n').map((x) => x.trim()).filter(Boolean) }); await load(); tab = 'vols'; draw(); return open(`<h2 id="dt">הייבוא הסתיים</h2><p class="sub">נכנסו ${r.added} תשובות. נפתחו ${r.cards} כרטיסים חדשים${r.updated ? ` ועודכנו ${r.updated} כרטיסים קיימים` : ''}. ${r.inactive ? `${r.inactive} סומנו "לא פעיל". ` : ''}${r.expired ? `ב-${r.expired} כרטיסים התוקף כבר פג, והם מסומנים "פג תוקף".` : ''}</p>${r.skipped.length ? `<p class="note" style="margin-top:10px">${r.skipped.length} שורות דולגו:</p><ul class="note">${r.skipped.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : ''}<div class="acts" style="margin-top:16px"><button data-x class="go">סגירה</button></div>`); }
    const r = await api('admin/import', 'POST', { rows }); await load(); tab = 'vols'; draw(); open(`<h2 id="dt">הייבוא הסתיים</h2><p class="sub">נוספו ${r.added} כרטיסים.${r.skipped.length ? ` ${r.skipped.length} שורות דולגו:` : ''}</p>${r.skipped.length ? `<ul class="note">${r.skipped.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : ''}<div class="acts" style="margin-top:16px"><button data-x class="go">סגירה</button></div>`); });
}

// ---------- settings ----------
const FIELD_ORDER = [['first', 'all', 1], ['last', 'all', 1], ['work', 'all'], ['role', 'all'], ['email', 'all', 1], ['phone', 'all'], ['kind', 'all', 1], ['joinYear', 'all'], ['wantItcb', 'all'], ['wantExtra', 'all'], ['commit', 'all'], ['m1', 'new'], ['m2', 'new'], ['m3', 'new'], ['m4', 'new'], ['m5', 'new'], ['cert', 'new'], ['heard', 'new'], ['recommender', 'new'], ['hours', 'new'], ['cv', 'new'], ['wantIstqb', 'new'], ['prevItcb', 'renew'], ['prevDetail', 'renew'], ['prevIstqb', 'renew'], ['contribute', 'renew']];
const LISTS = [['hours', 'השקעת זמן שבועית'], ['heard', 'מהיכן שמעת על ITCB'], ['istqb', 'פעילויות ב-ISTQB'], ['commit', 'סעיפי ההתחייבות'], ['docCats', 'סוגי מסמכים בכרטיס']];
function drawSettings() {
  const c = D.config;
  $('view').innerHTML = `<form id="sf"><div class="card"><h2>הטופס</h2><label class="tick q"><input type="checkbox" id="s_open" ${c.open ? 'checked' : ''}><span>הטופס פתוח להגשות</span></label>
<div class="fg q"><label>תקופת חברות<select id="s_term">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${c.term === n ? 'selected' : ''}>${{ 1: 'שנה', 2: 'שנתיים' }[n] || n + ' שנים'}</option>`).join('')}</select></label><span></span>
<label>כחול: חודשים בלי פעילות<input id="s_hb" type="number" min="0" max="36" value="${c.health.blue}"></label><label>צהוב: חודשים בלי פעילות<input id="s_hy" type="number" min="0" max="36" value="${c.health.yellow}"></label>
<label>אדום: חודשים לפני סוף החברות<input id="s_hr" type="number" min="0" max="36" value="${c.health.red}"></label></div><p class="note">צבע החברות: ירוק כשיש פעילות לאחרונה, כחול ואז צהוב כשעובר זמן בלי פעילות רשומה, ואדום כשהחברות עומדת להסתיים או הסתיימה. שינוי תקופת החברות חל על אישורים וחידושים מעכשיו, ולא משנה תאריכים קיימים.</p>
<label class="q">טקסט הפתיחה בטופס<textarea id="s_intro" rows="3" maxlength="1000">${E(c.intro)}</textarea></label>
<label class="q">מייל להתראה על בקשה חדשה (שורה לכל כתובת)<textarea id="s_notify" rows="2" dir="ltr">${E(c.notify.join('\n'))}</textarea></label><p class="note">${D.mail ? 'בלי כתובת, ההתראה נשלחת למנהל הראשי.' : 'שליחת מיילים עוד לא מחוברת. צריך להגדיר BREVO_API_KEY או RESEND_API_KEY ב-Netlify.'}</p></div>
<div class="card"><h2>שדות הטופס</h2><p class="sub">לכל שדה אפשר לשנות כותרת, לקבוע אם חובה לענות עליו, לשכפל אותו או להסיר אותו מהטופס. אפשר גם להוסיף שדות חדשים. שם, דוא"ל וסוג הבקשה תמיד בטופס ותמיד חובה, כי המערכת לא יכולה לעבוד בלעדיהם. השינויים נשמרים בלחיצה על "שמירת ההגדרות".</p><div id="fieldsBox"></div></div>
<div class="card"><h2>תחומי התנדבות ב-ITCB</h2><p class="sub">שם קטגוריה בשורה משלה, ומתחתיה תת-קטגוריות, כל אחת בשורה שמתחילה במקף. בטופס, סימון קטגוריה פותח את התת-קטגוריות שלה. הרשימה משמשת גם ל"פעילויות קודמות" וגם ל"תחומים רצויים".</p>
<label class="q">קטגוריות ותת-קטגוריות<textarea id="s_cats" rows="${Math.min(26, c.cats.reduce((n, x) => n + x.items.length + 2, 0))}">${E(c.cats.map((x) => x.name + '\n' + x.items.map((i) => '- ' + i).join('\n')).join('\n\n'))}</textarea></label>
<label class="q">פעילויות אקסטרה (שורה לכל פעילות). רשימת סימון בטופס, לא חובה<textarea id="s_extras" rows="${Math.max(3, c.extras.length + 1)}">${E(c.extras.join('\n'))}</textarea></label></div>
<div class="card"><h2>רשימות הבחירה</h2><p class="sub">שורה לכל אפשרות. השינוי מופיע מיד בטופס.</p>${LISTS.map(([k, t]) => `<label class="q">${t}<textarea id="s_${k}" rows="${Math.min(10, c[k].length + 1)}">${E(c[k].join('\n'))}</textarea></label>`).join('')}
<p class="bad" role="alert"></p><button class="go" id="saveSet">שמירת ההגדרות</button></div></form>`;
  // ---- fields editor: the lists live here until the settings are saved
  const WHO = { all: 'לכולם', new: 'הצטרפות בלבד', renew: 'חידוש בלבד' }, TYPE = { text: 'טקסט קצר', long: 'טקסט ארוך', select: 'בחירה אחת מרשימה', multi: 'בחירה מרובה' };
  const fs = FIELD_ORDER.map(([k, who, lock]) => ({ k, who, lock: !!lock, ...c.fields[k] })), cs = (c.custom || []).map((x) => ({ ...x, options: [...x.options] }));
  const likeBuiltIn = (k) => (['m1', 'm2', 'm3', 'm4', 'm5', 'contribute'].includes(k) ? ['long', []] : k === 'hours' ? ['select', c.hours] : k === 'heard' ? ['multi', c.heard] : ['wantIstqb', 'prevIstqb'].includes(k) ? ['multi', c.istqb] : ['wantItcb', 'prevItcb'].includes(k) ? ['multi', c.wantItcb] : k === 'wantExtra' ? ['multi', c.extras] : k === 'cert' ? ['select', ['כן', 'לא']] : k === 'commit' ? ['select', ['מאשר/ת', 'לא מאשר/ת']] : ['text', []]);
  const newId = () => 'c' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  const sync = () => { for (const f of fs) { const l = $('fieldsBox').querySelector(`[data-fl="${f.k}"]`); if (l) { f.label = l.value; f.req = $('fieldsBox').querySelector(`[data-fr="${f.k}"]`).checked; } }
    for (const x of cs) { const g = (a) => $('fieldsBox').querySelector(`[data-c${a}="${x.id}"]`); if (!g('l')) continue; x.label = g('l').value; x.req = g('r').checked; x.type = g('t').value; x.who = g('w').value; x.options = g('o').value.split('\n').map((y) => y.trim()).filter(Boolean); } };
  const drawFields = () => { $('fieldsBox').innerHTML = Object.entries(WHO).map(([w, t]) => `<h3 style="margin-top:18px">${t}</h3>${fs.filter((f) => f.who === w).map((f) => `<div class="frow ${f.off ? 'off' : ''}"><label>כותרת${f.off ? ' (הוסר מהטופס)' : ''}<input data-fl="${f.k}" maxlength="300" value="${E(f.label)}"></label><label class="tick"><input type="checkbox" data-fr="${f.k}" ${f.req && !f.off ? 'checked' : ''} ${f.lock || f.off ? 'disabled' : ''}><span>חובה</span></label><div class="acts w"><button type="button" class="sm" data-dup="${f.k}">שכפול</button>${f.lock ? '' : `<button type="button" class="sm ${f.off ? '' : 'danger'}" data-off="${f.k}">${f.off ? 'החזרה לטופס' : 'הסרה מהטופס'}</button>`}</div></div>`).join('')}
${cs.filter((x) => x.who === w).map((x) => `<div class="frow new"><label>כותרת (שדה שהוספת)<input data-cl="${x.id}" maxlength="300" value="${E(x.label)}"></label><label class="tick"><input type="checkbox" data-cr="${x.id}" ${x.req ? 'checked' : ''}><span>חובה</span></label><div class="inline w" style="margin:0"><label>סוג<select data-ct="${x.id}">${Object.entries(TYPE).map(([k, v]) => `<option value="${k}" ${x.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>מי רואה<select data-cw="${x.id}">${Object.entries(WHO).map(([k, v]) => `<option value="${k}" ${x.who === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label style="grid-column:1/-1" ${['select', 'multi'].includes(x.type) ? '' : 'hidden'}>אפשרויות (שורה לכל אפשרות)<textarea data-co="${x.id}" rows="${Math.max(2, x.options.length + 1)}">${E(x.options.join('\n'))}</textarea></label></div><div class="acts w"><button type="button" class="sm" data-cdup="${x.id}">שכפול</button><button type="button" class="sm danger" data-cdel="${x.id}">מחיקה</button></div></div>`).join('')}`).join('') + `<div class="acts" style="margin-top:16px"><button type="button" class="go sm" id="addField">הוספת שדה חדש</button></div>`;
    const B = $('fieldsBox'), on = (sel, fn) => B.querySelectorAll(sel).forEach((b) => (b.onclick = () => { sync(); fn(b); drawFields(); }));
    on('[data-off]', (b) => { const f = fs.find((y) => y.k === b.dataset.off); f.off = !f.off; });
    on('[data-dup]', (b) => { const f = fs.find((y) => y.k === b.dataset.dup), [type, options] = likeBuiltIn(f.k); cs.push({ id: newId(), label: f.label + ' (העתק)', type, options: [...options], req: f.req, who: f.who }); });
    on('[data-cdup]', (b) => { const x = cs.find((y) => y.id === b.dataset.cdup); cs.splice(cs.indexOf(x) + 1, 0, { ...x, id: newId(), label: x.label + ' (העתק)', options: [...x.options] }); });
    on('[data-cdel]', (b) => { cs.splice(cs.findIndex((y) => y.id === b.dataset.cdel), 1); });
    on('#addField', () => { cs.push({ id: newId(), label: 'שדה חדש', type: 'text', options: [], req: false, who: 'all' }); });
    B.querySelectorAll('[data-ct]').forEach((x) => (x.onchange = () => { sync(); drawFields(); })); B.querySelectorAll('[data-cw]').forEach((x) => (x.onchange = () => { sync(); drawFields(); })); };
  drawFields();
  $('sf').onsubmit = async (e) => { e.preventDefault(); sync(); const L = (k) => $('s_' + k).value.split('\n').map((x) => x.trim()).filter(Boolean);
    const cats = []; for (const l of $('s_cats').value.split('\n').map((x) => x.trim()).filter(Boolean)) { if (/^[-–•*]/.test(l)) { if (!cats.length) return ($('sf').querySelector('.bad').textContent = 'תת-קטגוריה צריכה לבוא אחרי שורה עם שם קטגוריה'); cats.at(-1).items.push(l.replace(/^[-–•*]\s*/, '')); } else cats.push({ name: l, items: [] }); }
    try { D.config = (await api('admin/config', 'PUT', { cats, term: +$('s_term').value, health: { blue: +$('s_hb').value, yellow: +$('s_hy').value, red: +$('s_hr').value }, extras: L('extras'), fields: Object.fromEntries(fs.map((f) => [f.k, { label: f.label, req: f.req, off: !!f.off }])), custom: cs, open: $('s_open').checked, intro: $('s_intro').value, notify: L('notify'), ...Object.fromEntries(LISTS.map(([k]) => [k, L(k)])) })).config; toast('ההגדרות נשמרו'); $('sf').querySelector('.bad').textContent = ''; } catch (x) { $('sf').querySelector('.bad').textContent = x.message; } };
}

// ---------- managers ----------
async function drawUsers() {
  const { users } = await api('admin/users');
  $('view').innerHTML = `<div class="card"><h2>מנהלים</h2><p class="sub">כל מנהל רואה ומנהל הכול.</p>${users.map((u) => `<div class="doc"><div><b>${E(u.name)}</b> ${u.email === me.email ? '<span class="pill">אני</span>' : ''}<br><span dir="ltr">${E(u.email)}</span><br><span class="note">${u.lastLogin ? 'כניסה אחרונה ' + heTime(u.lastLogin) : 'עוד לא נכנס/ה'}</span></div>${u.email === me.email ? '' : `<div class="acts"><button class="sm" data-reset="${E(u.email)}">איפוס סיסמה</button><button class="sm danger" data-rm="${E(u.email)}">הסרה</button></div>`}</div>`).join('')}
<label style="margin-bottom:10px">בחירה ממתנדב פעיל<select id="uv"><option value="">מנהל חדש (הקלדת שם ואימייל)</option>${D.vols.filter((v) => !v.inactive && v.email && !users.some((u) => u.email === v.email)).sort((x, y) => (x.first + x.last).localeCompare(y.first + y.last, 'he')).map((v) => `<option value="${v.id}">${E(v.first)} ${E(v.last)} · ${E(v.email)}</option>`).join('')}</select></label>
<form id="uf" class="inline"><label>שם<input id="un" required maxlength="60"></label><label>אימייל<input id="ue" type="email" dir="ltr" required></label><button class="go">הוספת מנהל</button></form><p class="bad" role="alert"></p></div>`;
  const pw = (t, p) => open(`<h2 id="dt">${t}</h2><p class="sub">זו סיסמה זמנית. צריך להעביר אותה למנהל/ת, ובכניסה הראשונה תתבקש בחירה של סיסמה חדשה. הסיסמה מוצגת רק עכשיו.</p><p style="margin:16px 0"><span class="pw">${E(p)}</span></p><div class="acts"><button class="go" id="cpw">העתקה</button><button data-x>סגירה</button></div>`) || ($('cpw').onclick = () => navigator.clipboard.writeText(p).then(() => toast('הסיסמה הועתקה')));
  $('uv').onchange = () => { const v = D.vols.find((x) => x.id === $('uv').value); $('un').value = v ? `${v.first} ${v.last}` : ''; $('ue').value = v ? v.email : ''; };
  $('uf').onsubmit = async (e) => { e.preventDefault(); try { const r = await api('admin/users', 'POST', { name: $('un').value, email: $('ue').value }); await drawUsers(); pw('המנהל/ת נוסף/ה', r.password); } catch (x) { $('view').querySelector('.bad').textContent = x.message; } };
  $('view').querySelectorAll('[data-reset]').forEach((b) => (b.onclick = () => armed(b) && busy(b, async () => pw('הסיסמה אופסה', (await api(`admin/users/${encodeURIComponent(b.dataset.reset)}/reset`, 'POST', {})).password))));
  $('view').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => armed(b) && busy(b, async () => { await api('admin/users/' + encodeURIComponent(b.dataset.rm), 'DELETE'); drawUsers(); })));
}
boot();
