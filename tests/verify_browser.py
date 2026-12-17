#!/usr/bin/env python3
"""Headless Chromium verification of the Schedule 1-A page and the Box 14 verifier.

    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/gl \
        python3 tests/verify_browser.py
"""
import http.server
import json
import os
import socketserver
import sys
import threading

import quickjs
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SHOTS = os.path.join(HERE, "shots")
PORT = 8784
BASE = f"http://127.0.0.1:{PORT}"

os.makedirs(SHOTS, exist_ok=True)
results = []


def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:400]})
    print(("  ok   " if cond else "  FAIL ") + name + ((" — " + str(detail)[:240]) if (detail and not cond) else ""))


def fmt(n):
    v = round(n)
    return ("-$" if v < 0 else "$") + f"{abs(v):,}"


def engine():
    ctx = quickjs.Context()
    ctx.eval("var window = globalThis; var self = globalThis; var console = { log: function(){} };")
    with open(os.path.join(REPO, "engine.js"), encoding="utf-8") as f:
        ctx.eval(f.read())
    return ctx


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=REPO, **kw)

    def log_message(self, *a):
        pass


def js(ctx, expr):
    return json.loads(ctx.eval("JSON.stringify(" + expr + ")"))


def main():
    ctx = engine()
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            page = browser.new_context(viewport={"width": 1280, "height": 1000},
                                       accept_downloads=True).new_page()
            errors, console = [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: console.append((m.type, m.text)) if m.type == "error" else None)
            page.goto(BASE + "/", wait_until="load")
            page.wait_for_timeout(500)

            check("no page errors", not errors, errors[:3])
            check("no console errors", not console, console[:3])
            check("GA4 present", page.evaluate("!!document.querySelector('script[src*=\"googletagmanager\"]')"))
            title = page.title()
            check("title within 35-60 chars", 35 <= len(title) <= 60, (len(title), title))
            check("canonical intact", page.get_attribute("link[rel=canonical]", "href") == "https://loodatools.com/schedule-1a-w4/")
            check("og:image intact", "og.png" in (page.get_attribute("meta[property='og:image']", "content") or ""))
            check("E-E-A-T bar intact", page.locator("aside.eat").count() == 1)
            check("feedback banner intact", page.locator("aside.idb").count() == 1)

            # --- verifier default (1.5x)
            v15 = js(ctx, "Schedule1AEngine.overtimeVerifier({otHours:300,regularRate:30,multiplier:1.5,box14:0,"
                          "autoGratuity:0,tips:15000})")
            body = page.inner_text("#verifyBody")
            check("premium shown", fmt(v15["premium"]) in body, body[:200])
            check("shortcut called exact at 1.5x", "exact" in body, body[:220])
            check("headline numbers match the engine", fmt(v15["otPay"]) in body and fmt(v15["thirdShortcut"]) in body,
                  body[:220])

            # --- double time breaks the shortcut
            page.select_option("#multiplier", "2")
            page.wait_for_timeout(300)
            v2 = js(ctx, "Schedule1AEngine.overtimeVerifier({otHours:300,regularRate:30,multiplier:2,box14:0,"
                         "autoGratuity:0,tips:15000})")
            body = page.inner_text("#verifyBody")
            check("double time premium unchanged", fmt(v2["premium"]) in body)
            check("shortcut overstatement shown", fmt(v2["shortcutOverstatement"]) in body, body[:260])
            callout = page.inner_text("#verifyCallout")
            check("callout explains double time", "only 0.5" in callout.lower() or "0.5 ×" in callout, callout[:200])
            check("callout claims a third", "33.3%" in callout, callout[:200])

            # --- box 14 overstated
            page.fill("#box14", "6000")
            page.wait_for_timeout(300)
            check("box 14 excess flagged", fmt(1500) in page.inner_text("#verifyBody"),
                  page.inner_text("#verifyBody")[-200:])
            check("callout sends you back to payroll", "payroll" in page.inner_text("#verifyCallout").lower())

            # --- auto-gratuity
            page.fill("#autoGratuity", "3000")
            page.wait_for_timeout(300)
            check("tips reduced by the auto-gratuity", fmt(12000) in page.inner_text("#verifyBody"),
                  page.inner_text("#verifyBody")[-260:])
            check("auto-gratuity note", "service charge" in page.inner_text("#verifyCallout").lower())

            # --- SALT phase-down
            page.fill("#magi", "600000")
            page.wait_for_timeout(400)
            year_now = page.input_value("#year")
            salt = js(ctx, "Schedule1AEngine.saltAllowance({year:%s,magi:600000,saltPaid:15000})" % year_now)
            vb = page.inner_text("#verifyBody")
            check("SALT cap phase-down shown", fmt(salt["allowed"]) in vb, vb[-200:])
            check("SALT disallowed shown", fmt(salt["disallowed"]) in vb, vb[-200:])
            check("phase-down note in the callout", "SALT" in page.inner_text("#verifyCallout"))
            page.fill("#magi", "110000")
            page.wait_for_timeout(300)

            # --- apply the premium to the stack
            page.click("#applyOtBtn")
            page.wait_for_timeout(400)
            check("apply writes the premium into the overtime field",
                  page.input_value("#overtime") == "4500", page.input_value("#overtime"))
            check("apply confirmation shown", "applied" in page.inner_text("#applyMsg").lower(), page.inner_text("#applyMsg"))

            # --- existing output still works
            check("verdict still rendered", "Step 4(b)" in page.inner_text("#verdictBig") or "$" in page.inner_text("#verdictBig"),
                  page.inner_text("#verdictBig")[:120])
            check("W-4 table still filled", page.eval_on_selector_all("#w4Body tr", "e => e.length") >= 8,
                  page.eval_on_selector_all("#w4Body tr", "e => e.length"))

            # --- comparison section
            check("compare table has three columns", page.eval_on_selector_all("#compare table thead th", "e => e.length") == 3)
            check("compare names the shortcut", "÷ 3" in page.inner_text("#compare"))
            check("official links present", page.eval_on_selector_all("#compare a[href^='https://']", "e => e.length") >= 5)

            with page.expect_download(timeout=15000) as dl:
                page.click("#pngBtn")
            dl.value.save_as(os.path.join(SHOTS, "card.png"))
            from PIL import Image
            check("PNG card downloads", Image.open(os.path.join(SHOTS, "card.png")).size[0] > 500)

            page.screenshot(path=os.path.join(SHOTS, "desktop.png"), full_page=True)
            check("no overflow at 1280", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
                  page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))

            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + "/", wait_until="load")
            page.wait_for_timeout(500)
            page.screenshot(path=os.path.join(SHOTS, "mobile.png"), full_page=True)
            over = page.evaluate("""() => {
                const vw = window.innerWidth, bad = [];
                document.querySelectorAll('body *').forEach(el => {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && (r.right > vw + 1.5 || r.left < -1.5)) {
                        const st = getComputedStyle(el);
                        if (st.position === 'absolute' || st.position === 'fixed') return;
                        let a = el.parentElement;
                        while (a && a !== document.body) {
                            const s2 = getComputedStyle(a);
                            if (s2.overflowX === 'auto' || s2.overflowX === 'scroll') return;
                            a = a.parentElement;
                        }
                        bad.push(el.tagName + (el.id ? '#' + el.id : '') + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
                    }
                });
                return bad.slice(0, 5);
            }""")
            check("no element overflows at 390", not over, over)
            check("no sideways scroll at 390", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
                  page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
            check("verifier visible at 390", page.is_visible("#verifyBody"))
            page.select_option("#multiplier", "2")
            page.wait_for_timeout(300)
            check("verifier works on mobile", "overstates" in page.inner_text("#verifyBody"))
            browser.close()
    finally:
        httpd.shutdown()

    failed = [r for r in results if not r["ok"]]
    print(f"\n{len(results) - len(failed)}/{len(results)} browser checks passed")
    with open(os.path.join(HERE, "browser-report.json"), "w") as f:
        json.dump(results, f, indent=1)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
