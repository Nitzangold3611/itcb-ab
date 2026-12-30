// The public candidacy form: first-time candidates and renewals see different questions.
import { $, E, api, toast, fileOf } from './shared.js';

const app = $('app'), r = new URLSearchParams(location.search).get('r');
const ticks = (name, list) => list.map((x) => `<label class="tick"><input type="checkbox" name="${name}" value="${E(x)}"><span>${E(x)}</span></label>`).join('');
const group = (name, title, list, other = 'פעילות נוספת שאינה רשומה (אחר)') => `<fieldset class="q"><legend>${title} <span class="req">*</span></legend>${ticks(name, list)}<label class="note" style="margin-top:6px">${other}<input id="${name}Other" maxlength="300"></label></fieldset>`;
const req = '<span class="req">*</span>';
// The heading follows the kind of request: a member who renews is not a candidate.
const TITLE = { '': 'טופס הצטרפות וחידוש חברות ב-AB (Advisory Board)', new: 'טופס מועמדות ל-AB (Advisory Board)', renew: 'טופס חידוש חברות ב-AB (Advisory Board)' };
// Volunteering areas: ticking a category opens its sub-categories.
const tree = (name, title, extra) => `<fieldset class="q tree" data-tree="${name}"><legend>${title} ${req}</legend><p class="note">בוחרים קטגוריה, ואז מסמנים בתוכה את התחומים המתאימים.</p>${C.cats.map((c, i) => `<div class="cat"><label class="tick"><input type="checkbox" data-cat="${i}" aria-expanded="false" aria-controls="${name}-c${i}"><span><b>${E(c.name)}</b></span></label><div class="sub" id="${name}-c${i}" hidden>${ticks(name, c.items)}</div></div>`).join('')}${C.extras.length ? `<div class="cat" style="background:var(--bg)"><p style="padding:8px 0 2px"><b>פעילויות אקסטרה</b> <span class="note">(לא חובה)</span></p>${ticks(name === 'wantItcb' ? 'wantExtra' : name, C.extras)}</div>` : ''}<label class="note" style="margin-top:10px">${extra}<input id="${name}Other" maxlength="300"></label></fieldset>`;

let C;
try {
  C = await api('form');
  let pre = null; if (r) try { pre = await api('renew?r=' + encodeURIComponent(r)); } catch (e) { toast(e.message); }
  if (!C.open) app.innerHTML = '<div class="card done"><h1>הטופס סגור כרגע</h1><p class="sub">אפשר לפנות למנהל קבוצת ה-AB של ITCB.</p></div>';
  else draw(pre);
} catch (e) { app.innerHTML = `<div class="card"><p class="bad">${E(e.message)}</p><button onclick="location.reload()">ניסיון נוסף</button></div>`; }

function draw(pre) {
  const y = new Date().getFullYear(), years = Array.from({ length: y - 2003 }, (_, i) => y - i);
  app.innerHTML = `<h1 id="title">${TITLE['']}</h1><p class="sub">${E(C.intro)}</p>
<form id="f" novalidate style="margin-top:20px">
<div class="card"><div class="fg">
<label>שם פרטי ${req}<input id="first" required maxlength="40" autocomplete="given-name"></label><label>שם משפחה ${req}<input id="last" required maxlength="40" autocomplete="family-name"></label>
<label>מקום עבודה נוכחי ${req}<input id="work" required maxlength="80" autocomplete="organization"></label><label>תפקיד ${req}<input id="role" required maxlength="80" autocomplete="organization-title"></label>
<label>כתובת דוא"ל ${req}<input id="email" type="email" required dir="ltr" maxlength="120" autocomplete="email"></label><label>טלפון נייד ${req}<input id="phone" type="tel" required dir="ltr" maxlength="20" autocomplete="tel"></label>
<label>סוג הבקשה ${req}<select id="kind" required><option value="">בחירה</option><option value="new">הצטרפות (מועמדות ראשונה)</option><option value="renew">חידוש חברות</option></select></label>
<label>שנת הצטרפות ל-AB ${req}<select id="joinYear" required><option value="">בחירה</option>${years.map((x) => `<option>${x}</option>`).join('')}</select></label>
<label class="hp" aria-hidden="true">אתר<input id="website" tabindex="-1" autocomplete="off"></label>
</div></div>

<div id="s-new" hidden>
<div class="card"><div class="sec"><h2>מניפסט מועמד לחברות בארגון ITCB – קבוצת AB</h2></div>
${C.manifest.map((q, i) => `<label class="q">${i + 1}. ${E(q)} ${req}<textarea id="m${i + 1}" rows="4" maxlength="4000"></textarea></label>`).join('')}
<fieldset class="q"><legend>6. האם יש לך תעודת הסמכה של ISTQB? ${req}</legend><label class="tick"><input type="radio" name="cert" value="yes"><span>כן</span></label><label class="tick"><input type="radio" name="cert" value="no"><span>לא</span></label>
<label id="certBox" hidden>איזה? ${req}<input id="certWhich" maxlength="200" placeholder="למשל CTFL, CTAL-TM"></label></fieldset></div>
<div class="card"><div class="sec"><h2>לחברים חדשים ב-AB</h2></div>
${group('heard', 'מהיכן שמעת על ITCB', C.heard, 'מקור שלא נמצא ברשימה (אחר)')}
<label class="q">שם ממליץ החבר/ה ב-AB או ב-EB ${req}<input id="recommender" maxlength="80"></label>
<label class="q">השקעת זמן שבועית לפעילות הארגון ${req}<select id="hours"><option value="">בחירה</option>${C.hours.map((x) => `<option>${E(x)}</option>`).join('')}</select></label>
<label class="q">נא לצרף קובץ קו"ח (בפורמט PDF או WORD) ${req}<input id="cv" type="file" accept=".pdf,.doc,.docx"></label><p class="note">עד 4MB</p>
${tree('wantItcb', 'תחומי התנדבות רצויים מבחינתך ב-ITCB', 'פעילות נוספת שאינה רשומה (לא חובה)').replace('<fieldset', '<fieldset data-want')}
${group('wantIstqb', 'פעילויות רצויות מבחינתך ב-ISTQB', [...C.istqb, C.noIstqb])}</div>
</div>

<div id="s-renew" hidden>
<div class="card"><div class="sec"><h2>למחדשי חברות ב-AB</h2><p class="note">השאלות מתייחסות לפעילות בתקופת החברות שחלפה מחידוש החברות האחרון</p></div>
${tree('prevItcb', 'פעילויות קודמות ב-ITCB (מתקופת חידוש החברות האחרונה)', 'פעילות נוספת שאינה רשומה (אחר)')}
${group('prevIstqb', 'פעילויות קודמות ב-ISTQB (מתקופת חידוש החברות האחרונה)', C.istqb)}
<div id="wantSlot"></div>
<label class="q">היכן לדעתך תוכל/י לתרום בארגון ITCB<textarea id="contribute" rows="3" maxlength="2000"></textarea></label></div>
</div>

<div id="s-end" hidden><div class="card"><fieldset><legend>בתקופת חברותי, אני מתחייב/ת: ${req}</legend>
<div class="commit"><ul>${C.commit.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
<label class="tick"><input type="checkbox" id="commit"><span>מאשר/ת</span></label></fieldset>
<p class="bad" id="err" role="alert"></p><button class="go" id="send" style="width:100%;min-height:52px;font-size:18px">שליחת הטופס</button></div></div>
</form>`;
  const want = app.querySelector('[data-want]'), home = want.parentNode, next = want.nextSibling;
  const show = () => { const k = $('kind').value; $('title').textContent = TITLE[k]; document.title = TITLE[k] + ' | ITCB'; $('s-new').hidden = k !== 'new'; $('s-renew').hidden = k !== 'renew'; $('s-end').hidden = !k; if (k === 'renew') $('wantSlot').append(want); else home.insertBefore(want, next); };
  $('kind').onchange = show;
  app.querySelectorAll('[data-cat]').forEach((c) => (c.onchange = () => { const sub = c.closest('.cat').querySelector('.sub'); sub.hidden = !c.checked; c.setAttribute('aria-expanded', c.checked); if (!c.checked) sub.querySelectorAll('input').forEach((x) => (x.checked = false)); }));
  app.querySelectorAll('[name=cert]').forEach((x) => (x.onchange = () => ($('certBox').hidden = x.value !== 'yes' || !x.checked)));
  if (pre) { for (const k of ['first', 'last', 'work', 'role', 'email', 'phone']) $(k).value = pre[k] || ''; $('joinYear').value = pre.joinYear; $('kind').value = 'renew'; show(); }
  $('f').onsubmit = submit;
}

const val = (i) => $(i).value.trim(), picked = (n) => [...document.querySelectorAll(`[name=${n}]:checked`)].map((x) => x.value);
async function submit(e) {
  e.preventDefault(); const b = $('send'), err = $('err'); err.textContent = '';
  const kind = val('kind'), body = { kind, r: r || undefined, website: val('website'), commit: $('commit').checked, joinYear: +val('joinYear'), wantItcb: picked('wantItcb'), wantExtra: picked('wantExtra'), wantItcbOther: val('wantItcbOther') };
  for (const k of ['first', 'last', 'work', 'role', 'email', 'phone']) body[k] = val(k);
  if (kind === 'new') Object.assign(body, Object.fromEntries(['m1', 'm2', 'm3', 'm4', 'm5', 'certWhich', 'recommender', 'hours', 'heardOther', 'wantIstqbOther'].map((k) => [k, val(k)])), { cert: picked('cert')[0] || '', heard: picked('heard'), wantIstqb: picked('wantIstqb') });
  else Object.assign(body, { prevItcb: picked('prevItcb'), prevItcbOther: val('prevItcbOther'), prevIstqb: picked('prevIstqb'), prevIstqbOther: val('prevIstqbOther'), contribute: val('contribute') });
  // a category that was opened but nothing was ticked inside it
  for (const t of document.querySelectorAll(kind === 'renew' ? '.tree' : '[data-tree=wantItcb]')) for (const c of t.querySelectorAll('[data-cat]:checked')) if (!c.closest('.cat').querySelector('.sub input:checked')) { err.textContent = `בקטגוריה "${c.closest('label').textContent.trim()}" לא נבחר אף תחום. צריך לסמן לפחות אחד, או לבטל את הקטגוריה`; c.closest('.cat').scrollIntoView({ block: 'center' }); return; }
  b.disabled = true; b.textContent = 'שולח…';
  try {
    if (kind === 'new') body.cv = (await fileOf($('cv'))) || undefined;
    await api('apply', 'POST', body);
    $('app').innerHTML = `<div class="card done"><svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg><h1>הטופס נשלח, תודה!</h1><p class="sub">${kind === 'new' ? 'המועמדות שלך' : 'בקשת החידוש שלך'} התקבלה ונמצאת בבדיקה. נעדכן אותך במייל כשתתקבל החלטה.</p></div>`;
    scrollTo(0, 0);
  } catch (x) { err.textContent = x.message; err.scrollIntoView({ block: 'center' }); b.disabled = false; b.textContent = 'שליחת הטופס'; }
}
