/* LoodaTools · schedule-1a-w4 · engine tests (Box 14 verifier + SALT cap)
 * Run with:  python3 run_tests_quickjs.py
 */
(function () {
  "use strict";
  var E = (typeof Schedule1AEngine !== "undefined") ? Schedule1AEngine
    : (typeof window !== "undefined" ? window.Schedule1AEngine : require("../engine.js"));
  var tests = [];
  function ok(name, actual, expected, tol) {
    tol = tol === undefined ? 0.005 : tol;
    var pass = (typeof expected === "string") ? String(actual) === expected : Math.abs(actual - expected) <= tol;
    tests.push({ name: name, pass: !!pass, actual: actual, expected: expected });
  }

  /* ------------------------------------------------------- overtime premium */
  var ot = E.overtimeVerifier({ otHours: 300, regularRate: 30, multiplier: 1.5, box14: 0, autoGratuity: 0, tips: 0 });
  ok("overtime pay at 1.5x", ot.otPay, 13500);
  ok("qualified premium is half the regular rate", ot.premium, 4500);
  ok("hourly premium at $30", ot.hourlyPremium, 15);
  ok("divide by 3 is exact at 1.5x", ot.thirdShortcut, 4500);
  ok("shortcut flagged valid", ot.shortcutValid, true);
  ok("no overstatement at 1.5x", ot.shortcutOverstatement, 0);
  ok("nothing reported, so the premium is assumed", ot.reported, 4500);

  var dbl = E.overtimeVerifier({ otHours: 300, regularRate: 30, multiplier: 2, box14: 0, autoGratuity: 0, tips: 0 });
  ok("double time pays 2x", dbl.otPay, 18000);
  ok("double time still earns only 0.5x premium", dbl.premium, 4500);
  ok("divide by 3 overstates double time", dbl.thirdShortcut, 6000);
  ok("shortcut flagged invalid", dbl.shortcutValid, false);
  ok("overstatement amount", dbl.shortcutOverstatement, 1500);
  ok("overstatement percent", dbl.shortcutOverPct, 1 / 3, 0.0001);

  /* ------------------------------------------------------------ box 14 check */
  var over = E.overtimeVerifier({ otHours: 300, regularRate: 30, multiplier: 2, box14: 6000, autoGratuity: 0, tips: 0 });
  ok("reported figure kept", over.reported, 6000);
  ok("excess above the premium", over.excess, 1500);
  var under = E.overtimeVerifier({ otHours: 300, regularRate: 30, multiplier: 1.5, box14: 3000, autoGratuity: 0, tips: 0 });
  ok("under-reported gives no excess", under.excess, 0);
  ok("under-reported gap is shown", under.underReported, 1500);

  /* ------------------------------------------------------------ annual cap */
  var big = E.overtimeVerifier({ otHours: 2000, regularRate: 30, multiplier: 1.5 });
  ok("premium above the single cap", big.premium, 30000);
  ok("premium capped at $12,500", big.premiumCapped, 12500);

  /* ----------------------------------------------------------- auto-gratuity */
  var tips = E.overtimeVerifier({ tips: 20000, autoGratuity: 3000 });
  ok("auto-gratuity removed from tips", tips.tipsQualified, 17000);
  var tipsOver = E.overtimeVerifier({ tips: 2000, autoGratuity: 3000 });
  ok("tips never go below zero", tipsOver.tipsQualified, 0);

  /* ------------------------------------------------------------------ SALT */
  var s26 = E.saltAllowance({ year: 2026, magi: 110000, saltPaid: 15000 });
  ok("2026 SALT cap without phase-down", s26.allowed, 40400);
  ok("SALT paid under the cap is deductible", s26.deductible, 15000);
  ok("nothing disallowed", s26.disallowed, 0);
  ok("not phased down", s26.phasedDown, false);

  var s26b = E.saltAllowance({ year: 2026, magi: 600000, saltPaid: 15000 });
  ok("30% of the excess reduces the cap", s26b.allowed, 11900);
  ok("deductible limited to the reduced cap", s26b.deductible, 11900);
  ok("the rest is disallowed", s26b.disallowed, 3100);
  ok("phase-down flagged", s26b.phasedDown, true);

  var s26c = E.saltAllowance({ year: 2026, magi: 700000, saltPaid: 15000 });
  ok("cap never falls below the $10,000 floor", s26c.allowed, 10000);

  var s27 = E.saltAllowance({ year: 2027, magi: 100000, saltPaid: 50000 });
  ok("2027 cap", s27.allowed, 40804);
  ok("2027 deductible limited to the cap", s27.deductible, 40804);
  ok("2027 excess", s27.disallowed, 9196);

  /* ------------------------------------------- still consistent with analyze */
  var a = E.analyze(E.finalize({ year: 2026, status: "Single", magi: 110000, tipsOk: true, tips: 15000,
    otOk: true, overtime: 4500, seniorYou: false, seniorSpouse: false, autoOk: false, autoInterest: 0,
    payFreq: 26, otherAdj: 0, itemizedExtra: 0 }));
  ok("the premium flows into the overtime deduction", a.deductions.overtime.allowed, 4500);
  ok("tips deduction unchanged", a.deductions.tips.allowed, 15000);

  var pass = 0, fails = [];
  tests.forEach(function (t) { if (t.pass) pass++; else fails.push(t); });
  (typeof window !== "undefined" ? window : globalThis).__looda1ATests = {
    total: tests.length, pass: pass, fail: fails.length,
    failures: fails.map(function (t) { return t.name + " → got " + t.actual + ", expected " + t.expected; })
  };
  if (typeof console !== "undefined" && console.log) {
    console.log("Schedule 1-A engine tests: " + pass + " passed, " + fails.length + " failed of " + tests.length);
    fails.forEach(function (t) { console.log("  x " + t.name + " → got " + t.actual + ", expected " + t.expected); });
  }
})();
