/* Schedule 1-A Deduction Stack + W-4 Payroll Translator — UI layer */
(function () {
  'use strict';
  var E = window.Schedule1AEngine;
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  function fmt(n) { var v = Math.round(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US'); }
  function fmt2(n) { var v = Math.round(n * 100) / 100; return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pct(r) { return (Math.round(r * 1000) / 10) + '%'; }
  function esc(s) { return String(s).replace(/[&<>\"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(id) { var v = Number($(id).value); return isFinite(v) ? v : 0; }
  function chk(id) { return !!$(id).checked; }

  var PILL = { full: ['ok', 'FULL'], phaseout: ['warn', 'PHASE-OUT'], zero: ['bad', 'ZERO'], off: ['off', 'OFF'] };
  var GCLS = { full: 'ok', phaseout: 'warn', zero: 'bad', off: 'off' };
  var ITEM_NAME = { tips: 'Qualified tips', overtime: 'Qualified overtime', senior: 'Senior deduction', auto: 'Vehicle loan interest' };
  var PERIOD_WORD = { 52: 'week', 26: 'paycheck', 24: 'paycheck', 12: 'month' };

  function readInput() {
    return {
      year: num('year'), status: $('status').value, magi: num('magi'),
      tipsOk: chk('tipsOk'), tips: num('tips'),
      otOk: chk('otOk'), overtime: num('overtime'),
      seniorYou: chk('seniorYou'), seniorSpouse: chk('seniorSpouse'),
      autoOk: chk('autoOk'), autoInterest: num('autoInterest'),
      payFreq: num('payFreq'), otherAdj: num('otherAdj'), itemizedExtra: num('itemizedExtra')
    };
  }

  function applyInput(o) {
    o = o || E.defaults();
    $('year').value = String(o.year);
    $('status').value = o.status;
    $('magi').value = o.magi;
    $('tipsOk').checked = !!o.tipsOk;
    $('tips').value = o.tips;
    $('otOk').checked = !!o.otOk;
    $('overtime').value = o.overtime;
    $('seniorYou').checked = !!o.seniorYou;
    $('seniorSpouse').checked = !!o.seniorSpouse;
    $('autoOk').checked = !!o.autoOk;
    $('autoInterest').value = o.autoInterest;
    $('payFreq').value = String(o.payFreq);
    $('otherAdj').value = o.otherAdj;
    $('itemizedExtra').value = o.itemizedExtra;
  }

  function toQuery(o) {
    var p = new URLSearchParams();
    p.set('y', o.year); p.set('st', o.status); p.set('m', o.magi);
    p.set('tok', o.tipsOk ? '1' : '0'); p.set('t', o.tips);
    p.set('ook', o.otOk ? '1' : '0'); p.set('o', o.overtime);
    p.set('sy', o.seniorYou ? '1' : '0'); p.set('ss', o.seniorSpouse ? '1' : '0');
    p.set('aok', o.autoOk ? '1' : '0'); p.set('a', o.autoInterest);
    p.set('pf', o.payFreq); p.set('oa', o.otherAdj); p.set('ie', o.itemizedExtra);
    return p.toString();
  }

  function fromQuery() {
    var q = new URLSearchParams((location.hash || '').replace(/^#/, '') || location.search);
    var keys = 0; q.forEach(function () { keys++; });
    if (!keys) return null;
    var d = E.defaults();
    function n(k, fb) { return q.has(k) ? Number(q.get(k)) : fb; }
    function b(k, fb) { return q.has(k) ? q.get(k) === '1' : fb; }
    return {
      year: n('y', d.year), status: q.get('st') || d.status, magi: n('m', d.magi),
      tipsOk: b('tok', d.tipsOk), tips: n('t', d.tips),
      otOk: b('ook', d.otOk), overtime: n('o', d.overtime),
      seniorYou: b('sy', d.seniorYou), seniorSpouse: b('ss', d.seniorSpouse),
      autoOk: b('aok', d.autoOk), autoInterest: n('a', d.autoInterest),
      payFreq: n('pf', d.payFreq), otherAdj: n('oa', d.otherAdj), itemizedExtra: n('ie', d.ie)
    };
  }

  function syncUrl(o) {
    try { history.replaceState(null, '', location.pathname + '#' + toQuery(o)); } catch (e) { /* ignore */ }
  }

  /* ----------------------------------------------------------- render */
  function deductionCard(n, d, idx) {
    var p = PILL[d.status] || PILL.off;
    var big = d.status === 'off' ? 'Not claimed' : (d.allowed > 0 ? fmt(d.allowed) + ' allowed' : '$0 allowed');
    var lines = [];
    if (d.key === 'senior') {
      if (d.count > 0) {
        lines.push(d.count + ' × ($6,000 − 6% of MAGI over ' + fmt(d.threshold) + ')');
        if (d.reduction > 0) lines.push('Phase-out reduction −' + fmt(d.reduction) + (d.count === 2 ? ' ($' + Math.round(d.perPerson) + ' each)' : ''));
        else lines.push('No phase-out at this MAGI');
      } else {
        lines.push('No one age 65+ checked');
      }
    } else {
      if (d.entered > 0) {
        lines.push('Entered ' + fmt(d.entered) + ' · cap ' + fmt(d.cap) + (d.overCap ? ' (capped)' : ''));
        if (d.reduction > 0) lines.push('Phase-out reduction −' + fmt(d.reduction) + ' (' + fmt(Math.max(0, d.threshold)) + ' threshold, MAGI ' + fmt(d.excess) + ' over)');
        else lines.push('Phase-out starts at MAGI ' + fmt(d.threshold) + ' — none at this MAGI');
      } else {
        lines.push(d.eligible ? 'Nothing entered' : 'Eligibility checkbox is off — $0 counted');
      }
    }
    var ratio = d.cap > 0 ? Math.max(0, Math.min(100, (d.allowed / d.cap) * 100)) : 0;
    return '<div class="gate ' + GCLS[d.status] + '">' +
      '<div class="gate-top"><span class="gate-n">' + (idx + 1) + '</span><span class="gate-t">' + esc(d.label) + '</span><span class="pill ' + p[0] + '">' + p[1] + '</span></div>' +
      '<div class="gate-big">' + esc(big) + '</div>' +
      '<div class="gate-d">' + lines.map(esc).join('<br>') + '</div>' +
      '<div class="bar"><i style="width:' + ratio.toFixed(1) + '%"></i></div>' +
      '<div class="gate-ref">' + esc(d.authority) + ' · 2026 Schedule 1-A</div>' +
      '</div>';
  }

  function w4Row(line, text, amount, cls) {
    return '<tr class="' + (cls || '') + '"><td>' + line + '</td><td>' + text + '</td><td>' + fmt(amount) + '</td></tr>';
  }

  function render(r, inp) {
    var verdict = $('verdict');
    verdict.className = 'verdict' + (r.totalAllowed > 0 ? (r.w4.mismatch ? ' warn' : '') : ' bad');
    if (r.totalAllowed > 0) {
      $('verdictBig').textContent = 'Stack ' + fmt(r.totalAllowed) + ' of Schedule 1-A deductions → enter ' + fmt(r.w4.recommended) + ' on W-4 Step 4(b)';
      $('verdictSub').textContent = 'Lowers your federal income tax by ' + fmt(r.tax.savings) + ' a year — about +' + fmt2(r.perPaycheck) + ' more take-home per ' + (inp.payFreq === 52 ? 'week' : 'paycheck') + ' (' + inp.payFreq + ' paychecks a year).';
    } else {
      $('verdictBig').textContent = 'No Schedule 1-A deduction with these numbers';
      $('verdictSub').textContent = 'Enter qualified tips, qualified overtime premium, age 65+ or qualified vehicle loan interest — or lower your MAGI to fall under a phase-out threshold.';
    }

    /* 모바일 sticky bar — 스크롤 없이도 핵심 결론(스택·W-4·절세액)이 보이도록 미러링 */
    var sbar = $('sbar');
    if (sbar) {
      var ok = r.totalAllowed > 0;
      sbar.classList.toggle('bad', !ok);
      $('sbarV').textContent = ok ? fmt(r.totalAllowed) + ' → ' + fmt(r.w4.recommended) : 'No deduction';
      $('sbarT').textContent = ok
        ? '−' + fmt(r.tax.savings) + '/yr tax · +' + fmt2(r.perPaycheck) + '/' + (inp.payFreq === 52 ? 'wk' : 'check')
        : 'Tips · overtime · 65+ · car loan';
    }

    var payWord = inp.payFreq === 52 ? 'weekly' : (inp.payFreq === 26 ? 'biweekly' : (inp.payFreq === 24 ? 'semi-monthly' : 'monthly'));
    $('statGrid').innerHTML =
      '<div class="stat acc"><div class="k">Total Schedule 1-A deduction</div><div class="v">' + fmt(r.totalAllowed) + '</div><div class="s">Form 1040 line 13a (' + r.year + ') · stacked with the standard deduction</div></div>' +
      '<div class="stat acc"><div class="k">W-4 Step 4(b) amount</div><div class="v">' + fmt(r.w4.recommended) + '</div><div class="s">Form W-4 Deductions Worksheet line 15' + (r.w4.mismatch ? ' · phase-out adjusted (literal worksheet ' + fmt(r.w4.l15) + ')' : '') + '</div></div>' +
      '<div class="stat pos"><div class="k">Annual federal tax saved</div><div class="v">' + fmt(r.tax.savings) + '</div><div class="s">Taxable income ' + fmt(r.tax.taxableBefore) + ' → ' + fmt(r.tax.taxableAfter) + ' · marginal ' + pct(r.tax.marginalAfter) + '</div></div>' +
      '<div class="stat pos"><div class="k">Per-paycheck increase</div><div class="v">+' + fmt2(r.perPaycheck) + '</div><div class="s">' + esc(E.PAY_LABEL[inp.payFreq]) + ' · ' + fmt2(r.perMonth) + '/month</div></div>';

    $('stackGrid').innerHTML = deductionCard(0, r.deductions.tips, 0) + deductionCard(1, r.deductions.overtime, 1) +
      deductionCard(2, r.deductions.senior, 2) + deductionCard(3, r.deductions.auto, 3);

    // W-4 worksheet
    var w = r.w4;
    var rows = '';
    rows += w4Row('1a', 'Qualified tips — enter your estimate if total income is under ' + fmt(r.flags.lessTipOt ? 150000 : 150000) + ' ($300,000 MFJ)', w.l1a, '');
    rows += w4Row('1b', 'Qualified overtime compensation — the “and-a-half” premium (under $150,000 / $300,000 MFJ)', w.l1b, '');
    rows += w4Row('1c', 'Qualified passenger vehicle loan interest (under $100,000 / $200,000 MFJ)', w.l1c, '');
    rows += w4Row('2', 'Add lines 1a, 1b, and 1c', w.l2, 'grp hl');
    rows += w4Row('3a', 'You are age 65 or older before the end of the year (under $75,000 / $150,000 MFJ)', w.l3a, '');
    rows += w4Row('3b', 'Your spouse is age 65 or older and has a valid SSN (under $75,000 / $150,000 MFJ)', w.l3b, '');
    rows += w4Row('4', 'Add lines 3a and 3b', w.l4, 'grp hl');
    rows += w4Row('5', 'Other adjustments from Schedule 1, Part II — student loan interest, IRA, educator expenses…', w.l5, '');
    rows += w4Row('14', 'Itemized-deduction excess from your own W-4 Deductions Worksheet (lines 6–13)', w.l14, '');
    rows += w4Row('15', '<strong>Total — enter this yearly amount on Form W-4, Step 4(b)</strong>', w.l15, 'win hl');
    $('w4Body').innerHTML = rows;

    var warn = $('w4Warn');
    if (w.mismatch) {
      var names = w.mismatchList.map(function (k) { return ITEM_NAME[k] || k; }).join(', ');
      warn.innerHTML = '<strong>Phase-out band — read this before copying a number.</strong> Your MAGI (' + fmt(r.magi) + ') is above the W-4 worksheet’s start line for: ' + esc(names) +
        '. The printed 2026 worksheet only asks for the full estimate below those start lines, so used literally it gives <strong>' + fmt(w.l15) + '</strong> on line 15. Your phase-out-adjusted Schedule 1-A allowance is <strong>' + fmt(r.w4.recommended) +
        '</strong> — that is the figure this tool shows for Step 4(b), because it matches what you would deduct on Schedule 1-A (Form 1040 line 13a). The IRS reconciles withholding with the return at filing; confirm with a tax professional if you are unsure which figure to give payroll.';
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
      warn.textContent = '';
    }

    // Detail / paycheck math
    var rowsD = [];
    rowsD.push(['Modified AGI (MAGI)', fmt(r.magi)]);
    rowsD.push(['Standard deduction' + (r.agedAdd > 0 ? ' (basic ' + fmt(r.baseStd) + ' + age-65 addition ' + fmt(r.agedAdd) + ')' : ''), fmt(r.std)]);
    rowsD.push(['Schedule 1-A deductions → Form 1040 line 13a', fmt(r.totalAllowed)]);
    rowsD.push(['Taxable income before Schedule 1-A', fmt(r.tax.taxableBefore)]);
    rowsD.push(['Federal income tax before Schedule 1-A', fmt(r.tax.taxBefore)]);
    rowsD.push(['Taxable income after Schedule 1-A', fmt(r.tax.taxableAfter)]);
    rowsD.push(['Federal income tax after Schedule 1-A', fmt(r.tax.taxAfter)]);
    rowsD.push(['Annual federal tax saved', fmt(r.tax.savings)]);
    rowsD.push(['Marginal rate', pct(r.tax.marginalBefore) + ' → ' + pct(r.tax.marginalAfter) + ' · ' + pct(r.tax.effectiveRateOnDeduction) + ' of the deduction']);
    rowsD.push(['Pay frequency', inp.payFreq + ' paychecks a year (' + payWord + ')']);
    rowsD.push(['Take-home increase per paycheck', '+' + fmt2(r.perPaycheck)]);
    rowsD.push(['Take-home increase per month', '+' + fmt2(r.perMonth)]);
    $('detailBody').innerHTML = rowsD.map(function (row, i) {
      var hl = (i === 2 || i === 7 || i === 10) ? ' class="hl"' : '';
      return '<tr' + hl + '><td>' + esc(row[0]) + '</td><td>' + esc(row[1]) + '</td></tr>';
    }).join('');

    // Why cards
    var items = [r.deductions.tips, r.deductions.overtime, r.deductions.senior, r.deductions.auto];
    var active = items.filter(function (d) { return d.allowed > 0; }).sort(function (a, b) { return b.allowed - a.allowed; });
    var phase = items.filter(function (d) { return d.reduction > 0; });
    var capped = items.filter(function (d) { return d.overCap; });
    var why = '';
    why += '<div class="whycard"><div class="t">Largest piece</div><div class="d">' +
      (active.length ? esc(active[0].label) + ' adds ' + fmt(active[0].allowed) + ' of the ' + fmt(r.totalAllowed) + ' total (' + pct(active[0].allowed / r.totalAllowed) + '). ' +
        'The stack leaves ' + fmt(r.tax.savings) + ' of federal income tax uncollected across the year.' : 'No active deduction yet — flip on a checkbox or raise the amount you enter.') + '</div></div>';
    why += '<div class="whycard"><div class="t">Phase-out check</div><div class="d">' +
      (phase.length ? phase.map(function (d) { return esc(d.label) + ' loses ' + fmt(d.reduction) + ' (MAGI ' + fmt(d.excess) + ' over the ' + fmt(d.threshold) + ' threshold)'; }).join('<br>')
        : 'Your MAGI (' + fmt(r.magi) + ') is below every phase-out start line that applies to the deductions you entered.') + '</div></div>';
    why += '<div class="whycard"><div class="t">Cap check</div><div class="d">' +
      (capped.length ? capped.map(function (d) { return esc(d.label) + ': ' + fmt(d.entered) + ' entered, ' + fmt(d.cap) + ' cap — anything above the cap is ignored'; }).join('<br>')
        : 'No statutory cap is limiting your deductions right now (tips $25,000 · overtime $12,500/$25,000 · senior $6,000 each · auto loan interest $10,000).') + '</div></div>';
    why += '<div class="whycard"><div class="t">W-4 mechanics</div><div class="d">Step 4(b) takes a <strong>yearly</strong> number. At ' + inp.payFreq + ' paychecks a year, payroll withholds about ' + fmt2(r.perPaycheck) + ' less each pay period — roughly ' + fmt(r.tax.savings) + ' over the year. Hand a new W-4 to your employer; withholding changes from the next payroll. Recheck after a raise, job change or marriage.</div></div>';
    $('why').innerHTML = why;

    $('callout').innerHTML = '<strong>Federal only — and it isn’t a payroll-tax cut.</strong> Schedule 1-A is a federal income tax deduction. Many states do not follow OBBBA: California’s Franchise Tax Board, for example, says it generally does not conform and does not allow the tips, overtime, senior or vehicle loan interest deductions on the California return, so a state add-back may be needed. Social Security and Medicare (FICA) taxes are unchanged. ' +
      (r.warnings.indexOf('mfj_joint_return') >= 0 ? 'Married filing jointly: the tips, overtime and senior deductions require a joint return.' : '');

    $('stdHint').textContent = r.year === 2027 ? '2027 $33,200 MFJ / $16,600 single' : '2026 $32,200 MFJ / $16,100 single';
  }

  function summaryText(r, inp) {
    var L = [];
    L.push('Schedule 1-A Deduction Stack + W-4 Payroll Translator (' + r.year + ')');
    L.push('Filing: ' + E.FILING_LABEL[inp.status] + ' · MAGI ' + fmt(r.magi) + ' · ' + inp.payFreq + ' paychecks/yr');
    var d = r.deductions;
    L.push('Schedule 1-A stack: ' + fmt(r.totalAllowed) + ' (tips ' + fmt(d.tips.allowed) + ' · overtime ' + fmt(d.overtime.allowed) + ' · senior ' + fmt(d.senior.allowed) + ' · auto loan interest ' + fmt(d.auto.allowed) + ')');
    L.push('Form 1040 line 13a: ' + fmt(r.totalAllowed) + ' · Form W-4 Step 4(b) (Deductions Worksheet line 15): ' + fmt(r.w4.recommended));
    L.push('Federal tax saved: ' + fmt(r.tax.savings) + '/yr · taxable income ' + fmt(r.tax.taxableBefore) + ' → ' + fmt(r.tax.taxableAfter) + ' · marginal ' + pct(r.tax.marginalAfter));
    L.push('Take-home: about +' + fmt2(r.perPaycheck) + ' per paycheck (' + inp.payFreq + ' paychecks/yr)');
    if (r.w4.mismatch) L.push('Note: MAGI is in a W-4 worksheet phase-out band — literal worksheet line 15 is ' + fmt(r.w4.l15) + '; phase-out-adjusted allowance ' + fmt(r.w4.recommended) + '.');
    L.push('Estimate only, not tax advice · ' + location.origin + '/schedule-1a-w4/');
    return L.join('\n');
  }

  function copyText(text, msgEl, label) {
    function done() { if (msgEl) { msgEl.textContent = label || 'Copied!'; setTimeout(function () { msgEl.textContent = ''; }, 2200); } }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
    else fallback();
  }

  /* ----------------------------------------------------------- canvas card */
  function fitText(ctx, text, maxWidth, size, weight) {
    var s = size;
    ctx.font = (weight || 700) + ' ' + s + 'px Arial, sans-serif';
    while (s > 12 && ctx.measureText(text).width > maxWidth) { s -= 1; ctx.font = (weight || 700) + ' ' + s + 'px Arial, sans-serif'; }
    return s;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y + r, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrapLines(ctx, text, x, y, maxW, lh) {
    var words = text.split(' '), line = '', yy = y;
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = words[i]; yy += lh; }
      else line = t;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  function drawCard(r, inp) {
    var cv = document.createElement('canvas'); cv.width = 1200; cv.height = 675;
    var ctx = cv.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 1200, 675); g.addColorStop(0, '#071322'); g.addColorStop(1, '#0c2233');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1200, 675);
    ctx.fillStyle = '#4fd1c5'; ctx.font = '700 21px Arial, sans-serif';
    ctx.fillText('SCHEDULE 1-A DEDUCTION STACK + W-4 TRANSLATOR · ' + r.year, 56, 60);
    ctx.fillStyle = '#e7eef8';
    var title = r.totalAllowed > 0
      ? 'Stack ' + fmt(r.totalAllowed) + ' → W-4 Step 4(b): ' + fmt(r.w4.recommended)
      : 'No Schedule 1-A deduction with these numbers';
    fitText(ctx, title, 1088, 40, 800); ctx.fillText(title, 56, 116);

    function panel(x, k, v, sub, accent) {
      roundRect(ctx, x, 160, 256, 236, 20); ctx.fillStyle = '#0f1c2f'; ctx.fill();
      ctx.strokeStyle = '#22344f'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = accent; ctx.font = '700 15px Arial, sans-serif'; ctx.fillText(k, x + 22, 198);
      ctx.fillStyle = '#e7eef8'; fitText(ctx, v, 212, 38, 800); ctx.fillText(v, x + 22, 262);
      ctx.fillStyle = '#93a4bd'; ctx.font = '400 14px Arial, sans-serif';
      ctx.fillText(sub[0] || '', x + 22, 300);
      ctx.fillText(sub[1] || '', x + 22, 322);
      ctx.fillText(sub[2] || '', x + 22, 344);
    }
    panel(56, 'TOTAL SCHEDULE 1-A', fmt(r.totalAllowed), ['Form 1040 line 13a', 'stacked below the line', 'with the standard deduction'], '#4fd1c5');
    panel(330, 'W-4 STEP 4(b)', fmt(r.w4.recommended), ['Deductions Worksheet', 'line 15 · yearly amount', r.w4.mismatch ? 'phase-out adjusted' : 'literal worksheet matches'], '#60a5fa');
    panel(604, 'TAX SAVED / YEAR', fmt(r.tax.savings), ['marginal ' + pct(r.tax.marginalAfter), fmt(r.tax.taxableBefore) + ' → ' + fmt(r.tax.taxableAfter), 'federal income tax'], '#34d399');
    panel(878, 'PER PAYCHECK', '+' + fmt2(r.perPaycheck), [E.PAY_LABEL[inp.payFreq].replace(' paychecks', ''), inp.payFreq + ' paychecks/yr', fmt2(r.perMonth) + ' per month'], '#fbbf24');

    var d = r.deductions;
    ctx.fillStyle = '#e7eef8'; ctx.font = '700 19px Arial, sans-serif';
    var line1 = 'Stack: Tips ' + fmt(d.tips.allowed) + ' · Overtime ' + fmt(d.overtime.allowed) + ' · Senior ' + fmt(d.senior.allowed) + ' · Auto loan interest ' + fmt(d.auto.allowed);
    fitText(ctx, line1, 1088, 19, 700); ctx.fillText(line1, 56, 444);
    ctx.fillStyle = '#93a4bd'; ctx.font = '400 16px Arial, sans-serif';
    wrapLines(ctx, 'Phase-outs: tips & overtime −$100 per $1,000 over $150,000 / $300,000 MFJ (fraction dropped) · senior −6% over $75,000 / $150,000 MFJ per person · auto loan interest −$200 per $1,000 or portion over $100,000 / $200,000 MFJ.', 56, 478, 1088, 24);
    ctx.fillStyle = '#93a4bd'; ctx.font = '400 16px Arial, sans-serif';
    ctx.fillText(E.FILING_LABEL[inp.status] + ' · MAGI ' + fmt(r.magi) + ' · standard deduction ' + fmt(r.std) + ' · pay frequency ' + inp.payFreq + '/yr', 56, 556);
    ctx.fillText('Federal income tax estimate only — not tax advice. State tax, FICA and credits not modeled; states may not conform (e.g., California).', 56, 588);
    ctx.fillStyle = '#4fd1c5'; ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText('loodatools.com/schedule-1a-w4/', 56, 640);
    return cv;
  }

  function downloadUrl(url, revoke) {
    var a = document.createElement('a'); a.href = url; a.download = 'schedule-1a-w4-result.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    if (window.gtag) { try { window.gtag('event', 'card_download', { source: 'schedule_1a_w4' }); } catch (e) { /* ignore */ } }
  }

  /* ------------------------------------------------- W-2 box 14 verifier */
  function readVerify() {
    return {
      year: num('year'), status: $('status').value, magi: num('magi'),
      regularRate: num('regularRate'), otHours: num('otHours'), multiplier: num('multiplier'),
      box14: num('box14'), autoGratuity: num('autoGratuity'), tips: num('tips'), saltPaid: num('saltPaid')
    };
  }

  function renderVerify() {
    if (!$('verifyBody')) return;
    var v = readVerify();
    var ot = E.overtimeVerifier(v);
    var salt = E.saltAllowance(v);
    lastOt = ot;

    var rows = [
      ['Overtime pay at ' + ot.multiplier + '× (' + ot.hours.toLocaleString('en-US') + ' hrs × ' + fmt2(ot.rate) + ')', fmt(ot.otPay)],
      ['<strong>Qualified premium — the only part IRC §225 allows</strong>', '<strong>' + fmt(ot.premium) + '</strong>'],
      ['The “÷ 3” shortcut on that overtime pay', fmt(ot.thirdShortcut) + (ot.shortcutValid ? ' — exact' : ' — overstates by ' + fmt(ot.shortcutOverstatement))],
      ['Box 14 code TT reported' + (ot.box14 > 0 ? '' : ' <span class="dim">(none yet — assuming the premium)</span>'), fmt(ot.reported)],
      ['Reported over the qualified premium — not deductible', ot.excess > 0.5 ? fmt(ot.excess) : '—'],
      ['Tips after taking the auto-gratuity out', fmt(ot.tipsQualified) + (ot.autoGratuity > 0 ? ' <span class="dim">(−' + fmt(ot.autoGratuity) + ')</span>' : '')],
      ['SALT allowed this year' + (salt.phasedDown ? ' <span class="dim">(30% phase-down)</span>' : ''), fmt(salt.allowed)],
      ['SALT you paid over that limit — not deductible', salt.disallowed > 0.5 ? fmt(salt.disallowed) : '—']
    ];
    $('verifyBody').innerHTML = rows.map(function (r) {
      return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>';
    }).join('');

    var out = [];
    if (!ot.shortcutValid) {
      out.push('<strong>Double time:</strong> only 0.5 × the regular rate counts. On ' + fmt2(ot.rate) + '/hour that is ' +
        fmt2(ot.hourlyPremium) + ' per overtime hour regardless of the multiplier, so the ÷ 3 shortcut overstates the deduction by ' +
        fmt(ot.shortcutOverstatement) + ' (' + pct(ot.shortcutOverPct) + ').');
    } else {
      out.push('<strong>Time and a half:</strong> ÷ 3 is exact here — the overtime pay is 1.5 × the regular rate, so a third of it is the 0.5 premium. Change the multiplier to 2× and the same shortcut breaks.');
    }
    if (ot.excess > 0.5) {
      out.push('<strong>Box 14 check:</strong> payroll reported ' + fmt(ot.reported) + ' but only ' + fmt(ot.premium) +
        ' qualifies, so ' + fmt(ot.excess) + ' of that will not survive a matching W-2 box 12 code TT. Ask payroll which hours and which multiplier the figure came from.');
    }
    if (ot.autoGratuity > 0) {
      out.push('<strong>Auto-gratuity:</strong> ' + fmt(ot.autoGratuity) + ' of mandatory service charge is wages, not a tip, so the qualified tips figure is ' + fmt(ot.tipsQualified) + '.');
    }
    if (salt.phasedDown) {
      out.push('<strong>SALT:</strong> at MAGI ' + fmt(salt.magi) + ' the ' + fmt(salt.cap) + ' cap drops to ' + fmt(salt.allowed) +
        '; the rest of what you paid is not deductible, and the Schedule 1-A deductions do not bring it back.');
    }
    $('verifyCallout').innerHTML = out.join('<br><br>');
  }

  var lastOt = null;

  /* ----------------------------------------------------------- main */
  var current = null;

  function recalc(sync) {
    var raw = readInput();
    var inp = E.finalize(raw);
    var r = E.analyze(inp);
    current = { r: r, inp: inp, raw: raw };
    render(r, inp);
    renderVerify();
    if (sync !== false) syncUrl(raw);
  }

  function init() {
    applyInput(fromQuery() || E.defaults());
    recalc(false);
    initSticky();
    $$('#calculator input, #calculator select').forEach(function (el) {
      el.addEventListener('input', function () { recalc(); });
      el.addEventListener('change', function () { recalc(); });
    });
    $('resetBtn').addEventListener('click', function () { applyInput(E.defaults()); recalc(); });
    $('copyBtn').addEventListener('click', function () {
      if (current) copyText(summaryText(current.r, current.inp), $('copyMsg'), 'Summary copied!');
    });
    $('linkBtn').addEventListener('click', function () {
      var url = location.origin + location.pathname + '?' + toQuery(current.raw);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { $('copyMsg').textContent = 'Link copied!'; setTimeout(function () { $('copyMsg').textContent = ''; }, 2200); })
          .catch(function () { prompt('Copy this link', url); });
      } else prompt('Copy this link', url);
    });
    $('pngBtn').addEventListener('click', function () {
      if (!current) return;
      var cv = drawCard(current.r, current.inp);
      if (cv.toBlob) cv.toBlob(function (blob) { if (blob) downloadUrl(URL.createObjectURL(blob), true); else downloadUrl(cv.toDataURL('image/png'), false); }, 'image/png');
      else downloadUrl(cv.toDataURL('image/png'), false);
    });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $$('#verify input, #verify select').forEach(function (el) {
      el.addEventListener('input', renderVerify);
      el.addEventListener('change', renderVerify);
    });
    $('applyOtBtn').addEventListener('click', function () {
      if (!lastOt) return;
      $('overtime').value = Math.round(lastOt.premium);
      $('otOk').checked = true;
      recalc();
      $('applyMsg').textContent = fmt(Math.round(lastOt.premium)) + ' applied as qualified overtime';
      setTimeout(function () { $('applyMsg').textContent = ''; }, 2600);
    });
  }

  function initSticky() {
    var bar = $('sbar'), verdict = $('verdict');
    if (!bar || !verdict) return;
    function show(on) {
      bar.classList.toggle('on', on);
      document.body.classList.toggle('sbar-open', on);
    }
    bar.addEventListener('click', function () {
      var top = verdict.getBoundingClientRect().top + window.pageYOffset - 60;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
    if (!('IntersectionObserver' in window)) { show(true); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { show(!e.isIntersecting); });
    }, { rootMargin: '-56px 0px 0px 0px', threshold: 0 }).observe(verdict);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
