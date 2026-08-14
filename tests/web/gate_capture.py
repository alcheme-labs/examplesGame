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

    page.evaluate("window.__orbitalFoundry.startRun('striker-frame')")
    page.evaluate("window.__orbitalFoundry.dismissChapterCard()")
    page.evaluate("window.__orbitalFoundry.setStage(1)")
    page.evaluate("window.__orbitalFoundry.setPlayerPosition(188, 320)")
    page.evaluate(
        """
        for (let i = 0; i < 25; i += 1) {
          window.advanceTime(50);
        }
        """
    )

    state = json.loads(page.evaluate("window.render_game_to_text()"))
    assert state["chapter"]["stageId"] == "stabilize-gates"
    assert state["missionObjects"]["left"] > 0.5

    browser.close()
