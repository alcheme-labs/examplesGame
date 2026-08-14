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

    checkpoints = [
        (0, 1, "restore-ring"),
        (4, 2, "escort-freight"),
        (8, 3, "black-pulse-coolant"),
        (12, 4, "launch-relays"),
        (15, 4, "final-ignition"),
    ]

    for stage_index, chapter_number, stage_id in checkpoints:
        page.evaluate(f"window.__orbitalFoundry.setStage({stage_index})")
        state = json.loads(page.evaluate("window.render_game_to_text()"))
        assert state["phase"] == "combat"
        assert state["chapter"]["number"] == chapter_number
        assert state["chapter"]["stageId"] == stage_id
        assert state["chapter"]["objective"]
        assert state["chapter"]["briefing"]
        assert state["missionObjects"]["kind"]

    browser.close()
