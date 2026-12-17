/* Schedule 1-A Deduction Stack + W-4 Payroll Translator — calculation engine (2026–2027)
 * Pure calculation, no DOM. Runs in the browser (window.Schedule1AEngine) and in Node (module.exports).
 *
 * Verified facts (IRS, checked 2026-12-16):
 *  - IRC §224 No Tax on Tips (OBBBA §70201): up to $25,000 per return (single or MFJ); qualified tips in an
 *    occupation on IRS.gov/TippedOccupations, reported on W-2 box 12 code "TP" (2026 form), 1099-NEC/MISC/K or
 *    Form 4137; valid SSN; married must file jointly. Phase-out: MAGI over $150,000 ($300,000 MFJ) reduces the
 *    deduction by $100 × floor((MAGI − threshold) ÷ $1,000). Tax years 2025–2028.
 *    2026 Schedule 1-A Part II lines 4–15.
 *  - IRC §225 No Tax on Overtime (OBBBA §70202): up to $12,500 ($25,000 MFJ) of qualified overtime compensation
 *    = the FLSA §7-required overtime premium above the regular rate (the “half” of time-and-a-half); must be
 *    reported on W-2 box 12 code "TT" (tax years after 2025; 2025 transition relief). Same $100 per $1,000 phase-out
 *    over $150,000 / $300,000. 2026 Schedule 1-A Part III lines 16–27.
 *  - IRC §151(d)(5)(C) enhanced deduction for seniors (OBBBA §70103): $6,000 per qualified individual age 65+
 *    by the end of the tax year ($12,000 MFJ if both 65+); reduced by 6% of MAGI over $75,000 ($150,000 MFJ)
 *    per person; SSN required; married must file jointly. Tax years beginning before Jan 1, 2029 (2025–2028).
 *    2026 Schedule 1-A Part V lines 37–43 (born before Jan 2, 1962 for 2026).
 *  - IRC §163(h)(4) qualified passenger vehicle loan interest (OBBBA §70203): up to $10,000 per return (same
 *    $10,000 cap on a joint return); new vehicle whose original use starts with the taxpayer, personal use,
 *    final assembly in the U.S., GVWR under 14,000 lb; loan incurred after Dec 31, 2024 (first lien; refinance
 *    generally eligible); VIN must be reported. Phase-out: $200 for each $1,000 (or portion — rounded up) of
 *    MAGI over $100,000 ($200,000 MFJ). 2026 Schedule 1-A Part IV lines 28–36; Form 1098-VLI box 1 (2026+).
 *  - Schedule 1-A total → Form 1040 line 13a (2026 form; line 13b on the 2025 form). Available with the standard
 *    deduction or itemized deductions.
 *  - 2026 Form W-4 (page 4) Step 4(b) — Deductions Worksheet:
 *      1a tips (total income < $150,000 / $300,000) up to $25,000; 1b overtime premium (< $150,000 / $300,000)
 *      up to $12,500 / $25,000; 1c vehicle loan interest (< $100,000 / $200,000) up to $10,000; 2 = 1a+1b+1c;
 *      3a/3b $6,000 each if 65+ (< $75,000 / $150,000); 4 = 3a+3b; 5 other Schedule 1 Part II adjustments;
 *      11 standard deduction ($32,200 MFJ / $16,100 single); 12 cash charity up to $1,000/$2,000;
 *      14 itemized excess over standard; 15 = 2 + 4 + 5 + 14 → enter on Form W-4 Step 4(b).
 *    IRS Publication 505 (2026) confirms Step 4(b) covers qualified tips, overtime, vehicle loan interest and the
 *    enhanced senior deduction (and the additional standard deduction for age 65+).
 *  - Tax tables: 2026 Rev. Proc. 2025-32 (§4.01, §4.14 standard deduction $32,200 MFJ / $16,100 single, aged
 *    additional $1,650 / $2,050 unmarried); 2027 Rev. Proc. 2026-35 (§3.01, §3.15 standard deduction
 *    $33,200 MFJ / $16,600 single, aged additional $1,700 / $2,100 unmarried).
 *  - State tax: these are federal deductions. States may not conform (e.g., California FTB states it generally
 *    does not conform to OBBBA and does not allow the tips, overtime, senior or vehicle loan interest deductions).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Schedule1AEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var INF = Infinity;
  function br(upper, rate, base, start) { return { upper: upper, rate: rate, base: base, start: start }; }

  var CFG = {
    2026: {
      std: { Single: 16100, MFJ: 32200 },
      agedAdd: { Single: 2050, MFJ: 1650 },
      brackets: {
        MFJ: [br(24800, 0.10, 0, 0), br(100800, 0.12, 2480, 24800), br(211400, 0.22, 11600, 100800),
              br(403550, 0.24, 35932, 211400), br(512450, 0.32, 82048, 403550), br(768700, 0.35, 116896, 512450),
              br(INF, 0.37, 206583.50, 768700)],
        Single: [br(12400, 0.10, 0, 0), br(50400, 0.12, 1240, 12400), br(105700, 0.22, 5800, 50400),
                 br(201775, 0.24, 17966, 105700), br(256225, 0.32, 41024, 201775), br(640600, 0.35, 58448, 256225),
                 br(INF, 0.37, 192979.25, 640600)]
      }
    },
    2027: {
      std: { Single: 16600, MFJ: 33200 },
      agedAdd: { Single: 2100, MFJ: 1700 },
      brackets: {
        MFJ: [br(25600, 0.10, 0, 0), br(104050, 0.12, 2560, 25600), br(218250, 0.22, 11974, 104050),
              br(416650, 0.24, 37098, 218250), br(529100, 0.32, 84714, 416650), br(793650, 0.35, 120698, 529100),
              br(INF, 0.37, 213290.50, 793650)],
        Single: [br(12800, 0.10, 0, 0), br(52025, 0.12, 1280, 12800), br(109125, 0.22, 5987, 52025),
                 br(208325, 0.24, 18549, 109125), br(264550, 0.32, 42357, 208325), br(661375, 0.35, 60349, 264550),
                 br(INF, 0.37, 199237.75, 661375)]
      }
    }
  };

  var DED = {
    tips: { cap: 25000, threshold: { Single: 150000, MFJ: 300000 }, perStep: 100, step: 1000, round: 'down' },
    overtime: { cap: { Single: 12500, MFJ: 25000 }, threshold: { Single: 150000, MFJ: 300000 }, perStep: 100, step: 1000, round: 'down' },
    senior: { each: 6000, threshold: { Single: 75000, MFJ: 150000 }, pct: 0.06 },
    auto: { cap: 10000, threshold: { Single: 100000, MFJ: 200000 }, perStep: 200, step: 1000, round: 'up' }
  };

  var FILING_LABEL = { Single: 'Single', MFJ: 'Married filing jointly' };
  var PAY_LABEL = { 52: 'Weekly (52 paychecks)', 26: 'Biweekly (26 paychecks)', 24: 'Semi-monthly (24 paychecks)', 12: 'Monthly (12 paychecks)' };
  var PAY_FREQS = [52, 26, 24, 12];

  function bracketTax(year, status, taxable) {
    if (!(taxable > 0)) return 0;
    var t = CFG[year].brackets[status];
    for (var i = 0; i < t.length; i++) {
      if (taxable <= t[i].upper) return t[i].base + (taxable - t[i].start) * t[i].rate;
    }
    return 0;
  }

  function marginalRate(year, status, taxable) {
    if (!(taxable > 0)) return 0;
    var t = CFG[year].brackets[status];
    for (var i = 0; i < t.length; i++) {
      if (taxable <= t[i].upper) return t[i].rate;
    }
    return t[t.length - 1].rate;
  }

  function toNum(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }

  function defaults() {
    return {
      year: 2026, status: 'MFJ', magi: 110000,
      tipsOk: true, tips: 15000,
      otOk: true, overtime: 10000,
      seniorYou: true, seniorSpouse: true,
      autoOk: true, autoInterest: 5000,
      payFreq: 26, otherAdj: 0, itemizedExtra: 0
    };
  }

  function finalize(raw) {
    raw = raw || {};
    var year = Number(raw.year) === 2027 ? 2027 : 2026;
    var status = raw.status === 'MFJ' ? 'MFJ' : 'Single';
    var pf = Number(raw.payFreq);
    if (PAY_FREQS.indexOf(pf) < 0) pf = 26;
    return {
      year: year,
      status: status,
      magi: toNum(raw.magi),
      tipsOk: !!raw.tipsOk,
      tips: toNum(raw.tips),
      otOk: !!raw.otOk,
      overtime: toNum(raw.overtime),
      seniorYou: !!raw.seniorYou,
      seniorSpouse: status === 'MFJ' && !!raw.seniorSpouse,
      autoOk: !!raw.autoOk,
      autoInterest: toNum(raw.autoInterest),
      payFreq: pf,
      otherAdj: toNum(raw.otherAdj),
      itemizedExtra: toNum(raw.itemizedExtra)
    };
  }

  function stepReduce(excess, perStep, step, mode) {
    if (!(excess > 0)) return 0;
    var x = excess / step;
    var steps = mode === 'up' ? Math.ceil(x - 1e-9) : Math.floor(x + 1e-9);
    return Math.max(0, steps) * perStep;
  }

  function statusOf(entered, allowed, reduction) {
    if (!(entered > 0)) return 'off';
    if (!(allowed > 0)) return 'zero';
    if (reduction > 0) return 'phaseout';
    return 'full';
  }

  function calcTips(inp) {
    var cap = DED.tips.cap;
    var thr = DED.tips.threshold[inp.status];
    var entered = inp.tipsOk ? inp.tips : 0;
    var capped = Math.min(entered, cap);
    var excess = Math.max(0, inp.magi - thr);
    var reduction = Math.min(capped, stepReduce(excess, DED.tips.perStep, DED.tips.step, DED.tips.round));
    var allowed = Math.max(0, capped - reduction);
    return {
      key: 'tips', label: 'No Tax on Tips', authority: 'IRC §224',
      eligible: !!inp.tipsOk, entered: entered, capped: capped, cap: cap, threshold: thr,
      excess: excess, reduction: reduction, allowed: allowed,
      overCap: entered > cap, status: statusOf(entered, allowed, reduction)
    };
  }

  function calcOvertime(inp) {
    var cap = DED.overtime.cap[inp.status];
    var thr = DED.overtime.threshold[inp.status];
    var entered = inp.otOk ? inp.overtime : 0;
    var capped = Math.min(entered, cap);
    var excess = Math.max(0, inp.magi - thr);
    var reduction = Math.min(capped, stepReduce(excess, DED.overtime.perStep, DED.overtime.step, DED.overtime.round));
    var allowed = Math.max(0, capped - reduction);
    return {
      key: 'overtime', label: 'No Tax on Overtime', authority: 'IRC §225',
      eligible: !!inp.otOk, entered: entered, capped: capped, cap: cap, threshold: thr,
      excess: excess, reduction: reduction, allowed: allowed,
      overCap: entered > cap, status: statusOf(entered, allowed, reduction)
    };
  }

  function calcSenior(inp) {
    var thr = DED.senior.threshold[inp.status];
    var each = DED.senior.each;
    var count = (inp.seniorYou ? 1 : 0) + (inp.status === 'MFJ' && inp.seniorSpouse ? 1 : 0);
    var excess = Math.max(0, inp.magi - thr);
    var perAllowed = Math.max(0, each - excess * DED.senior.pct);
    var cap = each * count;
    var allowed = perAllowed * count;
    var reduction = cap - allowed;
    var st;
    if (count === 0) st = 'off';
    else if (allowed <= 0) st = 'zero';
    else if (reduction > 0) st = 'phaseout';
    else st = 'full';
    return {
      key: 'senior', label: 'Senior deduction (65+)', authority: 'IRC §151(d)(5)(C)',
      eligible: count > 0, count: count, entered: cap, capped: cap, cap: cap, perPerson: perAllowed,
      threshold: thr, excess: excess, reduction: reduction, allowed: allowed,
      overCap: false, status: st
    };
  }

  function calcAuto(inp) {
    var cap = DED.auto.cap;
    var thr = DED.auto.threshold[inp.status];
    var entered = inp.autoOk ? inp.autoInterest : 0;
    var capped = Math.min(entered, cap);
    var excess = Math.max(0, inp.magi - thr);
    var reduction = Math.min(capped, stepReduce(excess, DED.auto.perStep, DED.auto.step, DED.auto.round));
    var allowed = Math.max(0, capped - reduction);
    return {
      key: 'auto', label: 'Auto loan interest', authority: 'IRC §163(h)(4)',
      eligible: !!inp.autoOk, entered: entered, capped: capped, cap: cap, threshold: thr,
      excess: excess, reduction: reduction, allowed: allowed,
      overCap: entered > cap, status: statusOf(entered, allowed, reduction)
    };
  }

  /* ===================================================== W-2 Box 14 verifier
   * IRC §225 reaches only the FLSA §7 overtime premium — the "half" of time and a
   * half on hours over 40 in a workweek. Double-time still contributes only 0.5 ×
   * the regular rate; the rest of the overtime pay is ordinary wages. The IRS
   * "divide box 12 code TT by 3" shortcut is exact only when every overtime hour
   * was paid at exactly 1.5 × the regular rate.
   * Auto-gratuities are service charges, not tips (IRC §224 / Pub. 531), so they
   * never belong in the qualified tips figure.
   */
  var SALT = {
    2026: { cap: 40400, phaseStart: 505000, floor: 10000 },
    2027: { cap: 40804, phaseStart: 510050, floor: 10000 }
  };

  function saltAllowance(inp) {
    inp = inp || {};
    var year = Number(inp.year) === 2027 ? 2027 : 2026;
    var magi = toNum(inp.magi);
    var paid = toNum(inp.saltPaid);
    var y = SALT[year];
    var allowed = Math.max(y.floor, y.cap - 0.30 * Math.max(0, magi - y.phaseStart));
    var deductible = Math.min(paid, allowed);
    return {
      year: year, cap: y.cap, phaseStart: y.phaseStart, floor: y.floor,
      magi: magi, reduction: y.cap - allowed, allowed: allowed,
      paid: paid, deductible: deductible, disallowed: Math.max(0, paid - deductible),
      phasedDown: magi > y.phaseStart
    };
  }

  function overtimeVerifier(inp) {
    inp = inp || {};
    var hours = toNum(inp.otHours);
    var rate = toNum(inp.regularRate);
    var mult = Number(inp.multiplier) === 2 ? 2 : 1.5;
    var box14 = toNum(inp.box14);
    var autoGrat = toNum(inp.autoGratuity);
    var tips = toNum(inp.tips);
    var otPay = hours * rate * mult;
    var premium = hours * rate * 0.5;
    var third = otPay / 3;
    var exact = Math.abs(mult - 1.5) < 1e-9;
    var reported = box14 > 0 ? box14 : premium;
    var cap = DED.overtime.cap.Single;
    return {
      hours: hours, rate: rate, multiplier: mult, regularRate: rate,
      otPay: otPay, premium: premium, premiumCapped: Math.min(premium, cap),
      thirdShortcut: third, shortcutValid: exact,
      shortcutOverstatement: third - premium,
      shortcutOverPct: premium > 0 ? third / premium - 1 : 0,
      box14: box14, reported: reported, excess: Math.max(0, reported - premium),
      underReported: Math.max(0, premium - reported),
      autoGratuity: autoGrat, tipsEntered: tips, tipsQualified: Math.max(0, tips - autoGrat),
      hourlyPremium: rate * 0.5
    };
  }

  function analyze(inp) {
    var year = inp.year, status = inp.status;
    var tips = calcTips(inp);
    var overtime = calcOvertime(inp);
    var senior = calcSenior(inp);
    var auto = calcAuto(inp);
    var total = tips.allowed + overtime.allowed + senior.allowed + auto.allowed;

    // Standard deduction + the older-law additional standard deduction for age 65+ (§63(f)).
    var agedCount = (inp.seniorYou ? 1 : 0) + (inp.status === 'MFJ' && inp.seniorSpouse ? 1 : 0);
    var baseStd = CFG[year].std[status];
    var agedAdd = CFG[year].agedAdd[status] * agedCount;
    var std = baseStd + agedAdd;

    var taxableBefore = Math.max(0, inp.magi - std);
    var taxableAfter = Math.max(0, taxableBefore - total);
    var taxBefore = bracketTax(year, status, taxableBefore);
    var taxAfter = bracketTax(year, status, taxableAfter);
    var savings = taxBefore - taxAfter;

    var payFreq = inp.payFreq;
    var perPaycheck = savings / payFreq;

    // 2026 Form W-4 Step 4(b) — Deductions Worksheet (literal worksheet conditions).
    var lessTipOt = inp.magi <= DED.tips.threshold[status];
    var lessAuto = inp.magi <= DED.auto.threshold[status];
    var lessSenior = inp.magi <= DED.senior.threshold[status];

    var l1a = (inp.tipsOk && lessTipOt) ? Math.min(inp.tips, DED.tips.cap) : 0;
    var l1b = (inp.otOk && lessTipOt) ? Math.min(inp.overtime, DED.overtime.cap[status]) : 0;
    var l1c = (inp.autoOk && lessAuto) ? Math.min(inp.autoInterest, DED.auto.cap) : 0;
    var l2 = l1a + l1b + l1c;
    var l3a = (inp.seniorYou && lessSenior) ? DED.senior.each : 0;
    var l3b = (status === 'MFJ' && inp.seniorSpouse && lessSenior) ? DED.senior.each : 0;
    var l4 = l3a + l3b;
    var l5 = inp.otherAdj;
    var l14 = inp.itemizedExtra;
    var l15 = l2 + l4 + l5 + l14;
    var recommended = total + l5 + l14;

    var mismatchList = [];
    if (tips.allowed > 0 && !lessTipOt) mismatchList.push('tips');
    if (overtime.allowed > 0 && !lessTipOt) mismatchList.push('overtime');
    if (auto.allowed > 0 && !lessAuto) mismatchList.push('auto');
    if (senior.allowed > 0 && !lessSenior) mismatchList.push('senior');
    var mismatch = Math.abs(l15 - recommended) > 0.005;

    var warnings = [];
    if (mismatchList.length) warnings.push('phaseout_worksheet');
    if (status === 'MFJ' && (inp.tipsOk || inp.otOk || inp.seniorYou || inp.seniorSpouse)) warnings.push('mfj_joint_return');
    if (tips.overCap || overtime.overCap || auto.overCap) warnings.push('cap_applied');

    return {
      year: year, status: status, magi: inp.magi,
      std: std, baseStd: baseStd, agedAdd: agedAdd, agedCount: agedCount,
      deductions: { tips: tips, overtime: overtime, senior: senior, auto: auto },
      totalAllowed: total,
      tax: {
        taxableBefore: taxableBefore, taxableAfter: taxableAfter,
        taxBefore: taxBefore, taxAfter: taxAfter, savings: savings,
        marginalBefore: marginalRate(year, status, taxableBefore),
        marginalAfter: marginalRate(year, status, taxableAfter),
        effectiveRateOnDeduction: total > 0 ? savings / total : 0
      },
      payFreq: payFreq, perPaycheck: perPaycheck, perMonth: savings / 12,
      w4: {
        l1a: l1a, l1b: l1b, l1c: l1c, l2: l2, l3a: l3a, l3b: l3b, l4: l4, l5: l5, l14: l14,
        l15: l15, recommended: recommended, mismatch: mismatch, mismatchList: mismatchList
      },
      flags: { lessTipOt: lessTipOt, lessAuto: lessAuto, lessSenior: lessSenior },
      warnings: warnings
    };
  }

  return {
    CFG: CFG, DED: DED, SALT: SALT, FILING_LABEL: FILING_LABEL, PAY_LABEL: PAY_LABEL, PAY_FREQS: PAY_FREQS,
    defaults: defaults, finalize: finalize, analyze: analyze,
    bracketTax: bracketTax, marginalRate: marginalRate, stepReduce: stepReduce,
    saltAllowance: saltAllowance, overtimeVerifier: overtimeVerifier
  };
});
