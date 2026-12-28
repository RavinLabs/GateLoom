#!/usr/bin/env python3
"""Real headless Chromium Playwright E2E smoke test for GateLoom UI + security middleware.

Usage:
    python3 scripts/e2e-playwright.py http://localhost:8787
"""

import glob
import os
import sys
import urllib.error
import urllib.request
from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:8787"


def find_executable() -> str | None:
    env_path = os.environ.get("PLAYWRIGHT_EXECUTABLE_PATH")
    if env_path and os.path.exists(env_path):
        return env_path
    patterns = [
        os.path.expanduser("~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"),
        os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome"),
    ]
    for pattern in patterns:
        matches = sorted(glob.glob(pattern), reverse=True)
        if matches:
            return matches[0]
    if os.path.exists("/usr/bin/google-chrome"):
        return "/usr/bin/google-chrome"
    return None


def check_security_headers() -> None:
    with urllib.request.urlopen(f"{BASE_URL}/api/health", timeout=5) as resp:
        assert resp.status == 200, f"Expected 200 from /api/health, got {resp.status}"
        req_id = resp.headers.get("X-Request-Id")
        assert req_id and len(req_id) >= 8, f"Missing X-Request-Id header: {req_id!r}"

    req = urllib.request.Request(
        f"{BASE_URL}/api/scans",
        data=b"{}",
        method="POST",
        headers={"Content-Type": "application/json", "Origin": "https://evil.example.com"},
    )
    try:
        urllib.request.urlopen(req, timeout=5)
        raise AssertionError("Expected 403 for foreign Origin mutating POST /api/scans")
    except urllib.error.HTTPError as err:
        assert err.code == 403, f"Expected 403 for foreign Origin, got {err.code}"
    print("[pass] security headers: X-Request-Id present, foreign Origin blocked (403)")


def check_ui_flows() -> None:
    console_errors: list[str] = []
    page_errors: list[str] = []
    with sync_playwright() as p:
        exe = find_executable()
        launch_opts = {"headless": True}
        if exe:
            launch_opts["executable_path"] = exe
        browser = p.chromium.launch(**launch_opts)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto(BASE_URL, wait_until="networkidle", timeout=15000)
        body_text = page.locator("body").inner_text()
        assert "GateLoom" in body_text, "GateLoom branding missing on initial load"
        print("[pass] initial load: GateLoom rendered")

        # Navigate to Composer and verify GitHub ↔ Local toggle
        page.get_by_role("button", name="Composer").first.click()
        page.wait_for_timeout(400)
        local_btn = page.get_by_role("button", name="Local").first
        github_btn = page.get_by_role("button", name="GitHub").first
        local_btn.wait_for(state="visible", timeout=5000)
        local_btn.click()
        page.wait_for_timeout(200)
        github_btn.click()
        print("[pass] composer: GitHub <-> Local toggle visible and clickable")

        # Navigate to Settings (lazy-loaded chunk)
        page.get_by_role("button", name="Settings").first.click()
        page.get_by_role("navigation", name="Settings sections").wait_for(state="visible", timeout=5000)
        print("[pass] settings: lazy-loaded Settings view rendered")

        # Return to Overview
        page.get_by_role("button", name="Overview").first.click()
        page.wait_for_timeout(300)
        print("[pass] navigation: returned to Overview cleanly")

        browser.close()

    assert not page_errors, f"Uncaught page errors: {page_errors}"
    assert not console_errors, f"Console errors: {console_errors}"
    print("[pass] zero console errors & zero uncaught page errors")


if __name__ == "__main__":
    check_security_headers()
    check_ui_flows()
    print("ALL PLAYWRIGHT E2E CHECKS PASSED")
