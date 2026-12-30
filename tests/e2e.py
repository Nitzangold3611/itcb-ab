"""Browser tests on a local copy of the site. Fails on any JavaScript or CSP error."""
import os, subprocess, time, urllib.request, json
from playwright.sync_api import sync_playwright, expect
U = "http://localhost:8898"; OUT = "tests/.shots"; os.makedirs(OUT, exist_ok=True)
open("/tmp/cv-test.pdf", "wb").write(b"%PDF-1.4 test cv")
srv = subprocess.Popen(["node", "tests/server.mjs", "8898"])
for _ in range(60):
    try: urllib.request.urlopen(U); break
    except Exception: time.sleep(.2)
errs, ok = [], []
def step(n): ok.append(n); print("  ✔", n)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); expect.set_options(timeout=6000)
        def page(w, h=850):
            g = b.new_context(viewport={"width": w, "height": h}, locale="he-IL").new_page(); g.on("pageerror", lambda e: errs.append(str(e)))
            g.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Security Policy" in m.text else None); return g
        s = page(390); s.goto(U); expect(s.get_by_role("heading", name="טופס מועמדות ל-AB (Advisory Board)")).to_be_visible()
        expect(s.locator("#s-new")).to_be_hidden(); expect(s.locator("#send")).to_be_hidden(); s.screenshot(path=f"{OUT}/m-form-start.png", full_page=True)
        for k, v in {"first": "ואסים", "last": "ח'טיב <b>", "work": "2bnmedia", "role": "Founder & CEO", "email": "candidate@example.com", "phone": "052-0000000"}.items(): s.fill("#" + k, v)
        s.select_option("#joinYear", "2026"); s.select_option("#kind", "renew"); expect(s.locator("#s-renew")).to_be_visible(); expect(s.locator("#s-new")).to_be_hidden()
        expect(s.locator("#s-renew [data-tree=wantItcb]")).to_be_visible(); expect(s.locator("#s-renew [name=prevItcb]").first).to_be_hidden(); s.check("#s-renew [data-tree=prevItcb] [data-cat='1']"); expect(s.locator("#s-renew [name=prevItcb][value='תרגום מילון מונחים']")).to_be_visible(); expect(s.locator("#s-renew [name=prevItcb][value='שיווק']")).to_be_hidden(); s.uncheck("#s-renew [data-tree=prevItcb] [data-cat='1']"); step("renewal path shows previous and desired activities")
        s.select_option("#kind", "new"); expect(s.locator("#s-new h2").first).to_have_text("מניפסט מועמד לחברות בארגון ITCB – קבוצת AB"); expect(s.locator("[name=prevItcb]").first).to_be_hidden(); expect(s.locator("#s-new [data-tree=wantItcb]")).to_be_visible(); expect(s.locator("#s-new [name=wantItcb]").first).to_be_hidden()
        s.click("#send"); expect(s.locator("#err")).to_contain_text("מניפסט"); step("new path opens with the manifest and validates")
        for i in range(1, 6): s.fill(f"#m{i}", f"תשובה {i}")
        s.check("[name=cert][value=yes]"); s.fill("#certWhich", "CTFL"); s.check("[name=heard][value='מכר']"); s.fill("#recommender", "ניצן גולדנברג"); s.select_option("#hours", "שעתיים בשבוע")
        s.check("[data-tree=wantItcb] [data-cat='3']"); s.check("[name=wantIstqb][value='בחינות']"); s.check("#commit"); s.set_input_files("#cv", "/tmp/cv-test.pdf"); s.click("#send"); expect(s.locator("#err")).to_contain_text('בקטגוריה "תוכן, מדיה ושיווק" לא נבחר אף תחום')
        s.check("[name=wantItcb][value='שיווק']"); s.check("[data-tree=wantItcb] [data-cat='0']"); s.check("[name=wantItcb][value='אקרדיטציה']"); s.uncheck("[data-tree=wantItcb] [data-cat='0']"); s.check("[data-tree=wantItcb] [data-cat='0']"); assert not s.is_checked("[name=wantItcb][value='אקרדיטציה']"); s.uncheck("[data-tree=wantItcb] [data-cat='0']")
        s.fill("#wantItcbOther", "הרצאות בכנסים"); s.set_input_files("#cv", []); s.click("#send"); expect(s.locator("#err")).to_contain_text("קורות חיים")
        s.set_input_files("#cv", "/tmp/cv-test.pdf"); s.screenshot(path=f"{OUT}/m-form-new.png", full_page=True); s.click("#send"); expect(s.get_by_text("הטופס נשלח, תודה!")).to_be_visible(); s.screenshot(path=f"{OUT}/m-form-sent.png"); step("new candidate submits with a CV")

        a = page(1200); a.goto(U + "/admin"); a.fill("#le", "admin@test.local"); a.fill("#lp", "wrong"); a.click(".go"); expect(a.locator(".bad")).to_contain_text("שגויים")
        a.fill("#lp", "First-Pass-123"); a.click(".go"); a.fill("#c1", "First-Pass-123"); a.fill("#c2", "Second-Pass-456"); a.fill("#c3", "Second-Pass-456"); a.click("#cp .go")
        expect(a.get_by_role("button", name="בקשות (1)")).to_be_visible(); a.screenshot(path=f"{OUT}/d-apps.png"); step("login, forced password change, request is listed")
        a.click("[data-app]"); expect(a.locator("#dlg h2")).to_have_text("ואסים ח'טיב <b>"); expect(a.locator("#dlg")).to_contain_text("תשובה 2"); expect(a.locator("#dlg")).to_contain_text("cv-test.pdf"); expect(a.locator("#dlg")).to_contain_text("פעילויות אקסטרה: הרצאות בכנסים"); a.screenshot(path=f"{OUT}/d-app.png")
        with a.expect_download() as d: a.click("text=ייצוא (ZIP עם הקבצים)")
        assert d.value.suggested_filename.endswith(".zip"); step("request detail and ZIP export")
        a.click("[data-do=mail]"); a.fill("#mTo", "eb@itcb.org.il"); a.fill("#mNote", "לעיונכם"); a.click("[data-do=send]"); expect(a.locator("#dlg")).to_contain_text("נשלחה במייל אל eb@itcb.org.il (עם קובץ מצורף)")
        m = json.load(urllib.request.urlopen(U + "/__mail"))[-1]; assert m["attachment"][0]["name"] == "cv-test.pdf"; step("send request by email with the CV")
        a.select_option("#st", "review"); a.click("[data-do=status]"); expect(a.locator("#dlg .head .pill")).to_have_text("בבדיקה")
        a.select_option("#st", "approved"); a.fill("#stNote", "ברוך הבא"); a.click("[data-do=status]"); expect(a.locator("#dlg .head .pill")).to_have_text("אושרה"); a.click("[data-do=card]")
        expect(a.locator("#dlg")).to_contain_text("השתלשלות העניינים"); expect(a.locator("#dlg .tl li.joined")).to_contain_text("הצטרף/ה ל-AB"); expect(a.locator("#dlg")).to_contain_text("cv-test.pdf"); step("approval opens a card with the CV and timeline")
        a.set_input_files("#df", "/tmp/cv-test.pdf"); a.select_option("#dc", "תעודה"); a.fill("#dn", "תעודת CTFL"); a.click("[data-do=doc]"); expect(a.locator("#dlg")).to_contain_text("מסמכים (2)")
        a.fill("#ett", "שופט/ת בתחרות הבדיקות הישראלית ISTC"); a.fill("#eh", "6"); a.click("[data-do=event]"); expect(a.locator("#dlg .tl li.volunteered")).to_contain_text("6 שעות")
        a.click("[data-do=renewBox]"); a.click("[data-do=renew]"); expect(a.locator("#dlg .tl li.renewed")).to_be_visible(); a.screenshot(path=f"{OUT}/d-card.png", full_page=True)
        a.locator("#dlg").evaluate("e => e.scrollTop = 0"); a.screenshot(path=f"{OUT}/d-card-top.png"); step("card: upload document, log volunteering, renew")
        a.click("[data-do=edit]"); a.fill("#v_phone", "050-9999999"); a.click("#vf .go"); expect(a.locator("#dlg .tl")).to_contain_text("פרטים עודכנו"); a.click("#dlg [data-x]")
        a.click("[data-tab=vols]"); expect(a.locator("#vl .item")).to_have_count(1); a.click("#addV"); a.fill("#v_first", "קארין"); a.fill("#v_last", "זלוף"); a.fill("#v_since", "2024-01-15"); a.click("#vf .go"); expect(a.locator("#dlg .pill").first).to_have_text("פג תוקף"); a.click("#dlg [data-x]")
        open("/tmp/members.csv", "w", encoding="utf-8").write("שם מלא,דוא\"ל,תאריך הצטרפות\nג'ני רויטמן,jenny@example.com,01/09/2026\nאלכס קומנוב,alex@example.com,2026\n")
        a.click("#impV"); a.set_input_files("#if", "/tmp/members.csv"); expect(a.locator("#prev")).to_contain_text("2 שורות"); a.click("#ig"); expect(a.locator("#dlg")).to_contain_text("נוספו 2 כרטיסים"); a.click("#dlg [data-x]"); expect(a.locator("#vl .item")).to_have_count(4); a.screenshot(path=f"{OUT}/d-vols.png"); step("edit, manual card, CSV import")
        open("/tmp/forms.csv", "w", encoding="utf-8").write('## Sheet name: תגובות לטופס 1\nחותמת זמן,שם פרטי,שם משפחה,מקום עבודה נוכחי,תפקיד,"כתובת דוא""ל",טלפון נייד,מועמדות AB,שנת הצטרפות ל-AB,פעילויות קודמות ב-ITCB (מתקופת חידוש החברות האחרונה),פעילות נוספת שאינה רשומה (אחר),פעילויות קודמות ב-ISTQB (מתקופת חידוש החברות האחרונה),פעילויות רצויות מבחינתך ב-ITCB ,פעילות נוספת שאינה רשומה (אחר),היכן לדעתך תוכל/י לתרום בארגון ITCB,"בתקופת חברותי, אני מתחייב: ",מהיכן שמעת על ITCB,מקור שלא נמצא ברשימה מעלה (אחר),שם ממליץ החבר/ה ב-AB או ב-EB,השקעת זמן שבועית לפעילות הארגון,"נא לצרף קובץ קו""ח (בפורמט PDF או WORD)",פעילויות רצויות מבחינתך ב-ITCB,פעילות נוספת שאינה רשומה (אחר),פעילויות רצויות מבחינתך ב-ISTQB,פעילות נוספת שאינה רשומה (אחר),"בתקופת חברותי, אני מתחייב: ",נא לצרף את מסמך המניפסט שקיבלת\n01/06/2022 13:07:30,רון,שדה,חברה,QA Lead,ron@example.com,0500000000,חידוש מועמדות,2017,"שיווק, אקרדיטציה",,"בחינות; ועוד",שיווק,,"תוכן, עם פסיק",מאשר/ת\n05/03/2025 14:35:37,רון,שדה,חברה,QA Lead,ron@example.com,0500000000,חידוש מועמדות,2017,שיווק,,,אקרדיטציה,,,מאשר/ת\n31/05/2023 11:56:24,טל,נוי,חברה,בודקת,tal@example.com,0500000001,מועמדות ראשונה,,,,,,,,,מכר,,ניצן,שעתיים בשבוע,https://drive.google.com/open?id=abc,"שיווק, יצירת בחינות",,בחינות,,מאשר/ת,https://drive.google.com/open?id=def\n')
        a.click("#impV"); a.set_input_files("#if", "/tmp/forms.csv"); expect(a.locator("#prev")).to_contain_text("3 תשובות של כ-2 אנשים, מהשנים 2022–2025"); expect(a.locator("#until")).to_have_value("2027-01-31"); a.screenshot(path=f"{OUT}/d-import-forms.png"); a.click("#ig"); expect(a.locator("#dlg")).to_contain_text("נכנסו 3 תשובות. נפתחו 2 כרטיסים חדשים"); a.click("#dlg [data-x]")
        a.fill("#q", "נוי"); a.click("[data-vol]"); expect(a.locator("#dlg")).to_contain_text("מסמכים (2)"); expect(a.locator("#dlg a[href='https://drive.google.com/open?id=def']")).to_be_visible(); expect(a.locator("#dlg")).to_contain_text("יצירת בחינות"); a.click("#dlg [data-app]"); expect(a.locator("#dlg .head .pill")).to_have_text("אושרה"); a.click("#dlg [data-x]"); a.fill("#q", ""); step("Google Forms history import")
        n = a.locator("#vl .item").count(); a.click("#actV"); a.fill("#al", "ron@example.com\nטל נוי\nnobody@example.com"); a.click("#ag"); expect(a.locator("#ap")).to_contain_text(f'2 יישארו פעילים, {n - 2} יסומנו "לא פעיל"'); expect(a.locator("#ap")).to_contain_text("nobody@example.com"); a.screenshot(path=f"{OUT}/d-active.png"); a.click("#ag"); expect(a.locator("#toast")).to_contain_text("2 פעילים"); expect(a.get_by_role("button", name=f"לא פעילים ({n - 2})")).to_be_visible(); step("active list update")
        a.click("[data-tab=settings]"); a.fill("#s_hours", "שעה בשבוע\nשעתיים בשבוע\nארבע שעות בשבוע\nשמונה שעות בשבוע"); a.fill("#s_cats", a.input_value("#s_cats") + "\n\nהדרכה\n- הרצאה במיטאפ\n- חניכת חבר חדש"); a.click("#sf .go"); expect(a.locator("#toast")).to_have_text("ההגדרות נשמרו"); a.screenshot(path=f"{OUT}/d-settings.png", full_page=True)
        s.goto(U); assert "שמונה שעות בשבוע" in s.locator("#hours").inner_text(); s.select_option("#kind", "new"); s.check("[data-tree=wantItcb] [data-cat='5']"); expect(s.locator("[name=wantItcb][value='חניכת חבר חדש']")).to_be_visible(); s.screenshot(path=f"{OUT}/m-form-cats.png", full_page=True); step("settings change reaches the form")
        a.click("[data-tab=users]"); a.fill("#un", "קארין זלוף"); a.fill("#ue", "karin@itcb.org.il"); a.click("#uf .go"); expect(a.locator("#dlg .pw")).to_be_visible(); a.click("#dlg [data-x]"); expect(a.locator("#view")).to_contain_text("karin@itcb.org.il"); step("second manager added")
        m2 = page(390); m2.context.add_cookies(a.context.cookies()); m2.goto(U + "/admin"); m2.click("[data-tab=vols]"); m2.screenshot(path=f"{OUT}/m-vols.png", full_page=True); m2.click("[data-vol]"); m2.screenshot(path=f"{OUT}/m-card.png"); step("mobile admin")
        assert not errs, errs
    print(f"{len(ok)} browser steps passed")
finally:
    srv.terminate()
