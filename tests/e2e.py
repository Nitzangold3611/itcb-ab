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
        expect(s.locator("#s-renew [name=wantItcb]").first).to_be_visible(); expect(s.locator("#s-renew [name=prevItcb]").first).to_be_visible(); step("renewal path shows previous and desired activities")
        s.select_option("#kind", "new"); expect(s.locator("#s-new h2").first).to_have_text("מניפסט מועמד לחברות בארגון ITCB – קבוצת AB"); expect(s.locator("[name=prevItcb]").first).to_be_hidden(); expect(s.locator("#s-new [name=wantItcb]").first).to_be_visible()
        s.click("#send"); expect(s.locator("#err")).to_contain_text("מניפסט"); step("new path opens with the manifest and validates")
        for i in range(1, 6): s.fill(f"#m{i}", f"תשובה {i}")
        s.check("[name=cert][value=yes]"); s.fill("#certWhich", "CTFL"); s.check("[name=heard][value='מכר']"); s.fill("#recommender", "ניצן גולדנברג"); s.select_option("#hours", "שעתיים בשבוע")
        s.check("[name=wantItcb][value='שיווק']"); s.check("[name=wantIstqb][value='בחינות']"); s.check("#commit"); s.click("#send"); expect(s.locator("#err")).to_contain_text("קורות חיים")
        s.set_input_files("#cv", "/tmp/cv-test.pdf"); s.screenshot(path=f"{OUT}/m-form-new.png", full_page=True); s.click("#send"); expect(s.get_by_text("הטופס נשלח, תודה!")).to_be_visible(); s.screenshot(path=f"{OUT}/m-form-sent.png"); step("new candidate submits with a CV")

        a = page(1200); a.goto(U + "/admin"); a.fill("#le", "admin@test.local"); a.fill("#lp", "wrong"); a.click(".go"); expect(a.locator(".bad")).to_contain_text("שגויים")
        a.fill("#lp", "First-Pass-123"); a.click(".go"); a.fill("#c1", "First-Pass-123"); a.fill("#c2", "Second-Pass-456"); a.fill("#c3", "Second-Pass-456"); a.click("#cp .go")
        expect(a.get_by_role("button", name="בקשות (1)")).to_be_visible(); a.screenshot(path=f"{OUT}/d-apps.png"); step("login, forced password change, request is listed")
        a.click("[data-app]"); expect(a.locator("#dlg h2")).to_have_text("ואסים ח'טיב <b>"); expect(a.locator("#dlg")).to_contain_text("תשובה 2"); expect(a.locator("#dlg")).to_contain_text("cv-test.pdf"); a.screenshot(path=f"{OUT}/d-app.png")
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
        a.click("[data-tab=settings]"); a.fill("#s_hours", "שעה בשבוע\nשעתיים בשבוע\nארבע שעות בשבוע\nשמונה שעות בשבוע"); a.click("#sf .go"); expect(a.locator("#toast")).to_have_text("ההגדרות נשמרו"); a.screenshot(path=f"{OUT}/d-settings.png", full_page=True)
        s.goto(U); assert "שמונה שעות בשבוע" in s.locator("#hours").inner_text(); step("settings change reaches the form")
        a.click("[data-tab=users]"); a.fill("#un", "קארין זלוף"); a.fill("#ue", "karin@itcb.org.il"); a.click("#uf .go"); expect(a.locator("#dlg .pw")).to_be_visible(); a.click("#dlg [data-x]"); expect(a.locator("#view")).to_contain_text("karin@itcb.org.il"); step("second manager added")
        m2 = page(390); m2.context.add_cookies(a.context.cookies()); m2.goto(U + "/admin"); m2.click("[data-tab=vols]"); m2.screenshot(path=f"{OUT}/m-vols.png", full_page=True); m2.click("[data-vol]"); m2.screenshot(path=f"{OUT}/m-card.png"); step("mobile admin")
        assert not errs, errs
    print(f"{len(ok)} browser steps passed")
finally:
    srv.terminate()
