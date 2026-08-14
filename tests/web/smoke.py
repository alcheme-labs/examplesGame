from pathlib import Path
import json
import os

from playwright.sync_api import sync_playwright


ARTIFACT = Path(__file__).with_name("orbital-foundry-smoke.png")

GAME_URL = os.environ.get("GAME_URL", "http://127.0.0.1:4173")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto(GAME_URL, wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")

    heading = page.locator("h1").text_content()
    assert heading is not None and "Carry the last fire" in heading

    text_state = page.evaluate("window.render_game_to_text && window.render_game_to_text()")
    parsed_text_state = json.loads(text_state)
    assert parsed_text_state["coordinateSystem"].startswith("origin top-left")
    assert parsed_text_state["phase"] == "menu"
    assert parsed_text_state["chapter"]["stageId"] == "restore-ring"
    assert parsed_text_state["career"]["attemptLog"] == []
    assert parsed_text_state["career"]["chapterLedger"]["1"]["attempts"] == 0
    assert parsed_text_state["options"][0]["starterBuild"]

    snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert snapshot["phase"] == "menu"
    assert snapshot["profile"]["lifetimeScrap"] == 0
    assert snapshot["currentChassisId"] == "striker-frame"
    assert snapshot["build"] == "Conductive Cascade"

    page.evaluate("window.__orbitalFoundry.showBriefing('striker-frame')")
    briefing_state = json.loads(page.evaluate("window.render_game_to_text()"))
    assert briefing_state["phase"] == "briefing"
    assert briefing_state["chapter"]["briefing"]
    assert briefing_state["build"]["name"] == "Conductive Cascade"

    page.evaluate("window.__orbitalFoundry.startRun('striker-frame')")
    chapter_card_state = json.loads(page.evaluate("window.render_game_to_text()"))
    assert chapter_card_state["phase"] == "chapter-card"
    assert chapter_card_state["chapterCard"]["headline"]
    page.evaluate("window.__orbitalFoundry.dismissChapterCard()")
    combat_snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert combat_snapshot["phase"] == "combat"
    assert combat_snapshot["waveIndex"] == 0
    assert combat_snapshot["stageId"] == "restore-ring"
    assert isinstance(combat_snapshot["hull"], int)
    assert combat_snapshot["hull"] == 100
    assert combat_snapshot["loadout"][0] == "pulse-cannon"
    assert "ion-fan" in combat_snapshot["loadout"]
    assert combat_snapshot["build"] == "Conductive Cascade"

    page.evaluate("window.__orbitalFoundry.forceDraft()")
    draft_snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert draft_snapshot["phase"] == "draft"
    assert len(draft_snapshot["draftOffers"]) == 3

    page.evaluate("window.__orbitalFoundry.pickDraft(0)")
    upgraded_snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert upgraded_snapshot["phase"] == "combat"
    assert upgraded_snapshot["waveIndex"] == 1

    page.evaluate("window.__orbitalFoundry.forceSummary(true)")
    win_snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert win_snapshot["phase"] == "win"
    assert win_snapshot["profile"]["attemptLog"][0]["result"] == "victory"
    assert win_snapshot["profile"]["attemptLog"][0]["buildName"] == "Conductive Cascade"
    assert win_snapshot["profile"]["chapterLedger"]["1"]["victories"] >= 1

    page.screenshot(path=str(ARTIFACT), full_page=True)
    browser.close()
