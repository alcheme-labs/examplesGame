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
    page.evaluate("window.__orbitalFoundry.setStage(2)")

    before = json.loads(page.evaluate("window.render_game_to_text()"))
    assert "objectivePrompt" in before
    assert "gold memory core" in before["objectivePrompt"]

    page.evaluate("window.__orbitalFoundry.setPlayerPosition(480, 184)")
    page.evaluate("window.advanceTime(100)")
    after = json.loads(page.evaluate("window.render_game_to_text()"))
    assert after["missionObjects"]["collected"] is True
    assert "green archive lift" in after["objectivePrompt"]

    browser.close()
