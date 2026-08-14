import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


GAME_URL = os.environ.get("GAME_URL", "http://127.0.0.1:4173")
ARTIFACT = Path(__file__).with_name("last-ignition-directive-draft.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto(GAME_URL, wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")

    page.evaluate("window.__orbitalFoundry.startRun('striker-frame')")
    page.evaluate("window.__orbitalFoundry.dismissChapterCard()")
    page.evaluate("window.__orbitalFoundry.setStage(3)")
    page.evaluate("window.__orbitalFoundry.forceDraft()")

    state = json.loads(page.evaluate("window.render_game_to_text()"))
    snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")

    assert snapshot["phase"] == "draft"
    assert len(snapshot["draftOffers"]) == 3
    assert state["chapter"]["stageId"] == "ignite-tower"

    page.screenshot(path=str(ARTIFACT), full_page=True)
    browser.close()
