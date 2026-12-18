from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
SCREENSHOTS_DIR = ROOT_DIR / "screenshots"
SCREENSHOTS_DIR.mkdir(exist_ok=True)

PORT = int(os.environ.get("KINETRIONA_E2E_PORT", "8041"))
BASE_URL = f"http://127.0.0.1:{PORT}"

FORBIDDEN_TERMS = [
    "mock data",
    "lorem ipsum",
    "coming soon",
    "test machine",
    "test asset",
    "dummy",
    "placeholder",
    "coimbatore",
    "scada",
    "digital twin",
]

ROUTES_TO_VERIFY = [
    "/plant-map",
    "/assets",
    "/assets/1",
    "/asset-registration",
    "/sensors",
    "/sensors/1",
    "/sensor-registration",
    "/alerts",
    "/alerts/1",
    "/work-orders",
    "/work-orders/1",
    "/maintenance",
    "/maintenance-calendar",
    "/technician-workspace",
    "/spare-parts",
    "/spare-parts/1",
    "/reports",
    "/models",
    "/process-monitoring",
    "/production-analytics",
    "/data-ingestion",
    "/settings",
    "/plant-settings",
    "/users",
    "/audit-log",
    "/notifications",
    "/profile",
]

RESPONSIVE_VIEWPORTS = [
    (1920, 1080),
    (1536, 1024),
    (1440, 900),
    (1280, 800),
    (1024, 768),
    (768, 1024),
    (390, 844),
    (360, 800),
]


def wait_for_health(url: str, timeout: int = 30) -> bool:
    start = time.time()
    while time.time() - start < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


def main() -> None:
    python_exe = str(ROOT_DIR / ".venv" / "Scripts" / "python.exe")
    log_file = open(ROOT_DIR / "debug_e2e_server.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [
            python_exe,
            "-m",
            "uvicorn",
            "app.main:app",
            "--app-dir",
            "backend",
            "--host",
            "127.0.0.1",
            "--port",
            str(PORT),
        ],
        cwd=str(ROOT_DIR),
        stdout=log_file,
        stderr=log_file,
    )

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    forbidden_hits: list[str] = []
    overflow_failures: list[str] = []

    try:
        if not wait_for_health(f"{BASE_URL}/api/health"):
            raise RuntimeError("KINETRIONA backend failed to start on port 8041.")
        print(f"[+] Server healthy at {BASE_URL}", flush=True)

        with sync_playwright() as p:
            launch_args = ["--enable-webgl", "--ignore-gpu-blocklist"]
            try:
                browser = p.chromium.launch(headless=True, args=launch_args)
            except Exception:
                ms_pw = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
                candidates = sorted(ms_pw.glob("chromium-*/chrome-win64/chrome.exe"), reverse=True)
                if not candidates:
                    candidates = sorted(ms_pw.glob("chromium_headless_shell-*/chrome-headless-shell-win64/chrome-headless-shell.exe"), reverse=True)
                if candidates:
                    browser = p.chromium.launch(headless=True, executable_path=str(candidates[0]), args=launch_args)
                else:
                    browser = p.chromium.launch(headless=True, channel="msedge", args=launch_args)
            # Delete all old screenshots so only fresh 16:9 high-resolution captures remain
            for old_file in SCREENSHOTS_DIR.glob("*.png"):
                old_file.unlink()
            print("[+] Cleared old screenshots", flush=True)

            context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
            page = context.new_page()

            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on(
                "response",
                lambda resp: failed_requests.append(f"{resp.status} {resp.url}") if resp.status >= 500 else None,
            )

            # 1. Measure initial dashboard load + test Top Critical Warning + hotspot interactivity at 1920x1080 (16:9)
            t0 = time.perf_counter()
            page.goto(f"{BASE_URL}/plant-map", wait_until="domcontentloaded")
            page.wait_for_selector("text=P-104 | Centrifugal Pump", timeout=15000)
            load_ms = round((time.perf_counter() - t0) * 1000, 1)
            print(f"[+] Initial /plant-map render: {load_ms} ms", flush=True)

            # Click M-208 hotspot -> verify right inspection updates -> click P-104 back
            page.locator("button", has_text="M-208").first.click()
            page.wait_for_selector("text=M-208 | Electric Motor", timeout=8000)
            page.locator("button", has_text="P-104").first.click()
            page.wait_for_selector("text=P-104 | Centrifugal Pump", timeout=8000)
            page.wait_for_selector("text=Top Critical Component", timeout=8000)
            page.wait_for_timeout(800)
            page.screenshot(path=str(SCREENSHOTS_DIR / "01_plant_overview_3d.png"))
            print("[+] Captured 01_plant_overview_3d.png (1920x1080)", flush=True)

            # Test Top Critical Component "Focus in 3D" button & verify camera stays stable across live poll
            page.get_by_role("button", name="Focus in 3D").click()
            page.wait_for_timeout(1200)
            page.get_by_role("button", name="Overview").click()
            page.wait_for_timeout(1000)
            page.locator("button", has_text="P-104").first.click()
            page.wait_for_selector("text=P-104 | Centrifugal Pump", timeout=8000)
            page.get_by_role("button", name="Focus P-104").click()
            page.wait_for_timeout(1200)
            before_box = page.locator("button", has_text="P-104").first.bounding_box()
            page.wait_for_timeout(5600)
            after_box = page.locator("button", has_text="P-104").first.bounding_box()
            assert before_box and after_box
            assert abs(before_box["x"] - after_box["x"]) < 3 and abs(before_box["y"] - after_box["y"]) < 3, (
                f"3D camera shifted unexpectedly across live poll: {before_box} vs {after_box}"
            )
            page.screenshot(path=str(SCREENSHOTS_DIR / "extra_09_p104_closeup.png"))

            # Test real mouse-drag orbit rotation on an unobstructed spot of the 3D canvas
            canvas_box = page.locator("canvas").first.bounding_box()
            assert canvas_box
            cx = canvas_box["x"] + canvas_box["width"] * 0.22
            cy = canvas_box["y"] + canvas_box["height"] * 0.55
            pre_orbit_box = page.locator("button", has_text="M-208").first.bounding_box()
            page.mouse.move(cx, cy)
            page.mouse.down()
            page.mouse.move(cx + 190, cy - 45, steps=12)
            page.mouse.up()
            page.wait_for_timeout(450)
            post_orbit_box = page.locator("button", has_text="M-208").first.bounding_box()
            assert pre_orbit_box and post_orbit_box
            orbit_delta = abs(pre_orbit_box["x"] - post_orbit_box["x"]) + abs(pre_orbit_box["y"] - post_orbit_box["y"])
            assert orbit_delta > 20, f"Orbit drag did not rotate camera smoothly: delta={orbit_delta}"
            print(f"[+] Verified 3D mouse-drag orbit rotation (M-208 delta={orbit_delta:.1f}px)", flush=True)

            # Main 3D Showcase Views + Extra Verification Views (all 1920x1080 16:9)
            zone_shots = [
                ("ZONE 08", "03_zone08_filling_line.png"),
                ("ZONE 11", "04_zone11_packaging.png"),
                ("ZONE 13", "05_zone13_14_dispatch.png"),
                ("ZONE 01", "extra_10_zone01_intake.png"),
                ("ZONE 04", "extra_11_zone04_05_disinfection.png"),
                ("ZONE 09", "extra_12_zone09_cp90_reject.png"),
                ("ZONE 10", "extra_13_zone10_labeling.png"),
                ("ZONE 12", "extra_14_zone12_robot.png"),
            ]
            for zcode, fname in zone_shots:
                page.locator('select[aria-label="Select 3D Production Zone"]').select_option(zcode)
                page.wait_for_timeout(1200)
                page.screenshot(path=str(SCREENSHOTS_DIR / fname))
                print(f"[+] Captured {fname}", flush=True)

            page.locator('select[aria-label="Select 3D Production Zone"]').select_option("")
            page.wait_for_timeout(800)

            # 2. Authenticate via /login UI
            page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
            page.wait_for_selector("input[type='password']", timeout=10000)
            page.locator("input[type='password']").fill("Kinetriona#2026")
            page.get_by_role("button", name="Sign In").click()
            page.wait_for_url("**/plant-map", timeout=10000)
            print("[+] Authenticated via /login UI", flush=True)

            # 3. Verify all 27 routes load cleanly without forbidden wording or errors
            screenshot_map = {
                "/process-monitoring": "02_operations_console.png",
                "/assets/1": "06_asset_detail.png",
                "/sensors/1": "07_sensor_telemetry.png",
                "/reports": "08_reliability_reports.png",
                "/alerts": "extra_15_alerts.png",
                "/work-orders": "extra_16_work_orders.png",
                "/models": "extra_17_models.png",
            }
            for route in ROUTES_TO_VERIFY:
                page.goto(f"{BASE_URL}{route}", wait_until="domcontentloaded")
                page.wait_for_timeout(800)
                body_text = page.locator("body").inner_text().lower()
                assert len(body_text.strip()) > 30, f"Empty page body on {route}"
                for term in FORBIDDEN_TERMS:
                    if term in body_text:
                        forbidden_hits.append(f"{route}: '{term}'")
                if route in screenshot_map:
                    if route == "/reports":
                        page.wait_for_timeout(1600)
                    page.screenshot(path=str(SCREENSHOTS_DIR / screenshot_map[route]))
                    print(f"[+] Captured {screenshot_map[route]}", flush=True)

            # 4. Responsive viewport verification across all 8 required resolutions
            for w, h in RESPONSIVE_VIEWPORTS:
                page.set_viewport_size({"width": w, "height": h})
                page.goto(f"{BASE_URL}/plant-map", wait_until="domcontentloaded")
                page.wait_for_timeout(550)
                overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                if overflow > 2:
                    overflow_failures.append(f"{w}x{h} overflow={overflow}px")
            print("[+] Responsive viewport sweep complete across 8 resolutions", flush=True)

            # 5. Mobile technician workspace screenshot at 390x844
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(f"{BASE_URL}/technician-workspace", wait_until="domcontentloaded")
            page.wait_for_timeout(600)
            page.screenshot(path=str(SCREENSHOTS_DIR / "extra_18_mobile_technician.png"))
            print("[+] Captured extra_18_mobile_technician.png (390x844)", flush=True)

            browser.close()

        print("\n=== PLAYWRIGHT E2E SUMMARY ===")
        print(f"Routes verified: {len(ROUTES_TO_VERIFY)}/{len(ROUTES_TO_VERIFY)}")
        print(f"Console errors: {len(console_errors)} -> {console_errors}")
        print(f"Page errors: {len(page_errors)} -> {page_errors}")
        print(f"Server 5xx errors: {len(failed_requests)} -> {failed_requests}")
        print(f"Forbidden term hits: {len(forbidden_hits)} -> {forbidden_hits}")
        print(f"Responsive overflow failures: {len(overflow_failures)} -> {overflow_failures}")

        assert len(console_errors) == 0, f"Console errors detected: {console_errors}"
        assert len(page_errors) == 0, f"Page errors detected: {page_errors}"
        assert len(failed_requests) == 0, f"5xx API failures detected: {failed_requests}"
        assert len(forbidden_hits) == 0, f"Forbidden terms found: {forbidden_hits}"
        assert len(overflow_failures) == 0, f"Overflow detected: {overflow_failures}"
        print("[PASS] All Playwright E2E, visual, and responsive checks passed!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        log_file.close()


if __name__ == "__main__":
    main()
