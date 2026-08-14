from pathlib import Path

from playwright.sync_api import sync_playwright


ARTIFACT = Path(__file__).with_name("orbital-foundry-combat.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto("http://127.0.0.1:4173", wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")
    page.evaluate("window.__orbitalFoundry.startRun('bulwark-frame')")
    page.wait_for_timeout(3500)
    page.screenshot(path=str(ARTIFACT), full_page=True)
    browser.close()
