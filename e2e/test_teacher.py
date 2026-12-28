import pathlib, tempfile
from playwright.sync_api import sync_playwright, expect

CSV = pathlib.Path(tempfile.gettempdir()) / "edupredict_flow.csv"
CSV.write_text("student_code,title,score,max_score,date\nSTU-1024,Quiz 5,18,20,2026-12-10\n"
               "STU-9999,Quiz 5,10,20,2026-12-10\nSTU-1024,Quiz 6,25,20,2026-12-17\n")
B="http://localhost:5173"; out=[]
def ok(m): out.append("PASS "+m)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1280,"height":860}); errs=[]
    pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
    pg.goto(B+"/login")
    pg.fill("#email","teacher@edupredict.dev"); pg.fill("#pw","wrong"); pg.click("form button[type=submit]")
    expect(pg.get_by_role("alert")).to_contain_text("don't match"); ok("wrong password shows error")
    pg.click("button[aria-label='Open the demo as Teacher']"); pg.wait_for_url("**/dashboard"); ok("demo sign-in")
    expect(pg.locator("text=Needs attention").first).to_be_visible()
    pg.keyboard.press("/"); assert pg.evaluate("document.activeElement.type")=="search"; ok("/ focuses search")
    pg.keyboard.type("zzzz"); expect(pg.locator("text=No students match")).to_be_visible(); ok("no-match empty state")
    pg.click("text=Clear filters"); pg.fill("input[type=search]","STU-1024")
    expect(pg.locator("main li")).to_have_count(1); ok("search narrows to 1")
    pg.fill("input[type=search]","")
    watch_btn = pg.locator("button[aria-pressed]:has-text('Watch')")
    expected = int(watch_btn.locator("span.tabular").inner_text()); watch_btn.click()
    n=pg.locator("main ul li").count(); assert n==expected, (n, expected); ok(f"distribution filter -> {n} watch rows")
    pg.click("button[aria-pressed]:has-text('Watch')"); pg.click("button:has-text('CS-Y2-B')")
    assert pg.locator("main li:has-text('CS-Y2-A')").count()==0; ok("class filter")
    pg.click("button:has-text('All classes')")
    pg.click("text=Re-score"); expect(pg.locator("text=Re-scored")).to_be_visible(); ok("re-score toast")
    pg.locator("main li", has_text="Kasun Fernando").click(); pg.wait_for_url("**/students/*"); ok("row click opens profile")
    pg.click("text=Log intervention"); pg.wait_for_timeout(600)
    assert pg.evaluate("document.activeElement.id")=="action"; ok("Log intervention focuses form")
    pg.select_option("#action","counselling"); pg.fill("#notes","Refer to student wellbeing service"); pg.check("input[type=checkbox]")
    pg.click("text=Save intervention"); expect(pg.locator("text=Intervention logged")).to_be_visible()
    expect(pg.locator("text=Counselling referral").first).to_be_visible(); expect(pg.locator("text=Prediction disputed")).to_be_visible(); ok("intervention saved + disputed badge")
    pg.locator("button:has-text('Mark completed')").first.click(); pg.fill("textarea[id^=outcome]","Attended first session")
    pg.click("text=Save outcome"); expect(pg.locator("text=Attended first session")).to_be_visible(); ok("mark completed with outcome")
    pg.click("nav >> text=Import data"); pg.wait_for_url("**/upload")
    pg.set_input_files("input[type=file]",str(CSV)); expect(pg.locator("text=flow.csv")).to_be_visible()
    pg.click("text=Import assessment marks"); expect(pg.locator("text=Fix these rows")).to_be_visible()
    expect(pg.locator("aside >> text=Row 3")).to_be_visible(); expect(pg.locator("text=Risk estimates refreshed")).to_be_visible(); ok("upload report with row errors")
    pg.set_input_files("input[type=file]",{"name":"x.pdf","mimeType":"application/pdf","buffer":b"%PDF"})
    expect(pg.locator("text=Choose a .csv or .xlsx file")).to_be_visible(); ok("wrong file type rejected")
    pg.click("nav >> text=Model card"); expect(pg.locator("text=Trained on synthetic data")).to_be_visible(); ok("model card")
    # keyboard: skip link first
    pg.goto(B+"/dashboard"); pg.wait_for_timeout(800); pg.keyboard.press("Tab")
    assert "Skip" in pg.evaluate("document.activeElement.textContent"); ok("skip link first tab stop")
        # mobile drawer
    m=b.new_page(viewport={"width":390,"height":844}); m.goto(B+"/login"); m.click("button[aria-label='Open the demo as Student']"); m.wait_for_url("**/me")
    m.click("button[aria-label='Open menu']"); expect(m.locator("dialog[open]")).to_be_visible()
    m.keyboard.press("Escape"); expect(m.locator("dialog[open]")).to_have_count(0); ok("drawer opens and closes on Esc")
    m.goto(B+"/dashboard"); m.wait_for_url("**/me"); ok("student blocked from staff route")
    print("\n".join(out)); print("console errors:", errs); b.close()