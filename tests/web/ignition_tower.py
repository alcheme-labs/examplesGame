from pathlib import Path
import json
import os

from playwright.sync_api import sync_playwright


GAME_URL = os.environ.get("GAME_URL", "http://127.0.0.1:4173")
ARTIFACT = Path(__file__).with_name("last-ignition-ignite-tower.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1200})

    page.goto(GAME_URL, wait_until="domcontentloaded")
    page.evaluate("window.localStorage.clear()")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector("canvas")

    page.evaluate("window.__orbitalFoundry.startRun('bulwark-frame')")
    page.evaluate("window.__orbitalFoundry.setStage(3)")
    page.evaluate("window.__orbitalFoundry.clearEnemies()")
    page.evaluate("window.__orbitalFoundry.setPlayerPosition(480, 120)")
    page.evaluate("window.__orbitalFoundry.setIgnitionTowerPhase('ignite')")
    page.evaluate("window.__orbitalFoundry.spawnEnemy('relay-leech')")
    page.evaluate("window.__orbitalFoundry.spawnEnemy('forge-warden')")
    page.evaluate("window.__orbitalFoundry.primeThreatTelegraph('forge-warden')")
    page.wait_for_timeout(350)

    state = json.loads(page.evaluate("window.render_game_to_text()"))
    assert state["chapter"]["stageId"] == "ignite-tower"
    assert state["ignitionTower"]["phase"] == "ignite"
    assert state["boss"]["phase"] == 1
    assert state["telegraphs"]
    assert state["telegraphs"][0]["name"] == "Axis Salvo"
    enemy_kinds = {enemy["kind"] for enemy in state["enemies"]}
    assert "relay-leech" in enemy_kinds
    assert "forge-warden" in enemy_kinds

    page.screenshot(path=str(ARTIFACT), full_page=True)
    browser.close()
