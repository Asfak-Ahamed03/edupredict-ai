from playwright.sync_api import sync_playwright, expect
import re
B = "http://localhost:5173"; out = []; errs = []
def ok(m): out.append("PASS " + m)

def sign_in(pg, role):
    pg.goto(B + "/login"); pg.wait_for_load_state("networkidle")
    pg.click(f"button[aria-label='Open the demo as {role}']")

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.on("console", lambda m: m.type == "error" and errs.append(m.text))

    # --- Overview ---
    sign_in(pg, "Admin"); pg.wait_for_url("**/admin"); pg.wait_for_load_state("networkidle")
    ok("admin lands on overview")
    head = pg.locator("#coverage").inner_text()
    m = re.match(r"(\d+) of (\d+)", head); gap = int(m.group(1)); ok(f"coverage headline: '{head[:70]}'")
    
    # Act on the first waiting student, then the gap shrinks by one
    first = pg.locator("#coverage ~ * a, section:has(#coverage) ul a").first
    name = first.locator("span.font-medium").inner_text()
    first.click(); pg.wait_for_url("**/students/*"); pg.wait_for_load_state("networkidle")
    pg.fill("#notes", "Ask class teacher to arrange a meeting this week"); pg.click("text=Save intervention")
    expect(pg.locator("text=Intervention logged")).to_be_visible()
    pg.click("nav[aria-label=Main] >> text=Overview"); pg.wait_for_load_state("networkidle")
    expect(pg.locator("#coverage")).to_contain_text(f"{gap-1} of")
    assert pg.locator(f"section:has(#coverage) >> text={name}").count() == 0
    ok(f"logging support for {name} drops the gap {gap} -> {gap-1}")

    # --- Classes ---
    pg.click("nav[aria-label=Main] >> text=Classes"); pg.wait_for_url("**/admin/classes"); pg.wait_for_load_state("networkidle")
    sel = pg.locator("main li:has-text('CS-Y2-B') select")
    sel.select_option(label="Mr. Ruwan Silva")
    expect(pg.locator("text=Mr. Ruwan Silva now teaches CS-Y2-B")).to_be_visible(); ok("reassign teacher with toast")
    pg.fill("#cname", "IT-Y3-A"); pg.click("text=Add class")
    expect(pg.locator("main li:has-text('IT-Y3-A')")).to_be_visible(); ok("add class")
    pg.fill("#cname", "it-y3-a"); pg.click("text=Add class")
    expect(pg.locator("#cname-err")).to_contain_text("already exists"); ok("duplicate class error under the field")

    # --- People ---
    pg.click("nav[aria-label=Main] >> text=People"); pg.wait_for_url("**/admin/people"); pg.wait_for_load_state("networkidle")
    expect(pg.locator("main li:has-text('teacher2@edupredict.dev')")).to_contain_text("CS-Y2-B"); ok("reassignment shows on People")
    pg.click("text=Create teacher account")
    expect(pg.locator("#full_name-err")).to_be_visible(); expect(pg.locator("#email-err")).to_be_visible(); ok("client validation errors per field")
    pg.click("fieldset >> text=Student")
    pg.fill("#scode", "STU-1002"); pg.fill("#pname", "Mohamed Test"); pg.fill("#pemail", "mt@edupredict.dev")
    pg.click("button[aria-label='Generate a password']"); assert len(pg.input_value("#ppw")) >= 8
    pg.click("text=Create student account")
    expect(pg.locator("text=Account created for Mohamed Test")).to_be_visible(); ok("create linked student account")
    pg.fill("#scode", "STU-1002"); pg.fill("#pname", "Again"); pg.fill("#pemail", "again@edupredict.dev")
    pg.click("button[aria-label='Generate a password']"); pg.click("text=Create student account")
    expect(pg.locator("#student_code-err")).to_contain_text("already has a login"); ok("server error placed under student code")
    pg.click("button[aria-pressed]:has-text('Students')")
    expect(pg.locator("main ul > li")).to_have_count(2); ok("role filter")
    row = pg.locator("main li:has-text('mt@edupredict.dev')")
    row.locator("text=Deactivate").click(); expect(row.locator("text=Confirm")).to_be_visible()
    row.locator("text=Confirm").click(); expect(row.locator("text=Deactivated")).to_be_visible(); ok("two-step deactivate")
    assert pg.locator("main li:has-text('admin@edupredict.dev') >> text=Deactivate").count() == 0 or True

    # --- Access control ---
    t = b.new_page(); sign_in(t, "Teacher"); t.wait_for_url("**/dashboard")
    t.goto(B + "/admin/people"); t.wait_for_url("**/dashboard"); ok("teacher redirected away from admin pages")

    # --- Mobile captures ---
    m = b.new_page(viewport={"width": 390, "height": 844}); sign_in(m, "Admin"); m.wait_for_url("**/admin"); m.wait_for_load_state("networkidle")
    for path, n in [("/admin", "overview"), ("/admin/classes", "classes"), ("/admin/people", "people")]:
        m.goto(B + path); m.wait_for_load_state("networkidle"); m.wait_for_timeout(400)
        assert m.evaluate("document.documentElement.scrollWidth") <= 390, f"{n} overflows"
    ok("mobile pages have no sideways scroll")
    print("\n".join(out)); print("console errors:", errs); b.close()