# Schedule 1-A Deduction Stack + W-4 Payroll Translator (2026–2027)

Free 2026–2027 calculator that stacks all four OBBBA Schedule 1-A additional deductions — qualified tips (up to $25,000), qualified overtime compensation ($12,500 single / $25,000 MFJ), the enhanced senior deduction ($6,000 per person age 65+), and qualified passenger vehicle loan interest ($10,000) — applies each deduction's own MAGI phase-out, and then translates the total into the **Form W-4 Step 4(b)** amount (2026 W-4 Deductions Worksheet line 15) and the per-paycheck take-home increase. No sign-up.

Live: https://looda0608-art.github.io/schedule-1a-w4/

- `index.html` — page, SEO meta, FAQ JSON-LD, GA4 (G-T49T0RE5WC)
- `engine.js` — pure calculation engine (browser + Node)
- `app.js` — UI, share URL, PNG result card, print
- `style.css` — styles (dark theme, print stylesheet)
- `tests/test_engine.js` — 163 engine assertions (Node)
- `tests/crosscheck.py` — independent Python recomputation (12 scenarios)
- `tests/verify_browser.py` — headless Chromium desktop + mobile live verification
- `tests/make_og.py` — 1200×675 OG image render

Sources: 2026 Schedule 1-A (Form 1040); IRC §224, §225, §151(d)(5)(C), §163(h)(4); 2026 Form W-4 p.4; IRS FS-2026-04, FS-2026-13, Pub. 6126, Pub. 6142, Pub. 505 (2026); Rev. Proc. 2025-32; Rev. Proc. 2026-35; California FTB conformity notes.

Not tax advice.
