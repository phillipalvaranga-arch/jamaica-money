/* Master Plan — shared data, math and Gist sync.
   Used by BOTH the Master Plan app and the Jamaica Money Market app (and later the Personal Ledger on the PC),
   so every app reads and writes exactly the same "master-plan.json" file.
   No DOM in this file. The GitHub token is stored only on this device and is sent only to api.github.com. */
(function (root) {
  'use strict';
  var SCHEMA = 'master-plan';
  var SCHEMA_VERSION = 1;
  var GIST_FILE = 'master-plan.json';
  var GIST_DESC = 'Master Plan Sync';
  var API = 'https://api.github.com';
  var K = { state: 'mp-state', token: 'mp-sync-token', gist: 'mp-gist-id', last: 'mp-last-sync' };
  var LISTS = ['deposits', 'debts', 'payments', 'customSteps'];

  var DEFAULTS = {
    weeklyGoal: 50, jmmbStart: 0, houseGoal: 0, closingGoal: 0,
    targetYear: '', area: '', returnPct: 0, strategy: 'snowball', cur: '$'
  };

  var NHT_STEPS = [
    { id: 'nht-read', text: 'Read the current NHT loan options, who qualifies and what is required on the official NHT website (nht.gov.jm).' },
    { id: 'nht-overseas', text: 'Ask NHT whether the overseas / voluntary contributor option applies to us, and what the current rules are.' },
    { id: 'nht-me', text: 'Check my own NHT contribution record (history and status) with NHT. Do not write my TRN in this app.' },
    { id: 'nht-wife', text: 'Check my wife\u2019s NHT contribution record (history and status) with NHT.' },
    { id: 'nht-joint', text: 'Ask NHT whether a husband-and-wife joint application is allowed, and how both our contributions count.' },
    { id: 'nht-docs', text: 'Get NHT\u2019s official list of required documents, then collect them for both of us.' },
    { id: 'nht-prequal', text: 'Ask NHT or a partner lender about pre-qualification: how much we could borrow and the current rate.' },
    { id: 'nht-costs', text: 'Work out the deposit and closing costs (lawyer, taxes and stamp duty, valuation and other fees). Ask a Jamaican attorney for current amounts.' },
    { id: 'nht-save', text: 'Save the deposit and closing costs in JMMB (use the JMMB $50 tracker).' },
    { id: 'nht-debts', text: 'Pay down our debts so we qualify more easily (use the Pay off debts tracker).' },
    { id: 'nht-area', text: 'Choose the parish / area and start looking at homes that fit our budget.' },
    { id: 'nht-lawyer', text: 'Choose a Jamaican attorney to handle the purchase.' },
    { id: 'nht-apply', text: 'Submit the joint NHT application with all documents.' }
  ];

  /* ---------- helpers ---------- */
  function nowIso() { return new Date().toISOString(); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function num(v, d) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : (d == null ? 0 : d); }
  function money2(n) { return Math.round(n * 100) / 100; }
  function str(v, max) { return String(v == null ? '' : v).slice(0, max || 120); }
  function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  /* weeks run Monday to Sunday */
  function weekStart(s) {
    var d = parseDate(s); var dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return todayStr(d);
  }
  function addDays(s, n) { var d = parseDate(s); d.setDate(d.getDate() + n); return todayStr(d); }

  function emptyState() {
    return {
      settings: {}, settingsTimes: {},
      deposits: [], debts: [], payments: [], customSteps: [], checks: {},
      tombstones: { deposits: {}, debts: {}, payments: {}, customSteps: {} }
    };
  }

  /* Clean anything that comes from a file, the sync copy or storage. */
  function sanitize(raw) {
    var s = emptyState();
    if (!raw || typeof raw !== 'object') return s;
    var rs = raw.settings || {};
    Object.keys(DEFAULTS).forEach(function (k) {
      if (rs[k] === undefined) return;
      if (typeof DEFAULTS[k] === 'number') s.settings[k] = Math.max(0, num(rs[k], DEFAULTS[k]));
      else if (k === 'strategy') s.settings[k] = rs[k] === 'avalanche' ? 'avalanche' : 'snowball';
      else if (k === 'cur') s.settings[k] = rs[k] === 'J$' ? 'J$' : rs[k] === 'US$' ? 'US$' : '$';
      else s.settings[k] = str(rs[k], k === 'area' ? 80 : 12);
    });
    var rt = raw.settingsTimes || {};
    Object.keys(rt).forEach(function (k) { if (k in DEFAULTS) s.settingsTimes[k] = str(rt[k], 40); });
    (Array.isArray(raw.deposits) ? raw.deposits : []).forEach(function (x) {
      if (!x || !x.id || !isDate(x.date)) return;
      var a = money2(num(x.amount)); if (!(a > 0)) return;
      s.deposits.push({ id: str(x.id, 40), date: x.date, amount: a, note: str(x.note, 80), createdAt: str(x.createdAt, 40), updatedAt: str(x.updatedAt, 40) });
    });
    (Array.isArray(raw.debts) ? raw.debts : []).forEach(function (x) {
      if (!x || !x.id) return;
      var apr = (x.apr === '' || x.apr == null) ? null : Math.max(0, num(x.apr));
      s.debts.push({ id: str(x.id, 40), name: str(x.name, 60) || 'Debt', balance: Math.max(0, money2(num(x.balance))), payment: Math.max(0, money2(num(x.payment))), apr: apr, createdAt: str(x.createdAt, 40), updatedAt: str(x.updatedAt, 40) });
    });
    (Array.isArray(raw.payments) ? raw.payments : []).forEach(function (x) {
      if (!x || !x.id || !x.debtId || !isDate(x.date)) return;
      var a = money2(num(x.amount)); if (!(a > 0)) return;
      s.payments.push({ id: str(x.id, 40), debtId: str(x.debtId, 40), date: x.date, amount: a, createdAt: str(x.createdAt, 40), updatedAt: str(x.updatedAt, 40) });
    });
    (Array.isArray(raw.customSteps) ? raw.customSteps : []).forEach(function (x) {
      if (!x || !x.id || !x.text) return;
      s.customSteps.push({ id: str(x.id, 40), text: str(x.text, 200), createdAt: str(x.createdAt, 40), updatedAt: str(x.updatedAt, 40) });
    });
    var rc = raw.checks || {};
    Object.keys(rc).forEach(function (k) {
      var e = rc[k]; if (!e || typeof e !== 'object') return;
      s.checks[str(k, 40)] = { v: !!e.v, t: str(e.t, 40) };
    });
    var tb = raw.tombstones || {};
    LISTS.forEach(function (l) {
      var m = tb[l] || {};
      Object.keys(m).forEach(function (id) { s.tombstones[l][str(id, 40)] = str(m[id], 40); });
    });
    return s;
  }

  function settingsOf(state) {
    var out = {}; Object.keys(DEFAULTS).forEach(function (k) { out[k] = state.settings[k] !== undefined ? state.settings[k] : DEFAULTS[k]; });
    return out;
  }

  /* ---------- merge (so two devices never lose each other's entries) ---------- */
  function stampOf(x) { return (x && (x.updatedAt || x.createdAt)) || ''; }
  function mergeTombs(a, b) {
    var o = {}; Object.keys(a || {}).forEach(function (k) { o[k] = a[k]; });
    Object.keys(b || {}).forEach(function (k) { if (!o[k] || b[k] > o[k]) o[k] = b[k]; });
    return o;
  }
  function mergeById(l, r, lt, rt) {
    var tombs = mergeTombs(lt, rt), map = {};
    (l || []).concat(r || []).forEach(function (x) { if (!x || !x.id) return; var c = map[x.id]; if (!c || stampOf(x) > stampOf(c)) map[x.id] = x; });
    var list = [], left = {}; Object.keys(tombs).forEach(function (id) { left[id] = tombs[id]; });
    Object.keys(map).forEach(function (id) { var t = tombs[id] || ''; if (t && t >= stampOf(map[id])) return; list.push(map[id]); delete left[id]; });
    return { list: list, tombs: left };
  }
  function merge(a, b) {
    a = sanitize(a); b = sanitize(b);
    var out = emptyState();
    LISTS.forEach(function (l) { var m = mergeById(a[l], b[l], a.tombstones[l], b.tombstones[l]); out[l] = m.list; out.tombstones[l] = m.tombs; });
    Object.keys(DEFAULTS).forEach(function (k) {
      var at = a.settingsTimes[k] || '', bt = b.settingsTimes[k] || '';
      var useB = bt > at || (bt === at && a.settings[k] === undefined && b.settings[k] !== undefined);
      var src = useB ? b : a;
      if (src.settings[k] !== undefined) { out.settings[k] = src.settings[k]; out.settingsTimes[k] = src.settingsTimes[k] || ''; }
    });
    var keys = {}; Object.keys(a.checks).concat(Object.keys(b.checks)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var x = a.checks[k], y = b.checks[k];
      out.checks[k] = !x ? y : !y ? x : (y.t > x.t ? y : x);
    });
    out.deposits.sort(function (p, q) { return p.date < q.date ? -1 : p.date > q.date ? 1 : (p.createdAt < q.createdAt ? -1 : 1); });
    return out;
  }
  function canon(state) { var s = sanitize(state); return JSON.stringify([s.settings, s.settingsTimes, s.deposits.map(function (x) { return x.id + x.updatedAt; }).sort(), s.debts.map(function (x) { return x.id + x.updatedAt; }).sort(), s.payments.map(function (x) { return x.id; }).sort(), s.customSteps.map(function (x) { return x.id + x.updatedAt; }).sort(), s.checks, s.tombstones]); }

  /* ---------- file format (identical everywhere) ---------- */
  function toFile(state) {
    return { app: SCHEMA, schema: SCHEMA_VERSION, updatedAt: nowIso(), data: sanitize(state) };
  }
  function parseFile(text) {
    var p = typeof text === 'string' ? JSON.parse(text) : text;
    if (!p || typeof p !== 'object') throw new Error('That file is not a Master Plan file.');
    if (p.app && p.app !== SCHEMA) throw new Error('That file is not a Master Plan file.');
    var d = p.data || p;
    if (!d || typeof d !== 'object' || (!d.settings && !d.deposits && !d.debts && !d.checks && !d.payments && !d.customSteps)) throw new Error('That file is not a Master Plan file.');
    return sanitize(d);
  }

  /* ---------- storage ---------- */
  var mem = {};
  var memStore = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  function ls() { try { if (typeof localStorage !== 'undefined') { localStorage.getItem('x'); return localStorage; } } catch (e) {} return memStore; }
  function rd(k) { try { return ls().getItem(k) || ''; } catch (e) { return ''; } }
  function wr(k, v) { try { if (v == null || v === '') ls().removeItem(k); else ls().setItem(k, v); return true; } catch (e) { return false; } }
  function load() { try { var t = rd(K.state); return t ? sanitize(JSON.parse(t)) : emptyState(); } catch (e) { return emptyState(); } }
  function save(state) { return wr(K.state, JSON.stringify(sanitize(state))); }

  /* ---------- state changes (each one is timestamped so sync can merge) ---------- */
  function setSetting(state, key, val) {
    if (!(key in DEFAULTS)) return state;
    var t = sanitize({ settings: (function () { var o = {}; o[key] = val; return o; })() });
    if (t.settings[key] === undefined) return state;
    state.settings[key] = t.settings[key]; state.settingsTimes[key] = nowIso(); return state;
  }
  function addDeposit(state, amount, date, note) {
    var a = money2(num(amount)); if (!(a > 0)) return null;
    var d = isDate(date) ? date : todayStr(); var t = nowIso();
    var x = { id: uid(), date: d, amount: a, note: str(note, 80), createdAt: t, updatedAt: t };
    state.deposits.push(x); return x;
  }
  function removeFrom(state, list, id) {
    var i = state[list].findIndex(function (x) { return x.id === id; });
    if (i < 0) return false; state[list].splice(i, 1); state.tombstones[list][id] = nowIso(); return true;
  }
  function addDebt(state, name, balance, payment, apr) {
    var t = nowIso();
    var x = { id: uid(), name: str(name, 60).trim() || 'Debt', balance: Math.max(0, money2(num(balance))), payment: Math.max(0, money2(num(payment))), apr: (apr === '' || apr == null || !isFinite(parseFloat(apr))) ? null : Math.max(0, num(apr)), createdAt: t, updatedAt: t };
    state.debts.push(x); return x;
  }
  function addPayment(state, debtId, amount, date) {
    var a = money2(num(amount)); if (!(a > 0)) return null;
    if (!state.debts.some(function (d) { return d.id === debtId; })) return null;
    var t = nowIso(); var x = { id: uid(), debtId: debtId, date: isDate(date) ? date : todayStr(), amount: a, createdAt: t, updatedAt: t };
    state.payments.push(x); return x;
  }
  function removeDebt(state, id) {
    state.payments.filter(function (p) { return p.debtId === id; }).forEach(function (p) { removeFrom(state, 'payments', p.id); });
    return removeFrom(state, 'debts', id);
  }
  function setCheck(state, id, v) { state.checks[id] = { v: !!v, t: nowIso() }; }
  function addStep(state, text) {
    var s = str(text, 200).trim(); if (!s) return null; var t = nowIso();
    var x = { id: uid(), text: s, createdAt: t, updatedAt: t }; state.customSteps.push(x); return x;
  }

  /* ---------- the math ---------- */
  function jmmbTotal(state) {
    var st = settingsOf(state); var sum = 0; state.deposits.forEach(function (d) { sum += d.amount; }); return money2(st.jmmbStart + sum);
  }
  function weekSums(state) {
    var m = {}; state.deposits.forEach(function (d) { var w = weekStart(d.date); m[w] = (m[w] || 0) + d.amount; }); return m;
  }
  /* This week's total, and how many weeks in a row hit the weekly goal. */
  function weeklyStatus(state, today) {
    today = today || todayStr(); var goal = settingsOf(state).weeklyGoal;
    var sums = weekSums(state); var wk = weekStart(today); var have = money2(sums[wk] || 0);
    var met = goal > 0 && have + 0.005 >= goal;
    var cur = met ? wk : addDays(wk, -7); var streak = 0;
    while (goal > 0 && (sums[cur] || 0) + 0.005 >= goal && streak < 5000) { streak++; cur = addDays(cur, -7); }
    return { goal: goal, have: have, met: met, due: money2(Math.max(0, goal - have)), streak: streak, weekStart: wk, weekEnd: addDays(wk, 6) };
  }
  function debtView(state) {
    return state.debts.map(function (d) {
      var paid = 0; state.payments.forEach(function (p) { if (p.debtId === d.id) paid += p.amount; });
      var cur = Math.max(0, money2(d.balance - paid));
      return { id: d.id, name: d.name, start: d.balance, payment: d.payment, apr: d.apr, paid: Math.min(paid, d.balance), current: cur, pct: d.balance > 0 ? Math.min(100, (Math.min(paid, d.balance) / d.balance) * 100) : (paid > 0 ? 100 : 0) };
    });
  }
  function debtTotals(state) {
    var v = debtView(state), start = 0, rem = 0, paid = 0, monthly = 0, active = 0;
    v.forEach(function (d) { start += d.start; rem += d.current; paid += d.paid; if (d.current > 0) { monthly += d.payment; active++; } });
    return { count: v.length, active: active, start: money2(start), remaining: money2(rem), paid: money2(paid), pct: start > 0 ? (paid / start) * 100 : (v.length && rem === 0 ? 100 : 0), monthly: money2(monthly), debtFree: v.length > 0 && rem === 0 };
  }
  function orderDebts(views, strategy) {
    var a = views.filter(function (d) { return d.current > 0; });
    a.sort(function (x, y) {
      if (strategy === 'avalanche') {
        var ax = x.apr == null ? -1 : x.apr, ay = y.apr == null ? -1 : y.apr;
        if (ax !== ay) return ay - ax;
      }
      return x.current - y.current;
    });
    return a;
  }
  /* Rough payoff estimate: every debt gets its monthly payment, and the payment of a debt that is paid off rolls onto the next one. */
  function payoffEstimate(state) {
    var st = settingsOf(state); var v = orderDebts(debtView(state), st.strategy);
    if (!v.length) return null;
    if (v.some(function (d) { return !(d.payment > 0); })) return { missing: true };
    var pool = 0; v.forEach(function (d) { pool += d.payment; });
    var bal = v.map(function (d) { return { id: d.id, b: d.current, r: (d.apr || 0) / 1200, p: d.payment }; });
    var months = 0, interest = 0;
    while (bal.some(function (d) { return d.b > 0.004; }) && months < 600) {
      months++;
      var left = pool;
      bal.forEach(function (d) { if (d.b > 0) { var i = d.b * d.r; d.b += i; interest += i; } });
      bal.forEach(function (d) { if (d.b > 0) { var p = Math.min(d.p, d.b); d.b -= p; left -= p; } });
      for (var k = 0; k < bal.length && left > 0.004; k++) { if (bal[k].b > 0) { var q = Math.min(left, bal[k].b); bal[k].b -= q; left -= q; } }
    }
    if (bal.some(function (d) { return d.b > 0.004; })) return { never: true };
    return { months: months, interest: money2(interest) };
  }
  /* Balance after `years` of weekly deposits. rate is a yearly percent the user typed (0 = plain savings). */
  function project(state, years) {
    var st = settingsOf(state); var B = jmmbTotal(state), d = st.weeklyGoal, w = Math.round(52 * years);
    var r = Math.pow(1 + st.returnPct / 100, 1 / 52) - 1;
    if (!(r > 0)) return money2(B + d * w);
    var g = Math.pow(1 + r, w); return money2(B * g + d * ((g - 1) / r));
  }
  function weeksToGoal(state, goal) {
    var st = settingsOf(state); var B = jmmbTotal(state); if (!(goal > 0)) return null; if (B >= goal) return 0;
    if (!(st.weeklyGoal > 0)) return null; var r = Math.pow(1 + st.returnPct / 100, 1 / 52) - 1;
    for (var w = 1; w <= 52 * 80; w++) { B = B * (1 + r) + st.weeklyGoal; if (B >= goal) return w; }
    return null;
  }
  function steps(state) {
    var out = NHT_STEPS.map(function (s) { return { id: s.id, text: s.text, custom: false, done: !!(state.checks[s.id] && state.checks[s.id].v) }; });
    state.customSteps.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }).forEach(function (s) { out.push({ id: s.id, text: s.text, custom: true, done: !!(state.checks[s.id] && state.checks[s.id].v) }); });
    return out;
  }
  function nhtProgress(state) { var s = steps(state); return { done: s.filter(function (x) { return x.done; }).length, total: s.length }; }

  /* ---------- Gist sync (token = Phillip's own gist-scope token, pasted on the Sync screen) ---------- */
  function gh(token, url, opts) {
    var u; try { u = new URL(url, API); } catch (e) { return Promise.reject(new Error('Bad address')); }
    if (u.origin !== API) return Promise.reject(new Error('Sync can only talk to api.github.com'));
    opts = opts || {};
    var headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(u.href, { method: opts.method || 'GET', headers: headers, body: opts.body || undefined });
  }
  function httpError(res) {
    if (res.status === 401 || res.status === 403) return 'GitHub did not accept that token. Make a token with only the \u201Cgist\u201D permission and paste the whole thing.';
    if (res.status === 404) return 'The synced copy was not found. Tap Connect again.';
    return 'GitHub returned an error (' + res.status + '). Try again in a moment.';
  }
  function checkOk(res) { return res.ok ? res : Promise.reject(new Error(httpError(res))); }
  function nextLink(h) { if (!h) return ''; var m = String(h).split(',').map(function (p) { return p.match(/<([^>]+)>;\s*rel="next"/); }).filter(Boolean)[0]; return m ? m[1] : ''; }
  function findGist(token) {
    var found = null;
    function page(url) {
      return gh(token, url).then(checkOk).then(function (res) {
        return res.json().then(function (items) {
          (items || []).forEach(function (g) {
            if (g && g.files && g.files[GIST_FILE] && (!found || String(g.updated_at) > String(found.updated_at))) found = g;
          });
          var n = nextLink(res.headers.get('Link')); return n ? page(n) : found;
        });
      });
    }
    return page(API + '/gists?per_page=100');
  }
  function readGist(gist) {
    var f = gist && gist.files && gist.files[GIST_FILE]; if (!f) return null;
    if (f.truncated) throw new Error('The synced copy is too large to read. Use Export and Import instead.');
    return f.content ? parseFile(f.content) : null;
  }
  function filesBody(state) { var o = {}; o[GIST_FILE] = { content: JSON.stringify(toFile(state), null, 2) }; return o; }
  /* Pull, merge, push. Only the master-plan.json file in the Gist is touched; other files stay as they are. */
  function syncNow(local) {
    var token = rd(K.token); if (!token) return Promise.reject(new Error('Paste your GitHub token first.'));
    var id = rd(K.gist);
    var getG = id ? gh(token, API + '/gists/' + encodeURIComponent(id)).then(function (r) { if (r.status === 404) { wr(K.gist, ''); return findGist(token).then(function (g) { return g ? gh(token, API + '/gists/' + g.id).then(checkOk).then(function (r2) { return r2.json(); }) : null; }); } return checkOk(r).json(); })
      : findGist(token).then(function (g) { return g ? gh(token, API + '/gists/' + g.id).then(checkOk).then(function (r) { return r.json(); }) : null; });
    return getG.then(function (gist) {
      if (!gist) {
        return gh(token, API + '/gists', { method: 'POST', body: JSON.stringify({ description: GIST_DESC, public: false, files: filesBody(local) }) })
          .then(checkOk).then(function (r) { return r.json(); }).then(function (g) { wr(K.gist, g.id); wr(K.last, nowIso()); return { state: local, created: true, pushed: true }; });
      }
      wr(K.gist, gist.id);
      var remote = readGist(gist);
      var merged = remote ? merge(local, remote) : sanitize(local);
      var changed = !remote || canon(merged) !== canon(remote);
      if (!changed) { wr(K.last, nowIso()); return { state: merged, pushed: false }; }
      return gh(token, API + '/gists/' + gist.id, { method: 'PATCH', body: JSON.stringify({ files: filesBody(merged) }) })
        .then(checkOk).then(function () { wr(K.last, nowIso()); return { state: merged, pushed: true }; });
    });
  }
  function maskToken(t) { t = String(t || ''); return t.length < 8 ? '\u2022\u2022\u2022\u2022' : '\u2022\u2022\u2022\u2022' + t.slice(-4); }

  var MPData = {
    SCHEMA: SCHEMA, SCHEMA_VERSION: SCHEMA_VERSION, GIST_FILE: GIST_FILE, GIST_DESC: GIST_DESC, K: K, DEFAULTS: DEFAULTS, NHT_STEPS: NHT_STEPS,
    emptyState: emptyState, sanitize: sanitize, settingsOf: settingsOf, merge: merge, toFile: toFile, parseFile: parseFile, load: load, save: save,
    setSetting: setSetting, addDeposit: addDeposit, removeFrom: removeFrom, addDebt: addDebt, addPayment: addPayment, removeDebt: removeDebt, setCheck: setCheck, addStep: addStep,
    jmmbTotal: jmmbTotal, weeklyStatus: weeklyStatus, debtView: debtView, debtTotals: debtTotals, orderDebts: orderDebts, payoffEstimate: payoffEstimate,
    project: project, weeksToGoal: weeksToGoal, steps: steps, nhtProgress: nhtProgress, todayStr: todayStr, weekStart: weekStart, addDays: addDays,
    syncNow: syncNow, maskToken: maskToken,
    getToken: function () { return rd(K.token); }, setToken: function (t) { wr(K.token, String(t || '').trim()); },
    clearToken: function () { wr(K.token, ''); wr(K.gist, ''); wr(K.last, ''); },
    getGistId: function () { return rd(K.gist); }, getLastSync: function () { return rd(K.last); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = MPData;
  root.MPData = MPData;
})(typeof window !== 'undefined' ? window : globalThis);
