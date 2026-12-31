// The public candidacy form: first-time candidates and renewals see different questions.
import { $, E, api, toast, fileOf } from './shared.js';

const app = $('app'), r = new URLSearchParams(location.search).get('r');
const ticks = (name, list) => list.map((x) => `<label class="tick"><input type="checkbox" name="${name}" value="${E(x)}"><span>${E(x)}</span></label>`).join('');
const group = (name, list, other = 'פעילות נוספת שאינה רשומה (אחר)') => `<fieldset class="q"><legend>${lab(name)}</legend>${ticks(name, list)}<label class="note" style="margin-top:6px">${other}<input id="${name}Other" maxlength="300"></label></fieldset>`;
const req = '<span class="req">*</span>';
// Heading of a question as set in the settings, with a star when it must be answered.
const lab = (k) => `${E(C.fields[k].label)}${C.fields[k].req ? ' ' + req : ''}`, opt = (k) => (C.fields[k].req ? '' : ' <span class="note">(לא חובה)</span>');
// The heading follows the kind of request: a member who renews is not a candidate.
// A question the manager added in the settings.
const cust = (c) => { const L = `${E(c.label)}${c.req ? ' ' + req : ''}`, id = 'x_' + c.id, w = `data-who="${c.who}"`;
  if (c.type === 'long') return `<label class="q" ${w}>${L}<textarea id="${id}" rows="3" maxlength="4000"></textarea></label>`;
  if (c.type === 'select') return `<label class="q" ${w}>${L}<select id="${id}"><option value="">בחירה</option>${c.options.map((x) => `<option>${E(x)}</option>`).join('')}</select></label>`;
  if (c.type === 'multi') return `<fieldset class="q" ${w}><legend>${L}</legend>${ticks(id, c.options)}</fieldset>`;
  return `<label class="q" ${w}>${L}<input id="${id}" maxlength="300"></label>`; };
const TITLE = { '': 'טופס הצטרפות וחידוש חברות ב-AB (Advisory Board)', new: 'טופס מועמדות ל-AB (Advisory Board)', renew: 'טופס חידוש חברות ב-AB (Advisory Board)' };
// Volunteering areas: ticking a category opens its sub-categories.
const tree = (name, extra) => `<fieldset class="q tree" data-tree="${name}"><legend>${lab(name)}</legend><p class="note">בוחרים קטגוריה, ואז מסמנים בתוכה את התחומים המתאימים.</p>${C.cats.map((c, i) => `<div class="cat"><label class="tick"><input type="checkbox" data-cat="${i}" aria-expanded="false" aria-controls="${name}-c${i}"><span><b>${E(c.name)}</b></span></label><div class="sub" id="${name}-c${i}" hidden>${ticks(name, c.items)}</div></div>`).join('')}${C.extras.length ? `<div class="cat" style="background:var(--bg)"><p style="padding:8px 0 2px"><b>${lab('wantExtra')}</b>${opt('wantExtra')}</p>${ticks(name === 'wantItcb' ? 'wantExtra' : name, C.extras)}</div>` : ''}<label class="note" style="margin-top:10px">${extra}<input id="${name}Other" maxlength="300"></label></fieldset>`;

let C;
try {
  C = await api('form');
  let pre = null; if (r) try { pre = await api('renew?r=' + encodeURIComponent(r)); } catch (e) { toast(e.message); }
  if (!C.open) app.innerHTML = '<div class="card done"><h1>הטופס סגור כרגע</h1><p class="sub">אפשר לפנות למנהל קבוצת ה-AB של ITCB.</p></div>';
  else draw(pre);
} catch (e) { app.innerHTML = `<div class="card"><p class="bad">${E(e.message)}</p><button onclick="location.reload()">ניסיון נוסף</button></div>`; }

function he(d) { return String(d).split('-').reverse().join('.'); }
function draw(pre) {
  let manual = false;
  const y = new Date().getFullYear(), years = Array.from({ length: y - 2003 }, (_, i) => y - i);
  app.innerHTML = `<h1 id="title">${TITLE['']}</h1><p class="sub">${E(C.intro)}</p>
<form id="f" novalidate style="margin-top:20px">
<div class="card"><label>${lab('kind')}<select id="kind" required><option value="">בחירה</option><option value="new">הצטרפות (מועמדות ראשונה)</option><option value="renew">חידוש חברות</option></select></label>
<label class="hp" aria-hidden="true">אתר<input id="website" tabindex="-1" autocomplete="off"></label></div>
<div class="card" id="s-ask" hidden><h2>חידוש חברות</h2><p class="sub">כדי שלא תצטרכו למלא הכול מחדש, נשלח אליכם קישור אישי. הוא פותח את הטופס עם הפרטים שלכם, תאריך ההצטרפות והפעילויות שרשומות לכם.</p>
<label class="q">כתובת הדוא"ל שלך ב-ITCB<input id="askEmail" type="email" dir="ltr" maxlength="120" autocomplete="email"></label><p class="bad" id="askErr" role="alert"></p><p id="askOk" role="status" hidden class="commit"></p>
<div class="acts" style="margin-top:12px"><button type="button" class="go" id="askGo">שליחת קישור אישי</button><button type="button" id="askManual">למלא את הטופס ידנית</button></div></div>
<div class="card" id="s-det" hidden><p class="note" id="backAsk" hidden style="margin-bottom:12px">ממלאים ידנית. <button type="button" class="sm" id="backAskGo">לקבל במקום זה קישור אישי במייל</button></p>${pre ? `<div class="commit" id="known"><b>${E(pre.first)} ${E(pre.last)}</b>, חבר/ה ב-AB מאז ${he(pre.since)}. החברות בתוקף עד ${he(pre.until)}.${pre.renewals.length ? `<br>חידושים קודמים: ${pre.renewals.map(he).join(', ')}.` : ''}<br><b>פעילויות שרשומות לך במערכת בשנה האחרונה:</b>${pre.logged.length ? `<ul>${pre.logged.map((x) => `<li>${he(x.d)} · ${E(x.title)}${x.hours ? ` (${x.hours} שעות)` : ''}</li>`).join('')}</ul>` : ' עוד לא נרשמו. אפשר לפרט למטה מה עשית.'}</div>` : ''}<div class="fg">
<label>${lab('first')}<input id="first" required maxlength="40" autocomplete="given-name"></label><label>${lab('last')}<input id="last" required maxlength="40" autocomplete="family-name"></label>
<label>${lab('work')}<input id="work" required maxlength="80" autocomplete="organization"></label><label>${lab('role')}<input id="role" required maxlength="80" autocomplete="organization-title"></label>
<label>${lab('email')}<input id="email" type="email" required dir="ltr" maxlength="120" autocomplete="email"></label><label>${lab('phone')}<input id="phone" type="tel" required dir="ltr" maxlength="20" autocomplete="tel"></label>
<label id="jyBox">${lab('joinYear')}<select id="joinYear"><option value="">בחירה</option>${years.map((x) => `<option>${x}</option>`).join('')}</select></label>
</div></div>

<div id="s-new" hidden>
<div class="card"><div class="sec"><h2>מניפסט מועמד לחברות בארגון ITCB – קבוצת AB</h2></div>
${[1, 2, 3, 4, 5].map((i) => `<label class="q"><span class="mq"></span>${lab('m' + i)}<textarea id="m${i}" rows="4" maxlength="4000"></textarea></label>`).join('')}
<fieldset class="q"><legend><span class="mq"></span>${lab('cert')}</legend><label class="tick"><input type="radio" name="cert" value="yes"><span>כן</span></label><label class="tick"><input type="radio" name="cert" value="no"><span>לא</span></label>
<label id="certBox" hidden>איזה? ${req}<input id="certWhich" maxlength="200" placeholder="למשל CTFL, CTAL-TM"></label></fieldset></div>
<div class="card"><div class="sec"><h2>לחברים חדשים ב-AB</h2></div>
${group('heard', C.heard, 'מקור שלא נמצא ברשימה (אחר)')}
<label class="q">${lab('recommender')}<input id="recommender" maxlength="80"></label>
<label class="q">${lab('hours')}<select id="hours"><option value="">בחירה</option>${C.hours.map((x) => `<option>${E(x)}</option>`).join('')}</select></label>
<label class="q">${lab('cv')}<input id="cv" type="file" accept=".pdf,.doc,.docx"></label><p class="note">עד 4MB</p>
${tree('wantItcb', 'פעילות נוספת שאינה רשומה (לא חובה)').replace('<fieldset', '<fieldset data-want')}
${group('wantIstqb', [...C.istqb, C.noIstqb])}</div>
</div>

<div id="s-renew" hidden>
<div class="card"><div class="sec"><h2>למחדשי חברות ב-AB</h2><p class="note">השאלות מתייחסות לפעילות בתקופת החברות שחלפה מחידוש החברות האחרון</p></div>
${tree('prevItcb', 'פעילות נוספת שאינה רשומה (אחר)')}
${group('prevIstqb', C.istqb)}
<div id="wantSlot"></div>
<label class="q">${lab('contribute')}<textarea id="contribute" rows="3" maxlength="2000"></textarea></label></div>
</div>

<div class="card" id="s-custom" hidden>${C.custom.map(cust).join('')}</div>
<div id="s-end" hidden><div class="card"><fieldset><legend>${lab('commit')}</legend>
<div class="commit"><ul>${C.commit.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
<label class="tick"><input type="checkbox" id="commit"><span>מאשר/ת</span></label></fieldset>
<p class="bad" id="err" role="alert"></p><button class="go" id="send" style="width:100%;min-height:52px;font-size:18px">שליחת הטופס</button></div></div>
</form>`;
  for (const [k, f] of Object.entries(C.fields)) { if (!f.off) continue;
    const el = k === 'wantExtra' ? app.querySelector('[name=wantExtra]')?.closest('.cat') : k === 'wantItcb' || k === 'prevItcb' ? app.querySelector(`[data-tree=${k}]`) : k === 'commit' ? $('commit')?.closest('fieldset') : (app.querySelector(`[name=${k}]`) || $(k + 'Other'))?.closest('fieldset') || $(k)?.closest('label');
    if (k === 'cv') el?.nextElementSibling?.remove(); el?.remove(); }
  app.querySelectorAll('.mq').forEach((x, i) => (x.textContent = i + 1 + '. '));
  for (const c of [...app.querySelectorAll('.card')]) if (!c.querySelector('input,textarea,select,button')) c.remove(); // a section with nothing left to answer
  const want = app.querySelector('[data-want]') || document.createElement('i'), home = want.parentNode, next = want.nextSibling;
  const show = () => { const k = $('kind').value, ready = k === 'new' || (k === 'renew' && (!!pre || manual)); $('title').textContent = TITLE[k]; document.title = TITLE[k] + ' | ITCB';
    $('s-ask').hidden = !(k === 'renew' && !pre && !manual); $('s-det').hidden = !ready; $('backAsk').hidden = !(k === 'renew' && manual && !pre); if ($('jyBox')) $('jyBox').hidden = !(k === 'renew' && !pre); // a new candidate has no joining year, and for a known member the system has it
    $('s-new').hidden = k !== 'new'; $('s-renew').hidden = !(k === 'renew' && ready); $('s-end').hidden = !ready; if (home) { if (k === 'renew') $('wantSlot').append(want); else home.insertBefore(want, next); }
    let any = false; app.querySelectorAll('#s-custom [data-who]').forEach((x) => { x.hidden = !ready || (x.dataset.who !== 'all' && x.dataset.who !== k); any ||= !x.hidden; }); if ($('s-custom')) $('s-custom').hidden = !any; };
  $('kind').onchange = show;
  $('backAskGo').onclick = () => { manual = false; if ($('email').value) $('askEmail').value = $('email').value.trim(); show(); $('s-ask').scrollIntoView({ block: 'center' }); };
  $('askManual').onclick = () => { manual = true; if ($('askEmail').value && $('email')) $('email').value = $('askEmail').value.trim(); show(); $('s-det').scrollIntoView({ block: 'start' }); };
  $('askGo').onclick = async () => { const b = $('askGo'); $('askErr').textContent = ''; b.disabled = true;
    try { const res = await api('renew-link', 'POST', { email: $('askEmail').value });
      if (!res.mail) { toast('אי אפשר לשלוח קישור כרגע. ממשיכים למילוי ידני'); return $('askManual').click(); }
      $('askOk').hidden = false; $('askOk').textContent = 'אם הכתובת רשומה אצלנו, שלחנו אליה עכשיו קישור אישי. הקישור פותח את טופס החידוש עם הפרטים שלך. לא הגיע תוך כמה דקות? כדאי לבדוק בספאם, או למלא את הטופס ידנית.'; b.textContent = 'שליחה חוזרת';
    } catch (x) { $('askErr').textContent = x.message; } finally { b.disabled = false; } };
  // Renewal: ticking a previous activity opens a line to say what was done.
  const PD = C.fields.prevDetail;
  if (PD && !PD.off) app.querySelectorAll('[data-tree=prevItcb] [name=prevItcb]').forEach((c) => (c.onchange = () => { const l = c.closest('label'); if (c.checked) l.insertAdjacentHTML('afterend', `<label class="pn note">${E(PD.label)}${PD.req ? ' ' + req : ''}<input data-pn="${E(c.value)}" maxlength="300"></label>`); else if (l.nextElementSibling?.classList.contains('pn')) l.nextElementSibling.remove(); }));
  app.querySelectorAll('[data-cat]').forEach((c) => (c.onchange = () => { const sub = c.closest('.cat').querySelector('.sub'); sub.hidden = !c.checked; c.setAttribute('aria-expanded', c.checked); if (!c.checked) { sub.querySelectorAll('input[type=checkbox]').forEach((x) => (x.checked = false)); sub.querySelectorAll('.pn').forEach((x) => x.remove()); } }));
  app.querySelectorAll('[name=cert]').forEach((x) => (x.onchange = () => ($('certBox').hidden = x.value !== 'yes' || !x.checked)));
  if (pre) { for (const k of ['first', 'last', 'work', 'role', 'email', 'phone']) $(k).value = pre[k] || ''; $('joinYear').value = pre.joinYear; $('kind').value = 'renew'; show(); }
  $('f').onsubmit = submit;
}

const val = (i) => ($(i)?.value ?? '').trim(), picked = (n) => [...document.querySelectorAll(`[name=${n}]:checked`)].map((x) => x.value);
async function submit(e) {
  e.preventDefault(); const b = $('send'), err = $('err'); err.textContent = '';
  const kind = val('kind'), body = { kind, r: r || undefined, website: val('website'), commit: $('commit')?.checked ?? false, joinYear: +val('joinYear'), wantItcb: picked('wantItcb'), wantExtra: picked('wantExtra'), wantItcbOther: val('wantItcbOther') };
  for (const k of ['first', 'last', 'work', 'role', 'email', 'phone']) body[k] = val(k);
  if (kind === 'new') Object.assign(body, Object.fromEntries(['m1', 'm2', 'm3', 'm4', 'm5', 'certWhich', 'recommender', 'hours', 'heardOther', 'wantIstqbOther'].map((k) => [k, val(k)])), { cert: picked('cert')[0] || '', heard: picked('heard'), wantIstqb: picked('wantIstqb') });
  else Object.assign(body, { prevItcb: picked('prevItcb'), prevItcbOther: val('prevItcbOther'), prevIstqb: picked('prevIstqb'), prevIstqbOther: val('prevIstqbOther'), contribute: val('contribute'), prevNotes: Object.fromEntries([...document.querySelectorAll('[data-pn]')].map((x) => [x.dataset.pn, x.value.trim()])) });
  // a category that was opened but nothing was ticked inside it
  for (const t of document.querySelectorAll(kind === 'renew' ? '.tree' : '[data-tree=wantItcb]')) for (const c of t.querySelectorAll('[data-cat]:checked')) if (!c.closest('.cat').querySelector('.sub input:checked')) { err.textContent = `בקטגוריה "${c.closest('label').textContent.trim()}" לא נבחר אף תחום. צריך לסמן לפחות אחד, או לבטל את הקטגוריה`; c.closest('.cat').scrollIntoView({ block: 'center' }); return; }
  body.x = Object.fromEntries(C.custom.filter((c) => c.who === 'all' || c.who === kind).map((c) => [c.id, c.type === 'multi' ? picked('x_' + c.id) : val('x_' + c.id)]));
  b.disabled = true; b.textContent = 'שולח…';
  try {
    if (kind === 'new') body.cv = (await fileOf($('cv'))) || undefined;
    await api('apply', 'POST', body);
    $('app').innerHTML = `<div class="card done"><svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg><h1>הטופס נשלח, תודה!</h1><p class="sub">${kind === 'new' ? 'המועמדות שלך' : 'בקשת החידוש שלך'} התקבלה ונמצאת בבדיקה. נעדכן אותך במייל כשתתקבל החלטה.</p></div>`;
    scrollTo(0, 0);
  } catch (x) { err.textContent = x.message; err.scrollIntoView({ block: 'center' }); b.disabled = false; b.textContent = 'שליחת הטופס'; }
}
