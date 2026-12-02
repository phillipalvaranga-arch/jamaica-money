/* Master Plan — screens. Shared by the Master Plan app and the Jamaica Money Market app. */
(function (root) {
  'use strict';
  var D = root.MPData;
  var UI_VERSION = 2;
  var LINKS = { jamaica: 'https://phillipalvaranga-arch.github.io/jamaica-money/', plan: 'https://phillipalvaranga-arch.github.io/master-plan/', jmmb: 'https://www.jmmb.com/', nht: 'https://www.nht.gov.jm/' };
  var VIEWS = [['jmmb', 'JMMB $50 a week'], ['house', 'Jamaica house'], ['debts', 'Pay off debts'], ['sync', 'Sync & backup']];
  var st, el, host = 'plan', view = 'jmmb', editDebt = '', showAllDeposits = false, syncMsg = null, syncing = false, pushTimer = null, onView = null, token = '';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (s, r) { return (r || el).querySelector(s); };

  function cur() { return D.settingsOf(st).cur; }
  function fmt(n) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function m(n) { return (n < 0 ? '-' : '') + cur() + fmt(Math.abs(n)); }
  function m0(n) { return cur() + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
  function niceDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function ago(iso) { if (!iso) return 'never'; var d = new Date(iso); return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function yrs(weeks) { if (weeks == null) return ''; if (weeks === 0) return 'already there'; var y = weeks / 52; return y < 1 ? Math.ceil(weeks / 4.345) + ' months' : (Math.round(y * 10) / 10) + ' years'; }

  function persist(push) {
    D.save(st);
    if (push !== false && D.getToken()) { clearTimeout(pushTimer); pushTimer = setTimeout(function () { doSync(true); }, 2500); }
  }
  function doSync(quiet) {
    if (syncing || !D.getToken()) return Promise.resolve();
    syncing = true; if (!quiet) { syncMsg = { t: 'Syncing\u2026' }; render(); }
    return D.syncNow(st).then(function (r) {
      st = r.state; D.save(st); syncMsg = { ok: true, t: r.created ? 'Connected. A private Gist was created and your plan was uploaded.' : (r.pushed ? 'Synced. Your latest changes were saved to your Gist.' : 'Synced. You already have the latest.') };
    }).catch(function (e) { syncMsg = { bad: true, t: (e && e.message) || 'Sync failed.' }; })
      .then(function () { syncing = false; render(); });
  }

  /* ---------- pieces ---------- */
  function strip() {
    var w = D.weeklyStatus(st), tot = D.jmmbTotal(st), dt = D.debtTotals(st), np = D.nhtProgress(st);
    var debtV = !dt.count ? '<div class="mp-v mp-mute">Add your debts</div><div class="mp-d">Nothing entered yet</div>'
      : dt.debtFree ? '<div class="mp-v mp-pos">' + m(0) + ' \u2014 Debt Free!</div><div class="mp-d">All ' + dt.count + ' debts paid</div>'
      : '<div class="mp-v mp-neg">' + m(dt.remaining) + '</div><div class="mp-d">' + dt.active + ' debt' + (dt.active === 1 ? '' : 's') + ' left \u00B7 ' + Math.round(dt.pct) + '% paid</div>';
    return '<div class="mp-strip" role="group" aria-label="Master Plan at a glance">' +
      '<div class="mp-card"><div class="mp-k">JMMB house fund saved</div><div class="mp-v ' + (tot > 0 ? 'mp-pos' : '') + '">' + m(tot) + '</div><div class="mp-d">' + (D.settingsOf(st).houseGoal > 0 ? Math.min(100, Math.round(tot / D.settingsOf(st).houseGoal * 100)) + '% of ' + m0(D.settingsOf(st).houseGoal) + ' goal' : 'Set your goal below') + '</div></div>' +
      '<div class="mp-card"><div class="mp-k">Weekly ' + m0(w.goal) + ' deposit</div><div class="mp-v ' + (w.met ? 'mp-pos' : 'mp-warn') + '">' + (w.met ? '\u2714 Logged' : m(w.due) + ' due') + '</div><div class="mp-d">This week \u00B7 ' + (w.streak ? '\uD83D\uDD25 ' + w.streak + '-week streak' : 'No streak yet') + '</div></div>' +
      '<div class="mp-card"><div class="mp-k">Total remaining debt</div>' + debtV + '</div>' +
      '<div class="mp-card"><div class="mp-k">NHT readiness</div><div class="mp-v ' + (np.done ? 'mp-pos' : '') + '">' + np.done + ' of ' + np.total + '</div><div class="mp-d">steps done</div><div class="mp-bar"><i style="width:' + Math.round(np.done / np.total * 100) + '%"></i></div></div>' +
      '</div>';
  }
  function connectedBar() {
    var linked = !!D.getToken();
    var status = linked ? 'Sync on \u00B7 last ' + esc(ago(D.getLastSync())) : 'Sync off (this device only)';
    var l1 = host === 'plan' ? '<a class="mp-lk" href="' + LINKS.jamaica + '" target="_blank" rel="noopener">Jamaica Money Market</a>'
      : host === 'jm' ? '<a class="mp-lk" href="' + LINKS.plan + '" target="_blank" rel="noopener">Master Plan app</a>'
      : '<a class="mp-lk" href="' + LINKS.plan + '" target="_blank" rel="noopener">Master Plan app \u2197</a><a class="mp-lk" href="' + LINKS.jamaica + '" target="_blank" rel="noopener">Jamaica Money Market \u2197</a>';
    var ledger = host === 'ledger' ? '<span class="mp-lk mp-soft">\u2714 You are in Personal Ledger (PC)</span>'
      : '<span class="mp-lk mp-soft" title="Personal Ledger on the PC uses the same master-plan.json">\u2714 Personal Ledger (PC) \u2014 connected via Sync &amp; backup</span>';
    var note = host === 'ledger' ? '<div class="mp-conn-note">Personal Ledger is a file on this PC, so it saves its data separately from the websites. <b>Sync &amp; backup</b> (your own GitHub token and the shared <b>master-plan.json</b> Gist) or <b>Export / Import master-plan.json</b> keeps it matching Master Plan and Jamaica Money Market.</div>' : '';
    return '<div class="mp-conn"><b>Connected apps</b> ' + l1 +
      '<a class="mp-lk" href="' + LINKS.jmmb + '" target="_blank" rel="noopener">JMMB \u2197</a>' +
      '<a class="mp-lk" href="' + LINKS.nht + '" target="_blank" rel="noopener">NHT \u2197</a>' + ledger +
      '<a class="mp-sync-s ' + (linked ? 'on' : '') + '" href="#/sync" data-act="gosync">' + status + '</a>' + note + '</div>';
  }
  function nav() {
    return '<div class="mp-chips" role="tablist">' + VIEWS.map(function (v) { return '<button type="button" role="tab" class="mp-chip' + (v[0] === view ? ' on' : '') + '" data-act="view" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>';
  }
  function field(label, key, type, extra) {
    var s = D.settingsOf(st); var v = s[key];
    return '<label>' + label + '<input type="' + (type || 'number') + '" ' + (type === 'text' ? 'maxlength="80"' : 'inputmode="decimal" min="0" step="any"') + ' data-set="' + key + '" value="' + esc(v === 0 && key !== 'weeklyGoal' && key !== 'returnPct' ? '0' : v) + '"' + (extra || '') + '></label>';
  }

  function jmmbView() {
    var s = D.settingsOf(st), w = D.weeklyStatus(st), tot = D.jmmbTotal(st);
    var deps = st.deposits.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.createdAt < b.createdAt ? 1 : -1); });
    var shown = showAllDeposits ? deps : deps.slice(0, 8);
    var proj = [1, 2, 3, 5].map(function (y) { var b = D.project(st, y); return '<tr><td>' + y + (y === 1 ? ' year' : ' years') + '</td><td class="r mp-pos">' + m(b) + '</td></tr>'; }).join('');
    var wk = D.weeksToGoal(st, s.houseGoal);
    var dt = D.debtTotals(st);
    var freedWeek = dt.monthly * 12 / 52;
    var h = '<div class="mp-sec"><h2>JMMB weekly savings</h2>' +
      '<p class="mp-lead">Put <b>' + m0(s.weeklyGoal) + '</b> into your JMMB account every week (' + m0(s.weeklyGoal * 52) + ' a year). When you do, tap the button here to keep count.</p>' +
      '<div class="mp-actions"><button type="button" class="mp-btn big" data-act="log50">+ Log ' + m(s.weeklyGoal) + ' Deposit</button>' +
      (st.deposits.length ? '<button type="button" class="mp-btn ghost" data-act="undo">\u21B6 Undo last</button>' : '') +
      '<a class="mp-btn ghost" href="' + LINKS.jmmb + '" target="_blank" rel="noopener">Open JMMB website \u2197</a></div>' +
      '<p class="mp-fine">This week (' + niceDate(w.weekStart) + ' \u2013 ' + niceDate(w.weekEnd) + '): <b class="' + (w.met ? 'mp-pos' : 'mp-warn') + '">' + m(w.have) + ' of ' + m(w.goal) + '</b>' + (w.streak ? ' \u00B7 ' + w.streak + ' week' + (w.streak === 1 ? '' : 's') + ' in a row' : '') + '. The JMMB link only opens their website. Never type your JMMB login or account number in this app.</p>' +
      '<form class="mp-form" data-form="deposit"><div class="mp-row"><label>Other amount<input name="amount" type="number" inputmode="decimal" min="0.01" step="any" required placeholder="0.00"></label>' +
      '<label>Date<input name="date" type="date" value="' + D.todayStr() + '" required></label></div>' +
      '<label>Note (optional)<input name="note" maxlength="80" placeholder="e.g. extra from this week\u2019s tips"></label>' +
      '<button class="mp-btn" type="submit">Add this deposit</button></form></div>';
    h += '<div class="mp-sec"><h2>Your numbers</h2><div class="mp-row">' +
      field('JMMB balance when you started tracking (' + esc(cur()) + ')', 'jmmbStart') + field('Weekly deposit goal (' + esc(cur()) + ')', 'weeklyGoal') + '</div>' +
      '<div class="mp-row">' + field('House fund goal (' + esc(cur()) + ')', 'houseGoal') + '<label>Money shown as<select data-set="cur"><option value="$"' + (s.cur === '$' ? ' selected' : '') + '>$ (dollars)</option><option value="US$"' + (s.cur === 'US$' ? ' selected' : '') + '>US$</option><option value="J$"' + (s.cur === 'J$' ? ' selected' : '') + '>J$</option></select></label></div>' +
      '<p class="mp-fine">Starts at 0. Type your real balance yourself. Current JMMB house fund: <b class="' + (tot > 0 ? 'mp-pos' : '') + '">' + m(tot) + '</b> (starting balance + ' + st.deposits.length + ' logged deposit' + (st.deposits.length === 1 ? '' : 's') + ').</p></div>';
    h += '<div class="mp-sec"><h2>Savings projection</h2>' +
      '<table class="mp-tbl"><tr><th>In</th><th class="r">You would have</th></tr>' + proj + '</table>' +
      '<p class="mp-fine">' + (s.returnPct > 0 ? 'Using the yearly return you typed (' + s.returnPct + '%). That is your own estimate, not a promise.' : 'Plain savings with no interest: your balance plus ' + m0(s.weeklyGoal) + ' every week.') + '</p>' +
      '<label class="mp-narrow">Optional estimate you enter: yearly return (%)<input type="number" inputmode="decimal" min="0" max="100" step="any" data-set="returnPct" value="' + esc(s.returnPct) + '"></label>' +
      (s.houseGoal > 0 ? '<p>' + (wk === null ? 'Raise the weekly deposit to see when you would reach your goal.' : wk === 0 ? '\uD83C\uDF89 You have reached your house fund goal.' : 'At ' + m0(s.weeklyGoal) + ' a week you would reach your ' + m0(s.houseGoal) + ' goal in about <b>' + yrs(wk) + '</b>.') + '</p>' : '') +
      (dt.monthly > 0 ? '<p class="mp-tip">\uD83D\uDCA1 When your debts are paid off, the ' + m0(dt.monthly) + ' a month you pay now could go to JMMB instead. That is about ' + m0(freedWeek * 52) + ' more a year toward the house.</p>' : '') + '</div>';
    h += '<div class="mp-sec"><h2>Deposit log</h2>' + (shown.length ? '<ul class="mp-list">' + shown.map(function (d) { return '<li><span>' + niceDate(d.date) + (d.note ? ' \u00B7 <i>' + esc(d.note) + '</i>' : '') + '</span><b class="mp-pos">+' + m(d.amount) + '</b><button type="button" class="mp-x" data-act="deldep" data-id="' + esc(d.id) + '" aria-label="Delete this deposit">\u2715</button></li>'; }).join('') + '</ul>' + (deps.length > 8 ? '<button type="button" class="mp-btn ghost" data-act="alldep">' + (showAllDeposits ? 'Show fewer' : 'Show all ' + deps.length) + '</button>' : '') : '<p class="mp-mute">No deposits logged yet. Tap \u201CLog ' + m0(s.weeklyGoal) + ' Deposit\u201D after you add money to JMMB.</p>') + '</div>';
    return h;
  }

  function houseView() {
    var s = D.settingsOf(st), tot = D.jmmbTotal(st), steps = D.steps(st), np = D.nhtProgress(st);
    var need = s.houseGoal + s.closingGoal;
    var h = '<div class="mp-sec"><h2>Buy a house in Jamaica \u2014 Phillip &amp; wife</h2>' +
      '<p class="mp-lead">Our goal: buy a home in Jamaica together with an NHT (National Housing Trust) loan. The loan limits, rates and rules change, so always check the official site.</p>' +
      '<div class="mp-actions"><a class="mp-btn" href="' + LINKS.nht + '" target="_blank" rel="noopener">Open nht.gov.jm \u2197</a></div></div>';
    h += '<div class="mp-sec"><h2>Our house target</h2><div class="mp-row">' + field('Deposit goal (' + esc(cur()) + ')', 'houseGoal') + field('Closing costs goal (' + esc(cur()) + ')', 'closingGoal') + '</div>' +
      '<div class="mp-row">' + field('Target year', 'targetYear', 'text', ' placeholder="e.g. 2030" inputmode="numeric"') + field('Preferred parish / area (note)', 'area', 'text', ' placeholder="e.g. St. Ann"') + '</div>' +
      '<p class="mp-fine">Saved so far in JMMB: <b class="' + (tot > 0 ? 'mp-pos' : '') + '">' + m(tot) + '</b>' + (need > 0 ? ' of ' + m(need) + ' (deposit + closing). ' + (tot >= need ? '<b class="mp-pos">Goal reached.</b>' : 'Still to save: <b class="mp-neg">' + m(need - tot) + '</b>.') : '. Enter your deposit and closing goals to see how far along you are.') + '</p>' +
      (need > 0 ? '<div class="mp-bar big"><i style="width:' + Math.min(100, Math.round(tot / need * 100)) + '%"></i></div>' : '') + '</div>';
    h += '<div class="mp-sec"><h2>NHT house-buying checklist <small>' + np.done + ' of ' + np.total + '</small></h2><div class="mp-bar"><i style="width:' + Math.round(np.done / np.total * 100) + '%"></i></div><ul class="mp-checks">' +
      steps.map(function (x) { return '<li class="' + (x.done ? 'done' : '') + '"><label><input type="checkbox" data-act="chk" data-id="' + esc(x.id) + '"' + (x.done ? ' checked' : '') + '><span>' + esc(x.text) + '</span></label>' + (x.custom ? '<button type="button" class="mp-x" data-act="delstep" data-id="' + esc(x.id) + '" aria-label="Delete this step">\u2715</button>' : '') + '</li>'; }).join('') + '</ul>' +
      '<form class="mp-form" data-form="step"><label>Add your own step<input name="text" maxlength="200" required placeholder="e.g. Call NHT about our joint application"></label><button class="mp-btn" type="submit">Add step</button></form>' +
      '<p class="mp-fine">These are general planning steps, not NHT\u2019s official rules. Confirm every requirement with NHT. Do not type your TRN, account numbers or passwords here.</p></div>';
    return h;
  }

  function debtsView() {
    var s = D.settingsOf(st), views = D.debtView(st), dt = D.debtTotals(st);
    var ord = D.orderDebts(views, s.strategy), focus = ord[0], est = D.payoffEstimate(st);
    var rank = {}; ord.forEach(function (d, i) { rank[d.id] = i + 1; });
    var list = views.slice().sort(function (a, b) { return (rank[a.id] || 999) - (rank[b.id] || 999); });
    var h = '<div class="mp-sec"><h2>Pay off all debts</h2>' +
      (dt.count ? '<div class="mp-bar big"><i class="mp-greenfill" style="width:' + Math.round(dt.pct) + '%"></i></div><p class="mp-fine"><b class="mp-pos">' + Math.round(dt.pct) + '% paid off</b> \u00B7 Paid so far <b class="mp-pos">' + m(dt.paid) + '</b> \u00B7 Still owed <b class="' + (dt.remaining > 0 ? 'mp-neg' : 'mp-pos') + '">' + m(dt.remaining) + '</b></p>' : '<p class="mp-mute">No debts entered yet. Add each one below with its real balance.</p>') +
      '<div class="mp-seg" role="group" aria-label="Payoff method"><button type="button" class="mp-chip' + (s.strategy === 'snowball' ? ' on' : '') + '" data-act="strat" data-v="snowball">\u2744 Snowball (smallest balance first)</button><button type="button" class="mp-chip' + (s.strategy === 'avalanche' ? ' on' : '') + '" data-act="strat" data-v="avalanche">\u26F0 Avalanche (highest rate first)</button></div>' +
      '<p class="mp-fine">' + (s.strategy === 'snowball' ? 'Snowball pays the smallest balance first for quick wins.' : 'Avalanche pays the highest interest rate first, which usually costs the least interest. Debts with no rate entered go last.') + '</p>' +
      (focus ? '<p class="mp-tip">\uD83C\uDFAF Focus next on <b>' + esc(focus.name) + '</b> (owed <b class="mp-neg">' + m(focus.current) + '</b>). Pay the minimum on the others.</p>' : '') +
      (est && est.missing ? '<p class="mp-fine">Add a monthly payment to every debt to see a payoff estimate.</p>' : est && est.never ? '<p class="mp-fine mp-neg">With these payments the debts would not be paid off in 50 years. Raise a payment or check the rates.</p>' : est ? '<p>Estimated debt-free in about <b>' + yrs(est.months * 4.345) + '</b> (around ' + new Date(new Date().getFullYear(), new Date().getMonth() + est.months, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) + '), with about ' + m(est.interest) + ' of interest. Estimate only: it assumes you keep paying the same total each month and roll each paid-off payment onto the next debt.</p>' : '') + '</div>';
    h += '<div class="mp-sec">' + (list.length ? list.map(function (d) {
      if (editDebt === d.id) return '<div class="mp-card"><form class="mp-form" data-form="editdebt" data-id="' + esc(d.id) + '"><label>Name<input name="name" maxlength="60" required value="' + esc(d.name) + '"></label><div class="mp-row"><label>Balance owed now<input name="balance" type="number" inputmode="decimal" min="0" step="any" required value="' + d.current + '"></label><label>Monthly payment<input name="payment" type="number" inputmode="decimal" min="0" step="any" value="' + d.payment + '"></label><label>Yearly rate % (optional)<input name="apr" type="number" inputmode="decimal" min="0" step="any" value="' + (d.apr == null ? '' : d.apr) + '"></label></div><div class="mp-actions"><button class="mp-btn" type="submit">Save</button><button class="mp-btn ghost" type="button" data-act="canceledit">Cancel</button></div></form></div>';
      return '<div class="mp-card mp-debt' + (d.current === 0 ? ' paid' : '') + '"><div class="mp-dh"><b>' + (rank[d.id] ? '<span class="mp-rank">' + rank[d.id] + '</span> ' : '\u2714 ') + esc(d.name) + '</b><span class="' + (d.current > 0 ? 'mp-neg' : 'mp-pos') + ' mp-big">' + (d.current > 0 ? m(d.current) : m(0) + ' paid!') + '</span></div>' +
        '<div class="mp-bar"><i class="mp-greenfill" style="width:' + Math.round(d.pct) + '%"></i></div>' +
        '<p class="mp-fine">' + Math.round(d.pct) + '% paid \u00B7 started at ' + m(d.start) + (d.payment ? ' \u00B7 pays ' + m(d.payment) + '/month' : '') + (d.apr != null ? ' \u00B7 ' + d.apr + '% a year' : '') + '</p>' +
        (d.current > 0 ? '<form class="mp-inline" data-form="pay" data-id="' + esc(d.id) + '"><input name="amount" type="number" inputmode="decimal" min="0.01" step="any" required placeholder="Payment amount" aria-label="Payment amount"><button class="mp-btn" type="submit">Log payment</button></form>' : '') +
        '<div class="mp-actions sm"><button type="button" class="mp-btn ghost" data-act="editdebt" data-id="' + esc(d.id) + '">Edit</button><button type="button" class="mp-btn ghost" data-act="deldebt" data-id="' + esc(d.id) + '">Delete</button></div></div>';
    }).join('') : '') +
      '<div class="mp-card"><h3>Add a debt</h3><form class="mp-form" data-form="debt"><label>Name (like \u201CCredit card\u201D or \u201CCar loan\u201D)<input name="name" maxlength="60" required></label><div class="mp-row"><label>Balance owed<input name="balance" type="number" inputmode="decimal" min="0" step="any" required placeholder="0.00"></label><label>Monthly payment<input name="payment" type="number" inputmode="decimal" min="0" step="any" placeholder="0.00"></label><label>Yearly rate % (optional)<input name="apr" type="number" inputmode="decimal" min="0" step="any" placeholder="optional"></label></div><button class="mp-btn" type="submit">Add debt</button></form><p class="mp-fine">Use the debt\u2019s name only. Never type account or card numbers here.</p></div></div>';
    var fp = dt.monthly;
    h += '<div class="mp-sec"><h2>Cash freed up</h2>' + (fp > 0 ? '<p>Once these debts hit ' + m(0) + ', you free up <b class="mp-pos">' + m(fp) + ' a month</b> (' + m(fp * 12) + ' a year). Sending that to JMMB would speed up the house fund: about <b class="mp-pos">' + m(fp * 12 / 52) + ' more per week</b>, on top of your ' + m(s.weeklyGoal) + '.</p>' : '<p class="mp-mute">Enter monthly payments to see how much cash gets freed up for the house fund.</p>') + '</div>';
    return h;
  }

  function syncView() {
    var linked = !!D.getToken();
    var msg = syncMsg ? '<p class="mp-msg ' + (syncMsg.ok ? 'ok' : syncMsg.bad ? 'bad' : '') + '" role="status">' + esc(syncMsg.t) + '</p>' : '';
    var h = '<div class="mp-sec"><h2>Sync between your devices and apps</h2>' +
      '<p class="mp-lead">Master Plan and Jamaica Money Market (and later your Personal Ledger on the PC) all read and write one file called <b>master-plan.json</b> in your own private GitHub Gist. Log a deposit in one place and it shows up in the other.</p>' + msg;
    if (linked) {
      h += '<p>Connected with token <b>' + esc(D.maskToken(D.getToken())) + '</b> \u00B7 last synced ' + esc(ago(D.getLastSync())) + '</p><div class="mp-actions"><button type="button" class="mp-btn" data-act="syncnow"' + (syncing ? ' disabled' : '') + '>Sync now</button><button type="button" class="mp-btn ghost" data-act="disconnect">Disconnect this device</button></div>' +
        '<p class="mp-fine">Only the master-plan.json file in the Gist is changed. Any other files in that Gist are left alone. Disconnect removes the token from this device only.</p>';
    } else {
      h += '<div class="mp-card"><h3>Connect</h3><ol class="mp-steps"><li>On GitHub, open <b>Settings \u2192 Developer settings \u2192 Personal access tokens</b> and make a token with <b>only the \u201Cgist\u201D permission</b>.</li><li>Paste it here. It is saved only on this device and is sent only to GitHub.</li></ol>' +
        '<form class="mp-form" data-form="token"><label>Your GitHub token (gist permission only)<input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="Paste token"></label><button class="mp-btn" type="submit"' + (syncing ? ' disabled' : '') + '>Connect &amp; sync</button></form>' +
        '<p class="mp-fine">Never send your token in a chat. If you ever do, delete it on GitHub and make a new one.</p></div>';
    }
    h += '</div><div class="mp-sec"><h2>How the apps connect</h2><p>Master Plan (website), Jamaica Money Market (website) and Personal Ledger (file on the PC) all use the same <b>master-plan.json</b>. Websites on github.io already share data when opened in the same browser. The PC ledger saves its own copy, so it needs <b>Sync &amp; backup</b> (one token pasted into each app) or <b>Export / Import</b> to match them.</p></div><div class="mp-sec"><h2>Backup file</h2><p class="mp-lead">Works with no internet and no token. Export saves master-plan.json. Import <b>merges</b> a file into what you have, and nothing is deleted.</p>' +
      '<div class="mp-actions"><button type="button" class="mp-btn" data-act="export">Export Master Plan (.json)</button><button type="button" class="mp-btn ghost" data-act="import">Import Master Plan (.json)</button><input type="file" id="mpFile" accept=".json,application/json" hidden></div></div>' +
      '<div class="mp-sec"><h2>Privacy</h2><p>Your plan is saved on this device. This app never asks for your TRN, Social Security number, bank, JMMB or card numbers, PINs or passwords. It is for planning only and does not move any money.</p></div>';
    return h;
  }

  function render() {
    dirty = false;
    var body = view === 'jmmb' ? jmmbView() : view === 'house' ? houseView() : view === 'debts' ? debtsView() : syncView();
    el.innerHTML = '<div class="mp">' + strip() + connectedBar() + nav() + '<div class="mp-body" role="tabpanel">' + body + '</div><p class="mp-fine mp-center">Planning tool only. Not financial advice.</p></div>';
    var f = $('#mpFile'); if (f) f.addEventListener('change', function () { importFile(f.files[0]); });
  }

  function openView(v, silent) { if (!VIEWS.some(function (x) { return x[0] === v; })) return; view = v; editDebt = ''; if (!silent) render(); if (onView) onView(v); }

  function importFile(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      try { var inc = D.parseFile(String(r.result)); st = D.merge(st, inc); persist(); syncMsg = { ok: true, t: 'Imported. Your plan now includes everything from that file.' }; }
      catch (e) { syncMsg = { bad: true, t: (e && e.message) || 'Could not read that file.' }; }
      render();
    };
    r.readAsText(file);
  }
  function exportFile() {
    var blob = new Blob([JSON.stringify(D.toFile(st), null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'master-plan.json'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    syncMsg = { ok: true, t: 'Saved master-plan.json to your downloads.' }; render();
  }

  function onClick(e) {
    var b = e.target.closest('[data-act]'); if (!b || !el.contains(b)) return;
    var a = b.dataset.act, id = b.dataset.id;
    if (a === 'gosync') { e.preventDefault(); openView('sync'); if (history.replaceState && host === 'plan') history.replaceState(null, '', '#/sync'); return; }
    if (a === 'view') { openView(b.dataset.v); if (host === 'plan') history.replaceState(null, '', '#/' + b.dataset.v); return; }
    if (a === 'log50') { D.addDeposit(st, D.settingsOf(st).weeklyGoal, D.todayStr(), ''); persist(); render(); return; }
    if (a === 'undo') { var last = st.deposits.slice().sort(function (x, y) { return x.createdAt < y.createdAt ? 1 : -1; })[0]; if (last) { D.removeFrom(st, 'deposits', last.id); persist(); render(); } return; }
    if (a === 'deldep') { D.removeFrom(st, 'deposits', id); persist(); render(); return; }
    if (a === 'alldep') { showAllDeposits = !showAllDeposits; render(); return; }
    if (a === 'chk') { D.setCheck(st, id, b.checked); persist(); render(); return; }
    if (a === 'delstep') { D.removeFrom(st, 'customSteps', id); persist(); render(); return; }
    if (a === 'strat') { D.setSetting(st, 'strategy', b.dataset.v); persist(); render(); return; }
    if (a === 'editdebt') { editDebt = id; render(); return; }
    if (a === 'canceledit') { editDebt = ''; render(); return; }
    if (a === 'deldebt') { var d = st.debts.filter(function (x) { return x.id === id; })[0]; if (d && confirm('Delete \u201C' + d.name + '\u201D and its logged payments?')) { D.removeDebt(st, id); persist(); render(); } return; }
    if (a === 'syncnow') { doSync(false); return; }
    if (a === 'disconnect') { if (confirm('Remove the token from this device? Your plan stays here and in your Gist.')) { D.clearToken(); syncMsg = { ok: true, t: 'Disconnected. Your plan is still saved on this device.' }; render(); } return; }
    if (a === 'export') { exportFile(); return; }
    if (a === 'import') { var f = $('#mpFile'); if (f) f.click(); return; }
  }
  function onSubmit(e) {
    var f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
    var k = f.dataset.form, v = function (n) { return f.elements[n] ? f.elements[n].value : ''; };
    if (k === 'deposit') { if (!D.addDeposit(st, v('amount'), v('date'), v('note'))) return; }
    else if (k === 'step') { if (!D.addStep(st, v('text'))) return; }
    else if (k === 'debt') { D.addDebt(st, v('name'), v('balance'), v('payment'), v('apr')); }
    else if (k === 'pay') { if (!D.addPayment(st, f.dataset.id, v('amount'), D.todayStr())) return; }
    else if (k === 'editdebt') {
      var d = st.debts.filter(function (x) { return x.id === f.dataset.id; })[0]; if (!d) return;
      var paid = 0; st.payments.forEach(function (p) { if (p.debtId === d.id) paid += p.amount; });
      d.name = String(v('name')).slice(0, 60).trim() || 'Debt'; d.balance = Math.max(0, Math.round((parseFloat(v('balance')) || 0) * 100) / 100 + paid);
      d.payment = Math.max(0, parseFloat(v('payment')) || 0); d.apr = v('apr') === '' ? null : Math.max(0, parseFloat(v('apr')) || 0); d.updatedAt = new Date().toISOString(); editDebt = '';
    }
    else if (k === 'token') { var t = String(v('token')).trim(); if (t.length < 20) { syncMsg = { bad: true, t: 'That does not look like a full token.' }; render(); return; } D.setToken(t); f.reset(); persist(false); doSync(false); return; }
    persist(); render();
  }
  var dirty = false;
  function onChange(e) {
    var i = e.target.closest('[data-set]'); if (!i) return;
    D.setSetting(st, i.dataset.set, i.value); persist();
    if (i.tagName === 'SELECT') { render(); return; }
    /* Keep focus and taps working: refresh only the top cards now, the rest when the field is left. */
    var old = $('.mp-strip'); if (old) { var t = document.createElement('div'); t.innerHTML = strip(); old.replaceWith(t.firstChild); }
    dirty = true;
  }
  function onFocusOut(e) { if (dirty && !e.relatedTarget) { dirty = false; setTimeout(function () { if (!el.contains(document.activeElement) || document.activeElement === document.body) render(); }, 0); } }
  function reload() { var s = D.load(); st = s; render(); }

  function mount(node, opts) {
    opts = opts || {}; el = node; host = opts.host || 'plan'; onView = opts.onView || null;
    st = D.load();
    el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); el.addEventListener('change', onChange); el.addEventListener('focusout', onFocusOut);
    window.addEventListener('storage', function (e) { if (e.key === D.K.state || e.key === D.K.token || e.key === D.K.last) reload(); });
    render();
    if (D.getToken()) doSync(true);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && D.getToken() && el.offsetParent !== null) doSync(true); });
  }
  root.MasterPlan = { mount: mount, openView: openView, render: function () { if (el) render(); }, views: VIEWS.map(function (x) { return x[0]; }), UI_VERSION: UI_VERSION, links: LINKS, getState: function () { return st; } };
})(window);
