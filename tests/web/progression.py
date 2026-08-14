import json
import os

from playwright.sync_api import sync_playwright

GAME_URL = os.environ.get("GAME_URL", "http://127.0.0.1:4173")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto(GAME_URL, wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")

    page.evaluate("window.__orbitalFoundry.startRun('reclaimer-frame')")
    page.evaluate("window.__orbitalFoundry.dismissChapterCard()")
    page.evaluate("window.__orbitalFoundry.setScrap(125)")
    page.evaluate("window.__orbitalFoundry.forceSummary(true)")

    snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert snapshot["profile"]["lifetimeScrap"] == 125
    assert "coolant-loop" in snapshot["unlockedModuleIds"]

    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    persisted = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert persisted["phase"] == "menu"
    assert persisted["profile"]["lifetimeScrap"] == 125
    assert "coolant-loop" in persisted["unlockedModuleIds"]

    text_state = json.loads(page.evaluate("window.render_game_to_text()"))
    assert text_state["career"]["lifetimeScrap"] == 125

    browser.close()
