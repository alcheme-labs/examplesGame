import os
from pathlib import Path

from playwright.sync_api import sync_playwright


GAME_URL = os.environ.get("GAME_URL", "http://127.0.0.1:4173")
ARTIFACT = Path(__file__).with_name("last-ignition-frontdoor.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1400})

    page.goto(GAME_URL, wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle")

    assert page.locator(".chapter-rail").count() == 1
    assert page.locator(".launch-action").count() == 1
    assert page.locator(".signal-strip .signal-pill").count() >= 3
    page.screenshot(path=str(ARTIFACT), full_page=True)

    browser.close()
