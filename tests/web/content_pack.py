from pathlib import Path
import json

from playwright.sync_api import sync_playwright


ARTIFACT = Path(__file__).with_name("orbital-foundry-content-pack.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto("http://127.0.0.1:4173", wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")

    page.evaluate("window.__orbitalFoundry.startRun('reclaimer-frame')")
    page.evaluate("window.__orbitalFoundry.forceDraft()")
    page.evaluate("window.__orbitalFoundry.pickDraft(0)")
    page.evaluate("window.__orbitalFoundry.forceDraft()")
    page.evaluate("window.__orbitalFoundry.pickDraft(0)")

    page.evaluate("window.__orbitalFoundry.spawnEnemy('shard-caster')")
    page.evaluate("window.__orbitalFoundry.spawnEnemy('crusher')")
    page.wait_for_timeout(600)

    snapshot = page.evaluate("window.__orbitalFoundry.getSnapshot()")
    assert snapshot["waveIndex"] == 2
    assert snapshot["phase"] == "combat"
    assert snapshot["enemies"] >= 2
    assert snapshot["currentChassisId"] == "reclaimer-frame"

    text_state = json.loads(page.evaluate("window.render_game_to_text()"))
    enemy_kinds = {enemy["kind"] for enemy in text_state["enemies"]}
    assert "shard-caster" in enemy_kinds
    assert "crusher" in enemy_kinds

    page.screenshot(path=str(ARTIFACT), full_page=True)
    browser.close()
