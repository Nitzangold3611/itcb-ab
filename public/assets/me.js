// The personal area of an approved member: membership, colour, history, activities, renewal.
import { $, E, api, toast, heDate, heTime } from './shared.js';

const app = $('app'), t = new URLSearchParams(location.search).get('t');
const COLOR = { green: ['#0b6b3a', 'ירוק'], blue: ['#1d4ed8', 'כחול'], yellow: ['#b58900', 'צהוב'], red: ['#b3261e', 'אדום'], off: ['#9aa0c2', 'לא פעיל'] };
const ATT = { yes: 'נכחת', no: 'נעדרת', excused: 'הודעת מראש' }, KIND = { new: 'בקשת הצטרפות', renew: 'בקשת חידוש' }, ST = { new: 'התקבלה', review: 'בבדיקה', missing: 'חסרים פרטים' };

async function boot() {
  if (t) return choose();
  try { draw((await api('m/me')).me); } catch (e) { e.status === 401 ? login() : (app.innerHTML = `<div class="card"><p class="bad">${E(e.message)}</p><button onclick="location.reload()">ניסיון נוסף</button></div>`); }
}

function login(note = '') {
  $('who').innerHTML = '';
  app.innerHTML = `<div class="card login"><h1>כניסה לאזור האישי</h1><p class="sub">לחברי קבוצת ה-AB של ITCB.</p>${note ? `<p class="commit">${E(note)}</p>` : ''}
<form id="lf"><label>כתובת דוא"ל<input id="le" type="email" dir="ltr" required autocomplete="username"></label><label>סיסמה<input id="lp" type="password" dir="ltr" required autocomplete="current-password"></label><p class="bad" role="alert"></p><button class="go">כניסה</button></form>
<p class="note" style="margin-top:16px"><button class="sm" id="fg">שכחתי סיסמה / עוד לא בחרתי סיסמה</button></p></div>`;
  $('lf').onsubmit = async (e) => { e.preventDefault(); try { await api('m/login', 'POST', { email: $('le').value, password: $('lp').value }); boot(); } catch (x) { app.querySelector('.bad').textContent = x.message; } };
  $('fg').onclick = async () => { const bad = app.querySelector('.bad'), email = $('le').value.trim(); bad.textContent = ''; if (!email) return (bad.textContent = 'צריך להקליד את כתובת הדוא"ל, ואז ללחוץ שוב');
    try { await api('m/forgot', 'POST', { email }); login('אם לכתובת הזו יש אזור אישי, שלחנו אליה עכשיו קישור לבחירת סיסמה. הקישור עובד פעם אחת.'); } catch (x) { bad.textContent = x.message; } };
}

// Arrived from the invitation (or "forgot password") link: choose a password, and you are in.
function choose() {
  app.innerHTML = `<div class="card login"><h1>בחירת סיסמה</h1><p class="sub">הסיסמה היא לאזור האישי שלך בקבוצת ה-AB. אחר כך נכנסים עם כתובת הדוא"ל והסיסמה.</p>
<form id="cf"><label>סיסמה חדשה (10 תווים לפחות)<input id="c1" type="password" dir="ltr" required minlength="10" autocomplete="new-password"></label><label>שוב הסיסמה<input id="c2" type="password" dir="ltr" required autocomplete="new-password"></label><p class="bad" role="alert"></p><button class="go">שמירה וכניסה</button></form></div>`;
  $('cf').onsubmit = async (e) => { e.preventDefault(); const bad = app.querySelector('.bad'); if ($('c1').value !== $('c2').value) return (bad.textContent = 'הסיסמאות לא זהות');
    try { await api('m/set', 'POST', { t, password: $('c1').value }); history.replaceState(null, '', '/me'); location.reload(); } catch (x) { bad.textContent = x.message; } };
}

function draw(m) {
  $('who').innerHTML = `<span>${E(m.first)} ${E(m.last)}</span><button class="sm" id="out">יציאה</button>`;
  $('out').onclick = async () => { await api('m/logout', 'POST', {}); login(); };
  const h = m.health, [col, name] = COLOR[h.color], hours = m.done.reduce((s, x) => s + (x.hours || 0), 0);
  app.innerHTML = `<h1>שלום ${E(m.first)}</h1>
<div class="card" style="border-inline-start:8px solid ${col}"><div class="head"><h2>חידוש חברות</h2><span class="pill" style="background:${col};color:#fff">${name}</span></div>
<p>${E(h.text)}.</p>
<div class="stats" style="margin-top:14px"><div class="stat"><b>${heDate(m.since)}</b><span>חבר/ה ב-AB מאז</span></div><div class="stat"><b>${heDate(m.until)}</b><span>החברות בתוקף עד</span></div><div class="stat"><b>${m.done.length}</b><span>פעילויות רשומות${hours ? ` · ${hours} שעות` : ''}</span></div>${m.attendance.held ? `<div class="stat"><b>${m.attendance.pct}%</b><span>נוכחות בישיבות · ${m.attendance.came} מתוך ${m.attendance.held}</span></div>` : ''}</div>
${m.pending ? `<p class="commit">${KIND[m.pending.kind]} שלך ${ST[m.pending.st] || 'בטיפול'} (הוגשה ${heTime(m.pending.created)}). נעדכן אותך כשתתקבל החלטה.</p>` : `<div class="acts"><a class="btn go" href="${E(m.renewUrl)}">לטופס חידוש החברות</a></div><p class="note" style="margin-top:8px">הטופס נפתח עם הפרטים שלך ועם הפעילויות שרשומות לך.</p>`}</div>
<div class="card"><h2>הפעילויות שלי</h2>${m.planned.length ? `<p style="margin-top:10px"><b>משובץ/ת כרגע</b></p><ul class="tl">${m.planned.map((x) => `<li class="note"><time>${x.start ? heDate(x.start) : 'בלי תאריך'}${x.end ? ' עד ' + heDate(x.end) : ''} · ${x.status === 'active' ? 'בביצוע' : 'מתוכננת'}</time><b>${E(x.title)}</b>${x.item ? `<small>${E(x.item)}</small>` : ''}</li>`).join('')}</ul>` : ''}
${m.done.length ? `<p style="margin-top:10px"><b>מה שנרשם עד היום</b></p><ul class="tl">${m.done.map((x) => `<li class="volunteered"><time>${heDate(x.d)}</time><b>${E(x.title)}</b>${x.hours ? ` <span class="pill">${x.hours} שעות</span>` : ''}</li>`).join('')}</ul>` : '<p class="sub">עוד לא נרשמו לך פעילויות. פעילות נרשמת על ידי מנהל הקבוצה, ואפשר לפרט מה עשית גם בטופס החידוש.</p>'}</div>
${m.meetings.length ? `<div class="card"><h2>ישיבות AB</h2><p class="sub">ההתחייבות היא להשתתף בלפחות 50% מהישיבות בשנה.</p><ul class="tl">${m.meetings.map((x) => `<li class="${x.att === 'yes' ? 'volunteered' : 'note'}"><time>${heDate(x.d)}</time><b>${E(x.title)}</b> <span class="pill">${ATT[x.att]}</span></li>`).join('')}</ul></div>` : ''}
<div class="card"><h2>היסטוריית החברות</h2><ul class="tl"><li class="joined"><time>${heDate(m.since)}</time><b>הצטרפות ל-AB</b></li>${m.renewals.map((d) => `<li class="renewed"><time>${heDate(d)}</time><b>חידוש חברות</b></li>`).join('')}</ul></div>
<div class="card"><h2>הפרטים שלי</h2><form id="pf" style="margin-top:12px"><div class="fg"><label>שם<input value="${E(m.first)} ${E(m.last)}" disabled></label><label>דוא"ל<input dir="ltr" value="${E(m.email)}" disabled></label>
<label>טלפון נייד<input id="p_phone" dir="ltr" maxlength="20" value="${E(m.phone)}"></label><label>מקום עבודה<input id="p_work" maxlength="80" value="${E(m.work)}"></label><label class="w">תפקיד<input id="p_role" maxlength="80" value="${E(m.role)}"></label></div>
<p class="note" style="margin-top:8px">לשינוי שם או כתובת דוא"ל פונים למנהל הקבוצה.</p><p class="bad" role="alert"></p><button class="go">שמירת הפרטים</button></form></div>
${m.docs.length ? `<div class="card"><h2>המסמכים שלי</h2>${m.docs.map((d) => `<div class="doc"><div><b>${E(d.cat)}</b><br>${d.url ? `<a href="${E(d.url)}" target="_blank" rel="noopener">פתיחה ב-Google Drive</a>` : `<a href="/api/m/file/${E(d.id)}" download>${E(d.name)}</a>`}</div></div>`).join('')}</div>` : ''}`;
  $('pf').onsubmit = async (e) => { e.preventDefault(); try { const r = await api('m/me', 'PUT', { phone: $('p_phone').value, work: $('p_work').value, role: $('p_role').value }); draw(r.me); toast('הפרטים נשמרו'); } catch (x) { $('pf').querySelector('.bad').textContent = x.message; } };
}
boot();
