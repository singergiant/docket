"""Render docs/social/banner.html to docs/social/preview.png (1280x640, GitHub social preview)."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 640}, device_scale_factor=1)
    page.goto(Path("docs/social/banner.html").resolve().as_uri())
    page.wait_for_timeout(500)
    page.screenshot(path="docs/social/preview.png")
    browser.close()
    print("saved docs/social/preview.png")
