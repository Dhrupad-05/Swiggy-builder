import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None, args=["--no-sandbox"])
    for width in (390, 1280):
        p=browser.new_page(viewport={"width":width,"height":844})
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.goto(os.getenv("BASE_URL","http://localhost:3000"))
        expect(p.get_by_text("Welcome back")).to_be_visible(timeout=9000)
        if os.getenv("CAPTURE"): p.screenshot(path=f"/tmp/auth{width}.png",full_page=True)
        p.get_by_text("Forgot password?").click()
        expect(p.get_by_role("heading",name="Reset password")).to_be_visible()
        p.get_by_text("Back to sign in").click()
        p.get_by_text("Create account").click()
        expect(p.get_by_label("Email address")).to_be_visible()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"auth UI passed")
        p.close()
    browser.close()
