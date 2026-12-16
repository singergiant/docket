"""Capture README screenshots from a Docket instance seeded with scripts/seed-demo.mjs.

  docker run --rm --network container:docket-demo -v "$PWD:/repo" -w /repo \
    mcr.microsoft.com/playwright/python:v1.49.0-noble \
    sh -c "pip install -q playwright==1.49.0 && python scripts/screenshots.py http://localhost:8440"
"""
import json
import sys
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8440").rstrip("/")
OUT = Path("docs/images")
OUT.mkdir(parents=True, exist_ok=True)

projects = json.load(urllib.request.urlopen(f"{BASE}/api/projects"))["projects"]
lumen = next(p for p in projects if p["key"] == "LUM")


def page_for(browser, theme, view="backlog", width=1440, height=900, mobile=False):
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=2,
        is_mobile=mobile,
        has_touch=mobile,
        color_scheme=theme,
    )
    ctx.add_init_script(
        f"""
        localStorage.setItem('docket_theme', '{theme}');
        localStorage.setItem('docket_last_project', '{lumen["id"]}');
        localStorage.setItem('docket_last_view', '{view}');
        localStorage.setItem('docket_connect_tab', 'claude');
        """
    )
    page = ctx.new_page()
    page.goto(BASE)
    # The live-update stream keeps the network busy, so wait for content instead of "networkidle".
    page.locator("text=Lumen >> visible=true").first.wait_for()
    page.wait_for_timeout(900)
    return page


def shot(page, name):
    path = OUT / f"{name}.png"
    page.screenshot(path=str(path))
    print("saved", path)


with sync_playwright() as pw:
    browser = pw.chromium.launch()

    for theme in ("dark", "light"):
        page = page_for(browser, theme)
        shot(page, f"backlog-{theme}")
        page.get_by_text("Offline mode for the journal editor").first.click()
        page.wait_for_timeout(700)
        shot(page, f"item-{theme}")
        page.context.close()

    page = page_for(browser, "dark")
    page.get_by_role("button", name="Connect agent").first.click()
    page.wait_for_timeout(700)
    shot(page, "connect-dark")
    page.context.close()

    page = page_for(browser, "dark", width=390, height=844, mobile=True)
    shot(page, "mobile-backlog-dark")
    page.get_by_text("Offline mode for the journal editor").first.click()
    page.wait_for_timeout(700)
    shot(page, "mobile-item-dark")
    page.context.close()

    browser.close()
