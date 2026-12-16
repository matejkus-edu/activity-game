/* Activity – univerzální šablona hry pro třídu: projektor (učitel) + mobily skupin.
   Sady pojmů leží v databázi Supabase a server je vydá jen se správným heslem učitele.
   Spojení projektoru a mobilů běží přes Supabase Realtime (broadcast kanál podle kódu místnosti).
   Testovací režim bez internetu: přidejte do adresy ?local (spojení jen mezi záložkami jednoho prohlížeče,
   sady se ukládají jen v tomto prohlížeči). */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://hqambqztkzpdxbtsgvii.supabase.co';
  var SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhxYW1icXp0a3pwZHhidHNndmlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNzU4NzcsImV4cCI6MjExMjY1MTg3N30.H9L5z5HTX1AndkQHf9kHjsFrchxEOJ1dzVSMWvJb9Kg';

  var ICONS = {
    V: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-6 4z"/></svg>',
    N: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/></svg>',
    P: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v6.5M7 10l5-1.5 5 1.5M8.5 21l3.5-7 3.5 7"/></svg>'
  };
  var TREE = '<span class="xmas" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l-4.5 6h2.5l-4 5.5h3l-3.5 5h13l-3.5-5h3l-4-5.5h2.5z"/><path d="M12 19v2.5"/></svg></span>';
  var MODES = [
    { id: 'V', name: 'Vysvětli', rule: 'Slovy, ale bez pojmu, jeho částí, odvozenin a překladu.' },
    { id: 'N', name: 'Nakresli', rule: 'Na tabuli, beze slov. Žádná písmena ani čísla, šipky smí.' },
    { id: 'P', name: 'Předveď', rule: 'Beze slov a zvuků. Smí využít předměty a spoluhráče.' }
  ];
  var THEMES = [['educanet', 'Educanet'], ['vanoce', 'Vánoce'], ['more', 'Moře'], ['svestka', 'Švestka'], ['modra', 'Klasická modrá'], ['krida', 'Křída (světlé)']];
  var THEME_KEY = 'activity-tema-v1';
  var MAX_LEVELS = 4;
  var ACTIVE_PHASES = ['ready', 'running', 'paused', 'timeup'];
  var GAME_PHASES = ['choose', 'dice', 'ready', 'running', 'paused', 'timeup', 'steal', 'review', 'result'];

  var params = new URLSearchParams(location.search);
  var LOCAL = params.has('local');
  var app = document.getElementById('app');

  // ---------- pomocné funkce ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function modeById(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return null; }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rid(n) { var s = '', c = 'abcdefghijkmnopqrstuvwxyz23456789'; for (var i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function genCode() { var s = '', c = 'ABCDEFGHJKLMNPRSTUVXYZ'; for (var i = 0; i < 4; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function load(key, fallback, ss) { try { var v = (ss ? sessionStorage : localStorage).getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
  function store(key, val, ss) { try { (ss ? sessionStorage : localStorage).setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ } }
  function secs(ms) { return Math.max(0, Math.ceil(ms / 1000)); }
  function fmt(ms) { var s = secs(ms); var m = Math.floor(s / 60); return m > 0 ? m + ':' + String(s % 60).padStart(2, '0') : String(s); }
  function pointsWord(n) { var a = Math.abs(n); return a === 1 ? 'bod' : (a >= 2 && a <= 4 ? 'body' : 'bodů'); }
  function ptsLabel(n) { return n + ' ' + pointsWord(n); }
  function key(s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); }
  function joinUrl(code) { return location.origin + location.pathname + '?r=' + code + (LOCAL ? '&local' : ''); }
  function slug(s) { return key(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sada'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toast(msg) {
    var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 3500);
  }

  // ---------- barevná témata (stejná jako Riskuj) ----------
  function makeSnow() {
    var box = document.getElementById('snow');
    if (!box) { box = document.createElement('div'); box.id = 'snow'; box.setAttribute('aria-hidden', 'true'); document.body.prepend(box); }
    if (box.childElementCount) return;
    var h = '';
    for (var i = 0; i < 34; i++) {
      var size = (3 + Math.random() * 6).toFixed(1);
      h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (0.15 + Math.random() * 0.4).toFixed(2) + ';' +
        '--dx:' + (Math.random() * 80 - 40).toFixed(0) + 'px;animation-duration:' + (14 + Math.random() * 16).toFixed(1) + 's;animation-delay:-' + (Math.random() * 30).toFixed(1) + 's"></i>';
    }
    box.innerHTML = h;
  }
  function applyTheme(t) {
    var ok = THEMES.some(function (x) { return x[0] === t; });
    if (!ok) t = 'educanet';
    document.documentElement.dataset.theme = t;
    if (t === 'vanoce') makeSnow();
    return t;
  }

  // ---------- sady pojmů: struktura, text, kontrola ----------
  function blankSet(title) {
    var d = {
      title: title || 'Nová sada',
      levels: [{ id: 'l1', name: 'Lehká', pts: 1 }, { id: 'l2', name: 'Střední', pts: 2 }, { id: 'l3', name: 'Těžká', pts: 3 }],
      modes: { V: true, N: true, P: true }, terms: {}
    };
    return cleanSet(d);
  }
  function cleanSet(d) {
    d = d && typeof d === 'object' ? d : {};
    var out = { title: String(d.title || 'Bez názvu').trim().slice(0, 60) || 'Bez názvu', levels: [], modes: {}, terms: {} };
    var used = {};
    (Array.isArray(d.levels) ? d.levels : []).slice(0, MAX_LEVELS).forEach(function (l, i) {
      var id = String((l && l.id) || ('l' + (i + 1))).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || ('l' + (i + 1));
      while (used[id]) id = id + 'x';
      used[id] = 1;
      var pts = parseInt(l && l.pts, 10); if (isNaN(pts)) pts = i + 1;
      out.levels.push({ id: id, name: String((l && l.name) || ('Obtížnost ' + (i + 1))).trim().slice(0, 30), pts: Math.max(0, Math.min(99, pts)) });
    });
    if (!out.levels.length) out.levels.push({ id: 'l1', name: 'Pojmy', pts: 1 });
    var anyMode = false;
    MODES.forEach(function (m) { out.modes[m.id] = !d.modes || d.modes[m.id] !== false; if (out.modes[m.id]) anyMode = true; });
    if (!anyMode) out.modes.V = true;
    var src = d.terms && typeof d.terms === 'object' ? d.terms : {};
    out.levels.forEach(function (l) {
      out.terms[l.id] = {};
      MODES.forEach(function (m) {
        var list = (src[l.id] && Array.isArray(src[l.id][m.id])) ? src[l.id][m.id] : [];
        var seen = {}, res = [];
        list.forEach(function (t) { t = String(t).trim().slice(0, 120); var k = key(t); if (t && !seen[k]) { seen[k] = 1; res.push(t); } });
        out.terms[l.id][m.id] = res;
      });
    });
    return out;
  }
  function setStats(d) {
    var per = {}, all = {};
    d.levels.forEach(function (l) {
      var s = {};
      MODES.forEach(function (m) { if (d.modes[m.id]) (d.terms[l.id][m.id] || []).forEach(function (t) { s[key(t)] = 1; all[key(t)] = 1; }); });
      per[l.id] = Object.keys(s).length;
    });
    return { per: per, total: Object.keys(all).length };
  }
  function setToText(d) {
    var out = ['# ' + d.title,
      'obtížnosti: ' + d.levels.map(function (l) { return l.name + ' ' + l.pts; }).join(', '),
      'způsoby: ' + MODES.filter(function (m) { return d.modes[m.id]; }).map(function (m) { return m.name.toLowerCase(); }).join(', '), ''];
    d.levels.forEach(function (l) {
      out.push('## ' + l.name);
      MODES.forEach(function (m) {
        var list = d.terms[l.id][m.id] || [];
        if (!list.length) return;
        out.push('### ' + m.name);
        list.forEach(function (t) { out.push(t); });
      });
      out.push('');
    });
    return out.join('\n');
  }
  function modeFromName(s) {
    var k = key(s);
    if (/^vysv/.test(k) || /^popis/.test(k)) return 'V';
    if (/^nakr/.test(k) || /^kresl/.test(k)) return 'N';
    if (/^pred/.test(k) || /^panto/.test(k) || /^zahr/.test(k)) return 'P';
    return null;
  }
  function parseSetText(txt) {
    txt = String(txt || '').replace(/^﻿/, '');
    var warn = [];
    if (/^\s*[{[]/.test(txt)) {
      try { var j = JSON.parse(txt); return { set: cleanSet(j.data || j), warnings: warn }; }
      catch (e) { return { set: null, warnings: ['Soubor vypadá jako JSON, ale nejde přečíst.'] }; }
    }
    var title = '', levels = [], modes = null, terms = {}, curL = null, curM = null, stray = 0;
    function findLevel(name) { var k = key(name); for (var i = 0; i < levels.length; i++) if (key(levels[i].name) === k) return levels[i]; return null; }
    function addLevel(name, pts) {
      var l = { id: 'l' + (levels.length + 1), name: name, pts: pts == null || isNaN(pts) ? levels.length + 1 : pts };
      levels.push(l); terms[l.id] = { V: [], N: [], P: [] }; return l;
    }
    txt.split('\n').forEach(function (raw) {
      var t = raw.trim(), m;
      if (!t || t.indexOf('//') === 0) return;
      if ((m = /^###\s*(.+)$/.exec(t))) { curM = modeFromName(m[1].replace(/[:*]/g, '')); if (!curM) warn.push('Neznámý způsob „' + m[1] + '“ (použijte Vysvětli, Nakresli nebo Předveď).'); return; }
      if ((m = /^##\s*(.+)$/.exec(t))) {
        var name = m[1].replace(/[*:]/g, '').trim(), pts = null, pm = /^(.*?)\s*[(\-–,]\s*(\d+)\s*(b\w*)?\s*\)?\s*$/.exec(name);
        if (pm) { name = pm[1].trim(); pts = parseInt(pm[2], 10); }
        curL = findLevel(name) || addLevel(name, pts);
        if (pm && curL) curL.pts = pts;
        curM = null; return;
      }
      if ((m = /^#\s*(.+)$/.exec(t))) { title = m[1].trim(); return; }
      if ((m = /^obt[ií]žnost[ií]?\s*:\s*(.*)$/i.exec(t))) {
        m[1].split(',').forEach(function (it) {
          var mm = /^(.*?)\s*(\d+)?\s*(b\w*)?$/.exec(it.trim()); if (!mm || !mm[1]) return;
          var ex = findLevel(mm[1]); var p = mm[2] ? parseInt(mm[2], 10) : null;
          if (ex) { if (p != null) ex.pts = p; } else addLevel(mm[1].trim(), p);
        });
        return;
      }
      if ((m = /^zp[ůu]sob[yů]?\s*:\s*(.*)$/i.exec(t))) {
        modes = { V: false, N: false, P: false };
        m[1].split(',').forEach(function (it) { var id = modeFromName(it); if (id) modes[id] = true; });
        return;
      }
      var term = t.replace(/^([-*•–]|\d+[.)])\s+/, '').trim();
      if (!term) return;
      if (!curL || !curM) { stray++; return; }
      terms[curL.id][curM].push(term);
    });
    if (stray) warn.push(stray + ' ' + (stray === 1 ? 'řádek byl přeskočen' : 'řádků bylo přeskočeno') + ' – pojem musí být pod nadpisem ## obtížnosti a ### způsobu.');
    if (levels.length > MAX_LEVELS) warn.push('Obtížností je víc než ' + MAX_LEVELS + ', další se nenačtou.');
    var d = cleanSet({ title: title || 'Vložená sada', levels: levels, modes: modes || undefined, terms: terms });
    if (!setStats(d).total) warn.push('V textu se nenašel žádný pojem.');
    return { set: d, warnings: warn };
  }

  // ---------- spojení ----------
  var sbClient = null;
  function sb() {
    if (!sbClient && window.supabase && window.supabase.createClient) {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        realtime: { params: { eventsPerSecond: 20 } }
      });
    }
    return sbClient;
  }
  var EVENTS = ['state', 'hello', 'join', 'ping', 'guess'];
  function createTransport(code, onMessage, onStatus) {
    if (LOCAL) {
      var bc = new BroadcastChannel('activity-' + code);
      bc.onmessage = function (e) { onMessage(e.data.event, e.data.payload); };
      setTimeout(function () { onStatus('SUBSCRIBED'); }, 50);
      return { send: function (ev, p) { bc.postMessage({ event: ev, payload: p }); } };
    }
    var client = sb();
    if (!client) { setTimeout(function () { onStatus('ERROR'); }, 50); return { send: function () {} }; }
    var ch = client.channel('activity-' + code, { config: { broadcast: { self: false, ack: false } } });
    EVENTS.forEach(function (ev) { ch.on('broadcast', { event: ev }, function (msg) { onMessage(ev, msg.payload); }); });
    var status = 'CONNECTING';
    ch.subscribe(function (s) { status = s; onStatus(s); });
    return { send: function (ev, p) { if (status === 'SUBSCRIBED') ch.send({ type: 'broadcast', event: ev, payload: p }); } };
  }
  function rpc(name, args) {
    var c = sb();
    if (!c) return Promise.reject(new Error('Knihovna pro spojení se nenačetla.'));
    return c.rpc(name, args).then(function (r) {
      if (r.error) {
        var m = String(r.error.message || r.error);
        if (m.indexOf('wrong_password') >= 0) throw new Error('Špatné heslo.');
        if (m.indexOf('password_too_short') >= 0) throw new Error('Heslo musí mít aspoň 6 znaků.');
        if (m.indexOf('not_found') >= 0) throw new Error('Sada nebyla nalezena (možná byla smazána).');
        throw new Error('Chyba spojení: ' + m);
      }
      return r.data;
    });
  }
  // Úložiště sad: na serveru (za heslem), nebo v testovacím režimu v prohlížeči.
  function remoteApi(pw) {
    return {
      list: function () { return rpc('list_sets', { p_password: pw }); },
      get: function (id) { return rpc('get_set', { p_password: pw, p_id: id }); },
      save: function (id, data) { return rpc('save_set', { p_password: pw, p_id: id || null, p_data: data }); },
      del: function (id) { return rpc('delete_set', { p_password: pw, p_id: id }); },
      changePw: function (np) { return rpc('change_teacher_password', { p_old: pw, p_new: np }).then(function () { pw = np; store(PWKEY, np, true); }); }
    };
  }
  function localApi() {
    var K = 'activity-local-sets';
    function all() {
      var a = load(K, null);
      if (!a) {
        a = {}; var d = blankSet('Ukázka (testovací režim)');
        d.levels.forEach(function (l, i) { MODES.forEach(function (m) { d.terms[l.id][m.id] = [1, 2, 3].map(function (n) { return 'test ' + l.name.toLowerCase() + ' ' + m.id + n; }); }); });
        a['local-demo'] = { data: d, updated_at: new Date().toISOString() }; store(K, a);
      }
      return a;
    }
    function ok(v) { return new Promise(function (res) { setTimeout(function () { res(v); }, 30); }); }
    return {
      list: function () { var a = all(); return ok(Object.keys(a).map(function (id) { return { id: id, title: a[id].data.title, updated_at: a[id].updated_at }; }).sort(function (x, y) { return key(x.title) < key(y.title) ? -1 : 1; })); },
      get: function (id) { var a = all(); return a[id] ? ok({ id: id, data: a[id].data, updated_at: a[id].updated_at }) : Promise.reject(new Error('Sada nebyla nalezena (možná byla smazána).')); },
      save: function (id, data) { var a = all(); id = id || ('local-' + rid(8)); var t = new Date().toISOString(); a[id] = { data: data, updated_at: t }; store(K, a); return ok({ id: id, updated_at: t }); },
      del: function (id) { var a = all(); delete a[id]; store(K, a); return ok(null); },
      changePw: function () { return Promise.reject(new Error('V testovacím režimu se heslo nepoužívá.')); }
    };
  }

  // ---------- zvuk ----------
  var audioCtx = null;
  function beep(freq, dur, vol) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.2, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* bez zvuku */ }
  }
  function endSound() { beep(660, 0.25, 0.3); setTimeout(function () { beep(440, 0.5, 0.3); }, 260); }

  // ---------- úvod ----------
  function renderLanding() {
    applyTheme(load(THEME_KEY, 'educanet'));
    document.body.className = 'landing';
    app.innerHTML =
      '<div class="landing-wrap">' +
      '<div class="kicker">Hra pro celou třídu</div>' +
      '<h1 class="title">' + TREE + 'Activity</h1>' +
      '<div class="landing-grid">' +
      '<form class="join-form" id="joinForm"><label for="codeIn" class="cl-head">Jsme skupina</label>' +
      '<span class="cl-sub">Zadejte kód z projektoru</span>' +
      '<input id="codeIn" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="KÓD">' +
      '<button class="btn primary" type="submit">Připojit</button></form>' +
      '<a class="card-link" href="?host' + (LOCAL ? '&local' : '') + '"><span class="cl-head">Jsem učitel</span><span class="cl-sub">Spustit hru na projektoru (vyžaduje heslo)</span></a>' +
      '</div></div>';
    document.getElementById('joinForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = document.getElementById('codeIn').value.toUpperCase().replace(/[^A-Z]/g, '');
      if (c.length === 4) location.href = joinUrl(c);
    });
  }

  // =====================================================================
  //  UČITEL / PROJEKTOR
  // =====================================================================
  var PWKEY = 'activity-teacher-pw';
  function hostLogin() {
    document.body.className = 'host';
    applyTheme(load(THEME_KEY, 'educanet'));
    ['fav-activity-terms', 'fav-activity-host'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* starší verze */ } });
    if (LOCAL) { startHost(localApi()); return; }
    var saved = load(PWKEY, null, true);
    function show(err, busy) {
      app.innerHTML = '<div class="login-wrap"><form class="login panel" id="loginForm">' +
        '<div class="kicker">Režim učitele</div><h1 class="title">' + TREE + 'Activity</h1>' +
        '<label class="lab" for="pwIn">Heslo učitele</label>' +
        '<input id="pwIn" type="password" autocomplete="current-password" required' + (busy ? ' disabled' : '') + '>' +
        (err ? '<div class="err" role="alert">' + esc(err) + '</div>' : '') +
        '<button class="btn primary wide" type="submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Ověřuji…' : 'Přihlásit') + '</button>' +
        '<a class="muted small-p" href="' + location.pathname + '">← Jsme skupina (připojit mobil)</a></form></div>';
      var inp = document.getElementById('pwIn'); if (inp && !busy) inp.focus();
      document.getElementById('loginForm').addEventListener('submit', function (e) { e.preventDefault(); attempt(document.getElementById('pwIn').value); });
    }
    function attempt(pw) {
      show('', true);
      var api = remoteApi(pw);
      api.list().then(function (list) {
        store(PWKEY, pw, true);
        startHost(api, list);
      }).catch(function (err) {
        try { sessionStorage.removeItem(PWKEY); } catch (e) { /* ignore */ }
        show(err.message, false);
      });
    }
    if (saved) attempt(saved); else show('', false);
  }

  function startHost(api, initialList) {
    document.body.className = 'host';
    var HKEY = 'activity-host' + (LOCAL ? '-local' : '');
    var S = load(HKEY, null);
    if (!S || S.v !== 2) {
      S = {
        v: 2, code: genCode(), phase: 'setup',
        settings: { groups: 4, rounds: 3, turnSec: 60, stealSec: 10 },
        studentsText: '', teams: [], turnIndex: 0, cur: null, used: [], devices: {}, setId: null, game: null
      };
    }
    var theme = applyTheme(load(THEME_KEY, 'educanet'));
    var view = 'main';          // 'main' = příprava/hra, 'sets' = správa sad
    var setsList = initialList || null;
    var curSet = null;          // {id, data} vybraná sada (včetně pojmů – jen v paměti)
    var gameTerms = null;       // pojmy rozehrané hry
    var setsMsg = '';
    var ed = null;              // editor: {id, data, dirty}
    var seen = {}, connStatus = 'CONNECTING', diceTimer = null, confirmArm = null;

    function save() { store(HKEY, S); }
    function team(id) { for (var i = 0; i < S.teams.length; i++) if (S.teams[i].id === id) return S.teams[i]; return null; }
    function totalTurns() { return S.settings.rounds * S.teams.length; }
    function roundNo() { return S.teams.length ? Math.floor(S.turnIndex / S.teams.length) + 1 : 1; }
    function G() { return S.game || (curSet ? metaOf(curSet.data) : { title: 'Activity', levels: [], modes: { V: true, N: true, P: true } }); }
    function metaOf(d) { return { title: d.title, levels: clone(d.levels), modes: clone(d.modes) }; }
    function levelById(id) { var ls = G().levels; for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return ls[i]; return null; }
    function levelIndex(id) { var ls = G().levels; for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return i; return 0; }
    function timerLeft() {
      var c = S.cur; if (!c || !c.timer) return S.settings.turnSec * 1000;
      return c.timer.running ? Math.max(0, c.timer.endsAt - Date.now()) : c.timer.left;
    }
    function stealLeft() { var c = S.cur; return c && c.stealEndsAt ? Math.max(0, c.stealEndsAt - Date.now()) : 0; }
    function isConnected(tid) { return S.devices[tid] && seen[tid] && Date.now() - seen[tid] < 25000; }

    // --- načtení sad ---
    function refreshList() {
      return api.list().then(function (l) { setsList = l || []; return setsList; });
    }
    function selectSet(id) {
      if (!id) { curSet = null; S.setId = null; save(); render(); return Promise.resolve(); }
      setsMsg = 'Načítám sadu…'; render();
      return api.get(id).then(function (r) {
        curSet = { id: r.id, data: cleanSet(r.data) }; S.setId = r.id; setsMsg = ''; save(); render();
      }).catch(function (err) { setsMsg = err.message; curSet = null; S.setId = null; save(); render(); });
    }
    function boot() {
      (setsList ? Promise.resolve(setsList) : refreshList()).then(function (list) {
        var want = S.setId && list.some(function (s) { return s.id === S.setId; }) ? S.setId : (list[0] && list[0].id);
        if (!want) { render(); return; }
        return api.get(want).then(function (r) {
          curSet = { id: r.id, data: cleanSet(r.data) };
          if (S.setId !== r.id && GAME_PHASES.indexOf(S.phase) >= 0) { toast('Sada rozehrané hry už neexistuje.'); }
          S.setId = r.id; save();
          if (GAME_PHASES.indexOf(S.phase) >= 0 || S.phase === 'lobby' || S.phase === 'end') gameTerms = clone(curSet.data.terms);
          render();
        });
      }).catch(function (err) { setsMsg = err.message; render(); });
    }

    // --- stav pro mobily ---
    function publicState() {
      var c = S.cur, g = G();
      var pub = {
        code: S.code, phase: S.phase, turn: S.turnIndex, round: roundNo(), rounds: S.settings.rounds, theme: theme,
        game: { title: g.title, levels: g.levels.map(function (l, i) { return { id: l.id, name: l.name, pts: l.pts, ci: i }; }) },
        teams: S.teams.map(function (t) { return { id: t.id, name: t.name, score: t.score }; }),
        devices: S.devices, timerLeft: timerLeft(), timerRunning: !!(c && c.timer && c.timer.running),
        stealLeft: stealLeft(), cur: null, secret: null, reveal: null
      };
      if (c && GAME_PHASES.indexOf(S.phase) >= 0) {
        pub.cur = { teamId: c.teamId, player: c.player, level: c.level, mode: S.phase === 'dice' ? null : c.mode,
          guessed: Object.keys(c.guesses || {}), result: c.result };
        if (ACTIVE_PHASES.indexOf(S.phase) >= 0) pub.secret = { teamId: c.teamId, term: c.term };
        if (S.phase === 'review' || S.phase === 'result') pub.reveal = c.term;
      }
      return pub;
    }
    var transport = createTransport(S.code, onMessage, function (s) { connStatus = s; if (s === 'SUBSCRIBED') broadcast(); updateConn(); });
    function broadcast() { transport.send('state', publicState()); }
    function commit() { save(); broadcast(); render(); }

    function onMessage(ev, p) {
      if (!p) return;
      if (ev === 'hello') { broadcast(); return; }
      if (ev === 'join') {
        if (!team(p.teamId)) return;
        S.devices[p.teamId] = p.deviceId; seen[p.teamId] = Date.now();
        save(); broadcast(); renderBoardOnly(); return;
      }
      if (ev === 'ping') { if (S.devices[p.teamId] === p.deviceId) seen[p.teamId] = Date.now(); return; }
      if (ev === 'guess') {
        var c = S.cur;
        if (S.phase !== 'steal' || !c || p.turn !== S.turnIndex || p.teamId === c.teamId) return;
        if (S.devices[p.teamId] !== p.deviceId || !team(p.teamId)) return;
        var text = String(p.text || '').trim().slice(0, 80);
        if (!text) return;
        seen[p.teamId] = Date.now();
        c.guesses[p.teamId] = { text: text, ok: false };
        var others = S.teams.filter(function (t) { return t.id !== c.teamId && S.devices[t.id]; });
        if (others.length && others.every(function (t) { return c.guesses[t.id]; })) { S.phase = 'review'; c.stealEndsAt = null; }
        commit();
      }
    }

    // --- pojmy: během hry se nikdy neopakují ---
    function usedList() { if (!Array.isArray(S.used)) S.used = []; return S.used; }
    function pool(level, mode) { return G().modes[mode] && gameTerms && gameTerms[level] ? (gameTerms[level][mode] || []) : []; }
    function avail(level, mode) { var u = usedList(); return pool(level, mode).filter(function (t) { return u.indexOf(key(t)) < 0; }); }
    function remaining(level) {
      var s = {}; MODES.forEach(function (m) { avail(level, m.id).forEach(function (t) { s[key(t)] = 1; }); });
      return Object.keys(s).length;
    }
    function validModes(level) { return MODES.filter(function (m) { return avail(level, m.id).length > 0; }).map(function (m) { return m.id; }); }
    function drawTerm(level, mode) {
      var a = avail(level, mode); if (!a.length) return null;
      var t = pick(a); usedList().push(key(t)); return t;
    }

    // --- tahy ---
    function setupTurn() {
      var t = S.teams[S.turnIndex % S.teams.length];
      var player = t.members.length ? t.members[t.nextIdx % t.members.length] : '';
      S.cur = { teamId: t.id, player: player, level: null, mode: null, term: null, guesses: {}, result: null, timer: null, stealEndsAt: null };
      S.phase = 'choose';
    }
    function chooseLevel(lid) {
      var modes = validModes(lid);
      if (!modes.length) { toast('Pojmy obtížnosti „' + levelById(lid).name + '“ už došly. Zvolte jinou.'); return; }
      var c = S.cur;
      c.level = lid; c.mode = pick(modes); c.term = drawTerm(lid, c.mode);
      c.timer = { running: false, left: S.settings.turnSec * 1000, endsAt: 0 };
      if (MODES.filter(function (m) { return G().modes[m.id]; }).length < 2) { S.phase = 'ready'; commit(); return; }
      S.phase = 'dice'; save(); broadcast(); render();
      runDice(c.mode);
    }
    function runDice(finalMode) {
      clearTimeout(diceTimer);
      var order = MODES.filter(function (m) { return G().modes[m.id]; }).map(function (m) { return m.id; });
      var seq = [], delays = [70, 70, 80, 90, 100, 120, 140, 170, 210, 260, 320];
      var idx = Math.floor(Math.random() * order.length);
      for (var i = 0; i < delays.length; i++) { seq.push(order[idx % order.length]); idx++; }
      while (seq[seq.length - 1] !== finalMode) { seq.push(order[idx % order.length]); idx++; delays.push(360); }
      var step = 0;
      (function next() {
        app.querySelectorAll('.dice-tile').forEach(function (el) { el.classList.toggle('lit', el.getAttribute('data-mode') === seq[step]); });
        beep(900, 0.04, 0.08);
        step++;
        if (step < seq.length) diceTimer = setTimeout(next, delays[step - 1] || 300);
        else diceTimer = setTimeout(function () { if (S.phase === 'dice') { S.phase = 'ready'; commit(); beep(1200, 0.15, 0.15); } }, 650);
      })();
    }
    function startTimer() {
      var c = S.cur, left = c.timer ? c.timer.left : S.settings.turnSec * 1000;
      c.timer = { running: true, endsAt: Date.now() + left, left: left };
      S.phase = 'running'; commit();
    }
    function pauseTimer() { var c = S.cur; c.timer.left = timerLeft(); c.timer.running = false; S.phase = 'paused'; commit(); }
    function stopTimer() { var c = S.cur; if (c && c.timer) { c.timer.left = timerLeft(); c.timer.running = false; } }
    function markCorrect() {
      stopTimer();
      var c = S.cur, lv = levelById(c.level), t = team(c.teamId), pts = lv ? lv.pts : 1;
      t.score += pts; c.result = { type: 'correct', pts: pts };
      S.phase = 'result'; commit();
      beep(880, 0.12, 0.2); setTimeout(function () { beep(1320, 0.25, 0.2); }, 130);
    }
    function markWrong() {
      stopTimer();
      var c = S.cur; c.guesses = {}; c.stealEndsAt = Date.now() + S.settings.stealSec * 1000;
      S.phase = 'steal'; commit();
    }
    function confirmSteal() {
      var c = S.cur, winners = [];
      Object.keys(c.guesses).forEach(function (tid) { if (c.guesses[tid].ok && team(tid)) { team(tid).score += 1; winners.push(tid); } });
      c.result = { type: 'steal', winners: winners }; S.phase = 'result'; commit();
    }
    function nextTurn() {
      var t = team(S.cur.teamId); if (t) t.nextIdx++;
      S.turnIndex++;
      if (S.turnIndex >= totalTurns()) { S.phase = 'end'; S.cur = null; commit(); return; }
      setupTurn(); commit();
    }

    // --- tick ---
    var lastSec = null;
    setInterval(function () {
      if (S.phase === 'running') {
        var left = timerLeft(), sNow = secs(left);
        if (sNow !== lastSec && sNow <= 5 && sNow > 0) beep(1000, 0.06, 0.12);
        lastSec = sNow;
        if (left <= 0) { S.cur.timer.running = false; S.cur.timer.left = 0; S.phase = 'timeup'; endSound(); commit(); return; }
      }
      if (S.phase === 'steal' && stealLeft() <= 0) { S.phase = 'review'; S.cur.stealEndsAt = null; endSound(); commit(); return; }
      updateLive();
    }, 200);
    setInterval(function () { broadcast(); renderBoardOnly(); }, 3000);

    // --- vykreslení: společné ---
    function lvClass(lid) { return 'lv-c' + levelIndex(lid); }
    function levelChip(lid) {
      var lv = levelById(lid); if (!lv) return '';
      return '<span class="chip ' + lvClass(lid) + '">' + esc(lv.name) + ' · ' + esc(ptsLabel(lv.pts)) + '</span>';
    }
    function modeBlock(mid, size) {
      var m = modeById(mid); if (!m) return '';
      return '<div class="mode-big mode-' + m.id + (size ? ' ' + size : '') + '"><span class="mode-ic">' + ICONS[m.id] + '</span><span>' + esc(m.name) + '</span></div>';
    }
    function scoreboard() {
      var active = S.cur && GAME_PHASES.indexOf(S.phase) >= 0 ? S.cur.teamId : null;
      return '<div class="board-title">Skóre</div>' + S.teams.map(function (t) {
        var conn = isConnected(t.id);
        return '<div class="team-row' + (t.id === active ? ' active' : '') + '">' +
          '<span class="dot ' + (conn ? 'on' : (S.devices[t.id] ? 'idle' : 'off')) + '" title="' + (conn ? 'mobil připojen' : 'mobil nepřipojen') + '"></span>' +
          '<span class="tname">' + esc(t.name) + '</span>' +
          '<span class="adj"><button class="mini" data-act="adj" data-team="' + t.id + '" data-d="-1" aria-label="Odebrat bod: ' + esc(t.name) + '">−1</button>' +
          '<button class="mini" data-act="adj" data-team="' + t.id + '" data-d="1" aria-label="Přidat bod: ' + esc(t.name) + '">+1</button></span>' +
          '<span class="score">' + t.score + '</span></div>';
      }).join('');
    }
    function topbar() {
      var inGame = GAME_PHASES.indexOf(S.phase) >= 0;
      return '<header class="topbar"><div class="brand">' + TREE + esc(G().title) + '</div>' +
        '<div class="tb-mid">' + (inGame ? 'Kolo <b>' + Math.min(roundNo(), S.settings.rounds) + '</b> / ' + S.settings.rounds : '') + '</div>' +
        '<div class="tb-right"><span class="roomcode" title="Kód pro připojení mobilů">Kód: <b>' + S.code + '</b></span>' +
        '<span class="conn" id="connInd"></span>' +
        (inGame ? '<button class="btn ghost small" data-act="endGame" data-confirm="1">Ukončit hru</button>' : '') +
        '</div></header>';
    }
    function render() {
      if (S.phase !== 'dice') clearTimeout(diceTimer);
      var html;
      if (view === 'sets') html = renderSets();
      else if (S.phase === 'setup') html = renderSetup();
      else if (S.phase === 'lobby') html = renderLobby();
      else if (S.phase === 'end') html = renderEnd();
      else if (!gameTerms) html = '<div class="p-center"><div class="spinner"></div><p>Načítám sadu pojmů…</p>' + (setsMsg ? '<p class="err">' + esc(setsMsg) + '</p>' : '') + '</div>';
      else html = topbar() + '<div class="game"><main class="stage">' + renderStage() + '</main><aside class="board" id="board">' + scoreboard() + '</aside></div>';
      app.innerHTML = html;
      if (S.phase === 'lobby' && view === 'main') drawQr();
      updateLive(); updateConn(); updateEdStatus();
    }
    function renderBoardOnly() {
      var b = document.getElementById('board'); if (b) b.innerHTML = scoreboard();
      var l = document.getElementById('lobbyTeams'); if (l) l.innerHTML = lobbyTeams();
    }
    function updateConn() {
      var el = document.getElementById('connInd'); if (!el) return;
      var ok = connStatus === 'SUBSCRIBED';
      el.className = 'conn ' + (ok ? 'ok' : 'bad');
      el.textContent = ok ? (LOCAL ? 'lokální test' : 'online') : (connStatus === 'CONNECTING' ? 'připojuji…' : 'bez spojení');
    }
    function updateLive() {
      var t = document.getElementById('bigTimer');
      if (t) {
        var left = timerLeft(); t.textContent = fmt(left); t.classList.toggle('warn', secs(left) <= 10);
        var bar = document.getElementById('timerBar'); if (bar) bar.style.width = (100 * left / (S.settings.turnSec * 1000)) + '%';
      }
      var st = document.getElementById('stealTimer'); if (st) st.textContent = fmt(stealLeft());
    }

    // --- příprava ---
    function parseStudents() { return S.studentsText.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean); }
    function numField(label, k, val, min, max) {
      return '<label class="num"><span>' + label + '</span><input type="number" min="' + min + '" max="' + max + '" value="' + val + '" data-bind="setting" data-key="' + k + '"></label>';
    }
    function setSummary(d) {
      var st = setStats(d);
      return '<b>' + st.total + '</b> ' + (st.total === 1 ? 'pojem' : (st.total >= 2 && st.total <= 4 ? 'pojmy' : 'pojmů')) + ' · ' +
        d.levels.map(function (l, i) { return '<span class="chip lv-c' + i + '">' + esc(l.name) + ' ' + l.pts + ' b. · ' + st.per[l.id] + '</span>'; }).join(' ') +
        ' · ' + MODES.filter(function (m) { return d.modes[m.id]; }).map(function (m) { return m.name.toLowerCase(); }).join(', ');
    }
    function renderSetup() {
      var st = S.settings, names = parseStudents();
      var teamsHtml = S.teams.length ? S.teams.map(function (t, i) {
        return '<div class="tcard" data-drop="' + t.id + '"><input class="tname-in" data-bind="teamName" data-team="' + t.id + '" value="' + esc(t.name) + '" aria-label="Název skupiny ' + (i + 1) + '">' +
          '<div class="members">' + (t.members.length ? t.members.map(function (m, j) {
            return '<button class="member" draggable="true" data-act="move" data-team="' + t.id + '" data-idx="' + j + '" title="Přetáhněte do jiné skupiny (kliknutím přesunete do další)">' + esc(m) + '</button>';
          }).join('') : '<span class="muted">bez členů</span>') + '</div></div>';
      }).join('') : '<div class="empty">Vložte jména žáků, zvolte počet skupin a klikněte na <b>Rozlosovat skupiny</b>.</div>';
      var opts = (setsList || []).map(function (s) { return '<option value="' + esc(s.id) + '"' + (curSet && curSet.id === s.id ? ' selected' : '') + '>' + esc(s.title) + '</option>'; }).join('');
      var ready = S.teams.length && curSet && setStats(curSet.data).total > 0;
      return '<div class="setup">' +
        '<header class="setup-head"><div><div class="kicker">Příprava hry</div><h1 class="title">' + TREE + 'Activity</h1></div>' +
        '<div class="tb-right"><span class="roomcode">Kód místnosti: <b>' + S.code + '</b></span><span class="conn" id="connInd"></span>' +
        '<label class="theme-pick"><span class="muted">Barvy</span><select data-bind="theme" aria-label="Barevné téma">' +
        THEMES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === theme ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label>' +
        (LOCAL ? '' : '<button class="btn ghost small" data-act="logout">Odhlásit</button>') + '</div></header>' +
        '<section class="panel set-panel"><div class="set-row"><h2>1. Sada pojmů</h2>' +
        (setsList && setsList.length ? '<select class="set-select" data-bind="setPick" aria-label="Sada pojmů">' + opts + '</select>' : '<span class="muted">Zatím nemáte žádnou sadu.</span>') +
        '<button class="btn ghost small" data-act="openSets">Upravit sady…</button></div>' +
        '<div class="set-sum">' + (setsMsg ? '<span class="err">' + esc(setsMsg) + '</span>' : (curSet ? setSummary(curSet.data) : (setsList ? 'Vyberte nebo vytvořte sadu.' : 'Načítám sady…'))) + '</div></section>' +
        '<div class="setup-grid">' +
        '<section class="panel"><h2>2. Žáci</h2>' +
        '<label class="lab" for="studentsIn">Jeden žák na řádek <span class="muted" id="studentCount">(' + names.length + ')</span></label>' +
        '<textarea id="studentsIn" rows="11" data-bind="students" placeholder="Jana Nováková&#10;Petr Svoboda&#10;…">' + esc(S.studentsText) + '</textarea>' +
        '<div class="settings">' + numField('Počet skupin', 'groups', st.groups, 2, 8) + numField('Počet kol', 'rounds', st.rounds, 1, 10) +
        numField('Čas na tah (s)', 'turnSec', st.turnSec, 15, 180) + numField('Čas na krádež (s)', 'stealSec', st.stealSec, 5, 60) + '</div>' +
        '<button class="btn primary wide" data-act="draw">Rozlosovat skupiny</button></section>' +
        '<section class="panel"><h2>3. Skupiny</h2><p class="muted small-p">Názvy skupin přepíšete kliknutím. Jména žáků přetáhněte myší do jiné skupiny (nebo kliknutím přesunete do další).</p>' +
        '<div class="tcards">' + teamsHtml + '</div></section></div>' +
        '<div class="setup-foot">' + (ready ? '' : '<span class="muted">' + (!curSet ? 'Vyberte sadu pojmů.' : (!S.teams.length ? 'Rozlosujte skupiny.' : 'Sada nemá žádné pojmy.')) + '</span>') +
        '<button class="btn primary big" data-act="toLobby"' + (ready ? '' : ' disabled') + '>Pokračovat: připojení mobilů →</button></div></div>';
    }
    function drawTeams() {
      var names = shuffle(parseStudents()), g = Math.max(2, Math.min(8, parseInt(S.settings.groups, 10) || 4)), old = S.teams, teams = [];
      for (var i = 0; i < g; i++) teams.push({ id: 't' + (i + 1) + rid(3), name: (old[i] && old[i].name) || ('Skupina ' + (i + 1)), members: [], score: 0, nextIdx: 0 });
      names.forEach(function (n, i) { teams[i % g].members.push(n); });
      S.teams = teams; S.devices = {};
    }

    // --- správa sad ---
    function openEditor(id) {
      if (!id) { ed = null; render(); return Promise.resolve(); }
      setsMsg = 'Načítám…'; render();
      return api.get(id).then(function (r) { ed = { id: r.id, data: cleanSet(r.data), dirty: false }; setsMsg = ''; render(); })
        .catch(function (err) { setsMsg = err.message; render(); });
    }
    function saveEditor() {
      if (!ed) return Promise.resolve();
      ed.data = cleanSet(ed.data);
      setsMsg = 'Ukládám…'; updateEdStatus();
      return api.save(ed.id, ed.data).then(function (r) {
        ed.id = r.id; ed.dirty = false; setsMsg = 'Uloženo ✓';
        if (curSet && curSet.id === r.id) curSet = { id: r.id, data: clone(ed.data) };
        return refreshList();
      }).then(function () { render(); })
        .catch(function (err) { setsMsg = 'Neuloženo: ' + err.message; updateEdStatus(); throw err; });
    }
    function updateEdStatus() {
      var el = document.getElementById('edStatus'); if (!el) return;
      el.textContent = ed && ed.dirty && setsMsg.indexOf('Ukládám') < 0 ? 'Neuložené změny' : setsMsg;
      el.className = 'ed-status' + (ed && ed.dirty ? ' dirty' : '');
    }
    function importSets(sets) {
      var chain = Promise.resolve(), last = null;
      sets.forEach(function (d) { chain = chain.then(function () { return api.save(null, d).then(function (r) { last = r.id; }); }); });
      return chain.then(refreshList).then(function () { return openEditor(last); });
    }
    function renderSets() {
      var list = (setsList || []).map(function (s) {
        return '<button class="set-item' + (ed && ed.id === s.id ? ' on' : '') + '" data-act="edOpen" data-id="' + esc(s.id) + '">' + esc(s.title) + '</button>';
      }).join('') || '<div class="muted small-p">Zatím žádná sada.</div>';
      var body;
      if (!ed) body = '<div class="empty">Vyberte sadu vlevo, vytvořte novou, nebo vložte sadu jako text (třeba vygenerovanou pomocí AI).</div>';
      else {
        var d = ed.data, st = setStats(d);
        body = '<div class="ed-head"><input class="ed-title" data-ed="title" value="' + esc(d.title) + '" aria-label="Název sady (zobrazí se na projektoru)">' +
          '<span class="muted">' + st.total + ' pojmů ve hře</span></div>' +
          '<div class="ed-config"><div class="ed-box"><h3>Obtížnosti a body</h3>' +
          d.levels.map(function (l, i) {
            return '<div class="lv-row"><span class="swatch lv-c' + i + '"></span><input data-ed="lvName" data-i="' + i + '" value="' + esc(l.name) + '" aria-label="Název obtížnosti ' + (i + 1) + '">' +
              '<input type="number" min="0" max="99" data-ed="lvPts" data-i="' + i + '" value="' + l.pts + '" aria-label="Body za obtížnost ' + (i + 1) + '"><span class="muted">b.</span>' +
              (d.levels.length > 1 ? '<button class="mini" data-act="lvDel" data-i="' + i + '" aria-label="Odebrat obtížnost ' + esc(l.name) + '">✕</button>' : '') + '</div>';
          }).join('') +
          (d.levels.length < MAX_LEVELS ? '<button class="btn ghost small" data-act="lvAdd">+ Přidat obtížnost</button>' : '') + '</div>' +
          '<div class="ed-box"><h3>Způsoby ve hře</h3>' + MODES.map(function (m) {
            return '<label class="mode-check mode-' + m.id + '"><input type="checkbox" data-ed="mode" data-m="' + m.id + '"' + (d.modes[m.id] ? ' checked' : '') + '>' +
              '<span class="mode-ic">' + ICONS[m.id] + '</span>' + esc(m.name) + '</label>';
          }).join('') + '<p class="muted small-p">Vypnutý způsob se nelosuje, jeho pojmy zůstanou uložené.</p></div></div>' +
          '<div class="ed-grid" style="grid-template-columns:auto repeat(' + MODES.length + ',minmax(0,1fr))"><div></div>' +
          MODES.map(function (m) { return '<div class="ed-colhead mode-' + m.id + (d.modes[m.id] ? '' : ' off') + '"><span class="mode-ic">' + ICONS[m.id] + '</span>' + esc(m.name) + '</div>'; }).join('') +
          d.levels.map(function (l, i) {
            return '<div class="ed-rowhead lv-c' + i + '">' + esc(l.name) + '<small>' + ptsLabel(l.pts) + '</small></div>' +
              MODES.map(function (m) {
                var list = d.terms[l.id][m.id] || [];
                return '<label class="ed-cell' + (d.modes[m.id] ? '' : ' off') + '"><span class="sr-only">' + esc(l.name) + ' – ' + esc(m.name) + '</span>' +
                  '<textarea rows="7" data-ed="terms" data-l="' + l.id + '" data-m="' + m.id + '" placeholder="jeden pojem na řádek">' + esc(list.join('\n')) + '</textarea>' +
                  '<span class="cnt">' + list.length + '</span></label>';
              }).join('');
          }).join('') + '</div>' +
          '<div class="ed-actions"><button class="btn primary" data-act="edSave">Uložit (Ctrl+S)</button><span class="ed-status" id="edStatus"></span>' +
          '<span class="spacer"></span><button class="btn ghost small" data-act="edExport">Exportovat (.txt)</button>' +
          '<button class="btn ghost small" data-act="edCopy">Kopírovat sadu</button>' +
          '<button class="btn ghost small danger" data-act="edDelete" data-confirm="1">Smazat sadu</button></div>' +
          (LOCAL ? '' : '<div class="pw-change"><label class="lab" for="newPw">Změnit heslo učitele</label><div class="pw-row">' +
            '<input id="newPw" type="password" autocomplete="new-password" placeholder="nové heslo (aspoň 6 znaků)">' +
            '<button class="btn ghost small" data-act="changePw">Změnit</button></div></div>');
      }
      return '<div class="sets-wrap"><header class="setup-head"><div><div class="kicker">Neukazujte při promítání</div><h1 class="title">Sady pojmů</h1></div>' +
        '<div class="tb-right"><button class="btn ghost" data-act="closeSets">← Zpět k přípravě</button></div></header>' +
        '<div class="sets-layout"><aside class="panel sets-side"><div class="set-list">' + list + '</div>' +
        '<button class="btn primary small wide" data-act="edNew">+ Nová sada</button>' +
        '<button class="btn ghost small wide" data-act="pasteOpen">Vložit jako text…</button>' +
        '<label class="btn ghost small wide filebtn">Importovat soubor…<input type="file" id="importFile" multiple accept=".txt,.json,text/plain,application/json"></label>' +
        (setsMsg && !ed ? '<div class="err small-p">' + esc(setsMsg) + '</div>' : '') + '</aside>' +
        '<section class="panel sets-main">' + body + '</section></div></div>';
    }
    function pasteDialog() {
      var dlg = document.createElement('div'); dlg.className = 'overlay';
      dlg.innerHTML = '<div class="dialog panel" role="dialog" aria-modal="true" aria-labelledby="pasteTitle"><h2 id="pasteTitle">Vložit sadu jako text</h2>' +
        '<p class="muted small-p">Formát: <code># Název</code>, <code>## Obtížnost</code>, <code>### Vysvětli / Nakresli / Předveď</code> a pod tím pojmy, každý na nový řádek. Návod a prompt pro AI jsou v README.</p>' +
        '<textarea id="pasteIn" rows="14" placeholder="# Název sady&#10;## Lehká&#10;### Vysvětli&#10;pojem&#10;…"></textarea><div class="err" id="pasteErr"></div>' +
        '<div class="ed-actions"><button class="btn primary" id="pasteNew">Uložit jako novou sadu</button>' +
        (ed ? '<button class="btn ghost" id="pasteReplace">Nahradit otevřenou sadu</button>' : '') +
        '<span class="spacer"></span><button class="btn ghost" id="pasteCancel">Zrušit</button></div></div>';
      document.body.appendChild(dlg);
      var ta = dlg.querySelector('#pasteIn'); ta.focus();
      function close() { dlg.remove(); }
      function parse() {
        var r = parseSetText(ta.value);
        if (!r.set || !setStats(r.set).total) { dlg.querySelector('#pasteErr').textContent = r.warnings.join(' ') || 'Nic k načtení.'; return null; }
        if (r.warnings.length) toast(r.warnings.join(' '));
        return r.set;
      }
      dlg.querySelector('#pasteCancel').onclick = close;
      dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
      dlg.querySelector('#pasteNew').onclick = function () { var d = parse(); if (!d) return; close(); importSets([d]).then(function () { toast('Sada uložena.'); }).catch(function (err) { toast(err.message); }); };
      var rp = dlg.querySelector('#pasteReplace');
      if (rp) rp.onclick = function () { var d = parse(); if (!d) return; close(); ed.data = d; ed.dirty = true; render(); updateEdStatus(); };
    }

    // --- lobby, hra, konec ---
    function lobbyTeams() {
      return S.teams.map(function (t) {
        var conn = isConnected(t.id);
        return '<div class="lt ' + (conn ? 'on' : '') + '"><span class="dot ' + (conn ? 'on' : 'off') + '"></span><span class="lt-name">' + esc(t.name) + '</span>' +
          '<span class="lt-st">' + (conn ? 'připojeno' : 'čeká na mobil') + '</span></div>';
      }).join('');
    }
    function renderLobby() {
      return '<div class="lobby">' +
        '<div class="lobby-left"><div class="kicker">' + esc(G().title) + ' · připojte jeden mobil za skupinu</div>' +
        '<div class="qr" id="qr" role="img" aria-label="QR kód pro připojení"></div>' +
        '<div class="join-hint">nebo otevřete <b>' + esc(joinUrl(S.code).replace(/^https?:\/\//, '').replace(/\?.*$/, '')) + '</b> a zadejte kód</div>' +
        '<div class="code-xl">' + S.code + '</div></div>' +
        '<div class="lobby-right"><h2>Skupiny</h2><div class="lobby-teams" id="lobbyTeams">' + lobbyTeams() + '</div>' +
        '<div class="lobby-actions"><button class="btn ghost" data-act="toSetup">← Zpět k přípravě</button>' +
        '<button class="btn primary big" data-act="start">Začít hru</button></div>' +
        '<p class="muted small-p">Hra jde spustit, i když nejsou připojené všechny mobily. Skupina bez mobilu nemůže krást a pojem jí ukážete podržením tlačítka na projektoru.</p>' +
        '<div class="conn-line">Spojení: <span class="conn" id="connInd"></span></div></div></div>';
    }
    function drawQr() {
      var el = document.getElementById('qr'); if (!el || !window.qrcode) return;
      var q = window.qrcode(0, 'M'); q.addData(joinUrl(S.code)); q.make();
      el.innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    }
    function renderStage() {
      var c = S.cur, t = c ? team(c.teamId) : null, g = G();
      if (!c || !t) return '';
      var head = '<div class="turn-head"><div class="kicker">Na tahu</div><div class="turn-team">' + esc(t.name) + '</div>' +
        (c.player ? '<div class="turn-player">Mobil drží: <b>' + esc(c.player) + '</b></div>' : '') + '</div>';
      var noPhone = !isConnected(t.id);
      if (S.phase === 'choose') {
        return head + '<div class="prompt">Jakou obtížnost si skupina vybrala?</div>' +
          '<div class="levels" style="grid-template-columns:repeat(' + g.levels.length + ',minmax(0,1fr))">' + g.levels.map(function (lv, i) {
            var left = remaining(lv.id);
            return '<button class="level-btn lv-c' + i + '" data-act="level" data-level="' + esc(lv.id) + '"' + (left ? '' : ' disabled') + '>' +
              '<span class="lb-name">' + esc(lv.name) + '</span><span class="lb-pts">' + esc(ptsLabel(lv.pts)) + '</span>' +
              '<span class="lb-left">' + (left ? 'zbývá ' + left : 'pojmy došly') + '</span></button>';
          }).join('') + '</div>';
      }
      if (S.phase === 'dice') {
        var ms = MODES.filter(function (m) { return g.modes[m.id]; });
        return head + '<div class="prompt">' + levelChip(c.level) + ' Losuji způsob…</div>' +
          '<div class="dice" style="grid-template-columns:repeat(' + ms.length + ',minmax(0,1fr))">' + ms.map(function (m) {
            return '<div class="dice-tile mode-' + m.id + '" data-mode="' + m.id + '"><span class="mode-ic">' + ICONS[m.id] + '</span><span>' + esc(m.name) + '</span></div>';
          }).join('') + '</div>';
      }
      var peek = '<button class="btn ghost small peek" data-hold="1"><span class="peek-label">Podržet = ukázat pojem zde</span><span class="peek-term">' + esc(c.term) + '</span></button>';
      if (S.phase === 'ready') {
        return head + '<div class="ready-row">' + levelChip(c.level) + modeBlock(c.mode, 'xl') + '</div>' +
          '<div class="mode-rule">' + esc(modeById(c.mode).rule) + '</div>' +
          '<div class="hint">' + (noPhone ? '<span class="err">Mobil skupiny není připojený.</span>' : 'Pojem je na mobilu skupiny.') + '</div>' +
          '<button class="btn primary huge" data-act="startTimer">Spustit stopky · ' + S.settings.turnSec + ' s</button>' +
          '<div class="sub-actions">' + peek + '<button class="btn ghost small" data-act="reterm">Jiný pojem</button>' +
          '<button class="btn ghost small" data-act="relevel">Změnit obtížnost</button></div>';
      }
      if (S.phase === 'running' || S.phase === 'paused' || S.phase === 'timeup') {
        return '<div class="run-top"><div class="turn-team mid">' + esc(t.name) + '</div>' + levelChip(c.level) + modeBlock(c.mode) + '</div>' +
          '<div class="timer-wrap"><div class="big-timer" id="bigTimer"></div><div class="timer-track"><div class="timer-bar" id="timerBar"></div></div>' +
          (S.phase === 'timeup' ? '<div class="timeup">Čas vypršel!</div>' : (S.phase === 'paused' ? '<div class="timeup paused">Pozastaveno</div>' : '')) + '</div>' +
          '<div class="judge"><button class="btn ok huge" data-act="correct">Uhodli ✓</button><button class="btn bad huge" data-act="wrong">Neuhodli ✗</button></div>' +
          '<div class="sub-actions">' + (S.phase === 'running' ? '<button class="btn ghost small" data-act="pause">Pozastavit</button>' :
            (S.phase === 'paused' ? '<button class="btn ghost small" data-act="resume">Pokračovat</button>' : '')) + peek +
          '<span class="muted">Porušení pravidla = Neuhodli</span></div>';
      }
      if (S.phase === 'steal') {
        var others = S.teams.filter(function (x) { return x.id !== c.teamId; });
        return '<div class="steal-head"><div class="kicker">' + esc(t.name) + ' · neuhodnuto</div><div class="steal-title">Krádež!</div>' +
          '<div class="prompt">Ostatní skupiny píšou tip do mobilu</div></div><div class="steal-timer" id="stealTimer"></div>' +
          '<div class="steal-list">' + others.map(function (x) {
            var done = !!c.guesses[x.id];
            return '<div class="sl ' + (done ? 'done' : '') + '"><span>' + esc(x.name) + '</span><span>' + (done ? 'tip odeslán ✓' : (S.devices[x.id] ? 'píše…' : 'bez mobilu')) + '</span></div>';
          }).join('') + '</div><button class="btn ghost" data-act="endSteal">Ukončit krádež</button>';
      }
      if (S.phase === 'review') {
        var ids = Object.keys(c.guesses);
        return '<div class="reveal"><div class="kicker">Pojem byl</div><div class="reveal-term">' + esc(c.term) + '</div>' + modeBlock(c.mode) + '</div>' +
          '<div class="prompt">Klikněte na správné tipy (+1 bod)</div>' +
          (ids.length ? '<div class="tips">' + ids.map(function (tid) {
            var gs = c.guesses[tid], tm = team(tid);
            return '<button class="tip ' + (gs.ok ? 'ok' : '') + '" data-act="toggleTip" data-team="' + tid + '" aria-pressed="' + (gs.ok ? 'true' : 'false') + '">' +
              '<span class="tip-team">' + esc(tm ? tm.name : '?') + '</span><span class="tip-text">' + esc(gs.text) + '</span><span class="tip-mark">' + (gs.ok ? '✓ správně' : '') + '</span></button>';
          }).join('') + '</div>' : '<div class="empty">Nikdo neposlal tip.</div>') +
          '<button class="btn primary big" data-act="confirmSteal">Potvrdit body</button>';
      }
      if (S.phase === 'result') {
        var r = c.result || {}, msg;
        if (r.type === 'correct') msg = '<b>' + esc(t.name) + '</b> získává ' + ptsLabel(r.pts) + '!';
        else if (r.winners && r.winners.length) msg = 'Krádež se povedla: ' + r.winners.map(function (w) { return '<b>' + esc((team(w) || {}).name) + '</b>'; }).join(', ') + ' +1 bod';
        else msg = 'Tentokrát body nikdo nezískal.';
        var last = S.turnIndex + 1 >= totalTurns();
        return '<div class="reveal"><div class="kicker">Pojem byl</div><div class="reveal-term">' + esc(c.term) + '</div>' + modeBlock(c.mode) + '</div>' +
          '<div class="result-msg ' + (r.type === 'correct' || (r.winners && r.winners.length) ? 'good' : '') + '">' + msg + '</div>' +
          '<button class="btn primary huge" data-act="next">' + (last ? 'Zobrazit výsledky' : 'Další tah →') + '</button>';
      }
      return '';
    }
    function renderEnd() {
      var sorted = S.teams.slice().sort(function (a, b) { return b.score - a.score; }), rank = 0, prev = null;
      return '<div class="end"><div class="kicker">' + esc(G().title) + ' · konec hry</div><h1 class="title">' + TREE + 'Výsledky</h1><div class="ranking">' +
        sorted.map(function (t, i) {
          if (t.score !== prev) { rank = i + 1; prev = t.score; }
          return '<div class="rk rk-' + rank + '"><span class="rk-n">' + rank + '.</span><span class="rk-name">' + esc(t.name) + '</span><span class="rk-score">' + ptsLabel(t.score) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="end-actions"><button class="btn ghost" data-act="reopen">← Zpět do hry</button>' +
        '<button class="btn primary" data-act="newGame" data-confirm="1">Nová hra</button></div></div>';
    }

    // --- události ---
    app.addEventListener('input', function (e) {
      var el = e.target, b = el.getAttribute('data-bind'), edk = el.getAttribute('data-ed');
      if (b === 'students') {
        S.studentsText = el.value; save();
        var sc = document.getElementById('studentCount'); if (sc) sc.textContent = '(' + parseStudents().length + ')';
      } else if (b === 'setting') {
        var v = parseInt(el.value, 10); if (!isNaN(v)) { S.settings[el.getAttribute('data-key')] = v; save(); }
      } else if (b === 'teamName') {
        var t = team(el.getAttribute('data-team')); if (t) { t.name = el.value.slice(0, 30) || t.name; save(); }
      } else if (edk && ed) {
        var d = ed.data, i = +el.getAttribute('data-i');
        if (edk === 'title') d.title = el.value;
        else if (edk === 'lvName') d.levels[i].name = el.value;
        else if (edk === 'lvPts') { var p = parseInt(el.value, 10); if (!isNaN(p)) d.levels[i].pts = p; }
        else if (edk === 'terms') {
          d.terms[el.getAttribute('data-l')][el.getAttribute('data-m')] = el.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
          var cnt = el.parentNode.querySelector('.cnt'); if (cnt) cnt.textContent = d.terms[el.getAttribute('data-l')][el.getAttribute('data-m')].length;
        }
        ed.dirty = true; setsMsg = ''; updateEdStatus();
      }
    });
    app.addEventListener('change', function (e) {
      var el = e.target, b = el.getAttribute('data-bind');
      if (b === 'teamName') { var t = team(el.getAttribute('data-team')); if (t && !el.value.trim()) el.value = t.name; }
      if (b === 'theme') { theme = applyTheme(el.value); store(THEME_KEY, theme); broadcast(); }
      if (b === 'setPick') selectSet(el.value);
      if (el.getAttribute('data-ed') === 'mode' && ed) {
        ed.data.modes[el.getAttribute('data-m')] = el.checked;
        if (!MODES.some(function (m) { return ed.data.modes[m.id]; })) { ed.data.modes[el.getAttribute('data-m')] = true; toast('Aspoň jeden způsob musí zůstat zapnutý.'); }
        ed.dirty = true; render(); updateEdStatus();
      }
      if (el.id === 'importFile' && el.files && el.files.length) {
        var files = Array.prototype.slice.call(el.files), sets = [], warns = [];
        Promise.all(files.map(function (f) { return f.text().then(function (txt) {
          var r = parseSetText(txt);
          if (r.set && setStats(r.set).total) { if (r.set.title === 'Vložená sada') r.set.title = f.name.replace(/\.(txt|json)$/i, ''); sets.push(r.set); }
          else warns.push(f.name + ': ' + (r.warnings.join(' ') || 'nic k načtení'));
          if (r.warnings.length && r.set) warns.push(f.name + ': ' + r.warnings.join(' '));
        }); })).then(function () {
          if (!sets.length) { toast(warns.join(' ') || 'Nic k načtení.'); return; }
          return importSets(sets).then(function () { toast(sets.length === 1 ? 'Sada naimportována.' : 'Naimportováno sad: ' + sets.length); if (warns.length) setTimeout(function () { toast(warns.join(' ')); }, 3600); });
        }).catch(function (err) { toast(err.message); });
      }
    });
    function holdOn(e) { var h = e.target.closest('[data-hold]'); if (h) { h.classList.add('show'); e.preventDefault(); } }
    function holdOff() { app.querySelectorAll('[data-hold].show').forEach(function (h) { h.classList.remove('show'); }); }
    app.addEventListener('pointerdown', holdOn);
    window.addEventListener('pointerup', holdOff);
    window.addEventListener('pointercancel', holdOff);
    // přetahování žáků mezi skupinami
    var dragged = null;
    function moveMember(fromId, idx, toId, beforeIdx) {
      var from = team(fromId), to = team(toId); if (!from || !to || !from.members[idx]) return;
      var m = from.members.splice(idx, 1)[0];
      if (from === to && beforeIdx != null && beforeIdx > idx) beforeIdx--;
      if (beforeIdx == null || beforeIdx < 0 || beforeIdx > to.members.length) to.members.push(m); else to.members.splice(beforeIdx, 0, m);
      save(); render();
    }
    function clearDrop() { app.querySelectorAll('.drop-over').forEach(function (el) { el.classList.remove('drop-over'); }); }
    app.addEventListener('dragstart', function (e) {
      var m = e.target.closest && e.target.closest('.member'); if (!m) return;
      dragged = { team: m.getAttribute('data-team'), idx: +m.getAttribute('data-idx') };
      try { e.dataTransfer.setData('text/plain', m.textContent); e.dataTransfer.effectAllowed = 'move'; } catch (err) { /* ignore */ }
      m.classList.add('dragging');
    });
    app.addEventListener('dragend', function (e) { dragged = null; clearDrop(); var m = e.target.closest && e.target.closest('.member'); if (m) m.classList.remove('dragging'); });
    app.addEventListener('dragover', function (e) {
      if (!dragged) return;
      var card = e.target.closest && e.target.closest('[data-drop]'); if (!card) return;
      e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (err) { /* ignore */ }
      if (!card.classList.contains('drop-over')) { clearDrop(); card.classList.add('drop-over'); }
    });
    app.addEventListener('dragleave', function (e) {
      var card = e.target.closest && e.target.closest('[data-drop]');
      if (card && !card.contains(e.relatedTarget)) card.classList.remove('drop-over');
    });
    app.addEventListener('drop', function (e) {
      if (!dragged) return;
      var card = e.target.closest && e.target.closest('[data-drop]'); if (!card) return;
      e.preventDefault();
      var before = e.target.closest('.member'), toId = card.getAttribute('data-drop');
      var beforeIdx = before && before.getAttribute('data-team') === toId ? +before.getAttribute('data-idx') : null;
      var d = dragged; dragged = null; clearDrop();
      if (d.team === toId && (beforeIdx == null || beforeIdx === d.idx)) return;
      moveMember(d.team, d.idx, toId, beforeIdx);
    });
    document.addEventListener('keydown', function (e) {
      if (view === 'sets' && ed && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveEditor().catch(function () {}); }
    });
    window.addEventListener('beforeunload', function (e) { if (view === 'sets' && ed && ed.dirty) { e.preventDefault(); e.returnValue = ''; } });

    app.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      var act = b.getAttribute('data-act');
      if (b.getAttribute('data-confirm')) {
        if (confirmArm !== b) {
          confirmArm = b; var old = b.textContent; b.textContent = 'Opravdu? Klikněte znovu'; b.classList.add('armed');
          setTimeout(function () { if (confirmArm === b) { confirmArm = null; b.textContent = old; b.classList.remove('armed'); } }, 3000);
          return;
        }
        confirmArm = null;
      }
      var c = S.cur;
      switch (act) {
        case 'draw':
          if (!parseStudents().length) { toast('Nejdřív vložte jména žáků.'); return; }
          drawTeams(); commit(); break;
        case 'move': {
          var from = team(b.getAttribute('data-team')), idx = +b.getAttribute('data-idx');
          var to = S.teams[(S.teams.indexOf(from) + 1) % S.teams.length];
          to.members.push(from.members.splice(idx, 1)[0]); save(); render(); break;
        }
        case 'openSets': view = 'sets'; setsMsg = ''; openEditor(curSet ? curSet.id : null); break;
        case 'closeSets':
          if (ed && ed.dirty) { saveEditor().then(function () { view = 'main'; ed = null; render(); }).catch(function () { toast('Sadu se nepodařilo uložit.'); }); break; }
          view = 'main'; ed = null; setsMsg = '';
          refreshList().then(function () { return selectSet(S.setId && setsList.some(function (s) { return s.id === S.setId; }) ? S.setId : (setsList[0] && setsList[0].id)); });
          break;
        case 'edOpen': {
          var id = b.getAttribute('data-id');
          if (ed && ed.dirty) { saveEditor().then(function () { openEditor(id); }).catch(function () {}); break; }
          openEditor(id); break;
        }
        case 'edNew': {
          var create = function () { ed = { id: null, data: blankSet('Nová sada'), dirty: true }; setsMsg = ''; render(); updateEdStatus(); var ti = app.querySelector('.ed-title'); if (ti) { ti.focus(); ti.select(); } };
          if (ed && ed.dirty) saveEditor().then(create).catch(function () {}); else create();
          break;
        }
        case 'edSave': saveEditor().catch(function () {}); break;
        case 'edExport': ed.data = cleanSet(ed.data); download(slug(ed.data.title) + '.txt', setToText(ed.data)); break;
        case 'edCopy': {
          var cp = cleanSet(clone(ed.data)); cp.title = ('Kopie – ' + cp.title).slice(0, 60);
          api.save(null, cp).then(function (r) { return refreshList().then(function () { return openEditor(r.id); }); }).then(function () { toast('Kopie vytvořena.'); }).catch(function (err) { toast(err.message); });
          break;
        }
        case 'edDelete':
          if (!ed.id) { ed = null; render(); break; }
          api.del(ed.id).then(function () { if (curSet && curSet.id === ed.id) { curSet = null; S.setId = null; save(); } ed = null; return refreshList(); })
            .then(function () { render(); toast('Sada smazána.'); }).catch(function (err) { toast(err.message); });
          break;
        case 'lvAdd': {
          var nid = 'l' + rid(4); ed.data.levels.push({ id: nid, name: 'Obtížnost ' + (ed.data.levels.length + 1), pts: ed.data.levels.length + 1 });
          ed.data.terms[nid] = { V: [], N: [], P: [] }; ed.dirty = true; render(); updateEdStatus(); break;
        }
        case 'lvDel': {
          var li = +b.getAttribute('data-i'), lv = ed.data.levels[li], n = 0;
          MODES.forEach(function (m) { n += (ed.data.terms[lv.id][m.id] || []).length; });
          if (n && !b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'smazat ' + n + ' pojmů?'; setTimeout(function () { b.classList.remove('armed'); b.textContent = '✕'; }, 3000); break; }
          ed.data.levels.splice(li, 1); delete ed.data.terms[lv.id]; ed.dirty = true; render(); updateEdStatus(); break;
        }
        case 'pasteOpen': pasteDialog(); break;
        case 'changePw': {
          var np = (document.getElementById('newPw') || {}).value || '';
          api.changePw(np).then(function () { toast('Heslo změněno.'); var i = document.getElementById('newPw'); if (i) i.value = ''; }).catch(function (err) { toast(err.message); });
          break;
        }
        case 'logout': try { sessionStorage.removeItem(PWKEY); } catch (e3) { /* ignore */ } location.reload(); break;
        case 'toLobby':
          if (!S.teams.length || !curSet) break;
          S.game = metaOf(curSet.data); S.phase = 'lobby'; commit(); break;
        case 'toSetup': S.phase = 'setup'; S.game = null; commit(); break;
        case 'start':
          if (!curSet) { toast('Vyberte sadu pojmů.'); break; }
          S.game = metaOf(curSet.data); gameTerms = clone(curSet.data.terms);
          S.teams.forEach(function (t) { t.score = 0; t.nextIdx = 0; });
          S.turnIndex = 0; S.used = []; setupTurn(); commit(); break;
        case 'level': chooseLevel(b.getAttribute('data-level')); break;
        case 'reterm': { var nt = drawTerm(c.level, c.mode); if (!nt) { toast('Pro tento způsob už další pojem není.'); break; } c.term = nt; commit(); break; }
        case 'relevel': c.level = c.mode = c.term = null; S.phase = 'choose'; commit(); break;
        case 'startTimer': startTimer(); break;
        case 'pause': pauseTimer(); break;
        case 'resume': startTimer(); break;
        case 'correct': markCorrect(); break;
        case 'wrong': markWrong(); break;
        case 'endSteal': S.phase = 'review'; c.stealEndsAt = null; commit(); break;
        case 'toggleTip': { var gs = c.guesses[b.getAttribute('data-team')]; if (gs) { gs.ok = !gs.ok; save(); render(); } break; }
        case 'confirmSteal': confirmSteal(); break;
        case 'next': nextTurn(); break;
        case 'adj': { var tm = team(b.getAttribute('data-team')); if (tm) { tm.score += +b.getAttribute('data-d'); save(); broadcast(); renderBoardOnly(); } break; }
        case 'endGame': stopTimer(); S.phase = 'end'; commit(); break;
        case 'reopen': if (S.turnIndex < totalTurns()) { setupTurn(); commit(); } else toast('Všechna kola už proběhla.'); break;
        case 'newGame':
          S.phase = 'setup'; S.cur = null; S.turnIndex = 0; S.used = []; S.game = null;
          S.teams.forEach(function (t) { t.score = 0; t.nextIdx = 0; });
          commit(); break;
      }
    });

    if (S.phase === 'dice') S.phase = 'ready';
    save(); render(); boot();
  }

  // =====================================================================
  //  MOBIL SKUPINY
  // =====================================================================
  function startPhone(code) {
    document.body.className = 'phone';
    applyTheme(load(THEME_KEY, 'educanet'));
    if (code.length !== 4) { renderLanding(); return; }
    var deviceId = load('activity-device', null, LOCAL);
    if (!deviceId) { deviceId = rid(10); store('activity-device', deviceId, LOCAL); }
    var PKEY = 'activity-phone-' + code;
    var myTeam = load(PKEY, null, LOCAL);
    var st = null, gotAt = 0, lastKey = '', connStatus = 'CONNECTING', sentGuess = {}, theme = null;
    var timerDeadline = 0, stealDeadline = 0;

    var transport = createTransport(code, function (ev, p) {
      if (ev !== 'state' || !p) return;
      st = p; gotAt = Date.now();
      if (p.theme && p.theme !== theme) theme = applyTheme(p.theme);
      timerDeadline = p.timerRunning ? Date.now() + p.timerLeft : 0;
      stealDeadline = p.phase === 'steal' ? Date.now() + p.stealLeft : 0;
      if (myTeam && !teamById(myTeam)) { myTeam = null; store(PKEY, null, LOCAL); }
      render();
    }, function (s) { connStatus = s; if (s === 'SUBSCRIBED') hello(); render(true); });
    function hello() { transport.send('hello', { deviceId: deviceId }); if (myTeam) transport.send('join', { teamId: myTeam, deviceId: deviceId }); }
    setInterval(function () { if (myTeam && st && st.devices[myTeam] === deviceId) transport.send('ping', { teamId: myTeam, deviceId: deviceId }); }, 8000);
    setInterval(function () { if (!st || Date.now() - gotAt > 9000) hello(); tick(); }, 1000);
    setTimeout(function () { if (!st) render(true); }, 6000);

    function teamById(id) { if (!st) return null; for (var i = 0; i < st.teams.length; i++) if (st.teams[i].id === id) return st.teams[i]; return null; }
    function lvOf(id) { var ls = (st && st.game && st.game.levels) || []; for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return ls[i]; return null; }
    function chip(lv) { return lv ? '<span class="chip lv-c' + lv.ci + '">' + esc(lv.name) + ' · ' + esc(ptsLabel(lv.pts)) + '</span>' : ''; }
    function screenKey() {
      if (!st) return 'none|' + connStatus;
      var c = st.cur || {};
      return [st.phase, st.turn, myTeam, st.devices[myTeam] === deviceId, c.teamId, c.mode, c.level, st.secret ? st.secret.term : '',
        st.reveal, JSON.stringify(c.result || null), (c.guessed || []).length, st.teams.map(function (t) { return t.name + t.score; }).join(','),
        JSON.stringify(st.devices), st.game ? st.game.title : ''].join('|');
    }
    function tick() {
      var t = document.getElementById('pTimer'); if (t && st) t.textContent = fmt(timerDeadline ? timerDeadline - Date.now() : st.timerLeft);
      var s = document.getElementById('pSteal'); if (s) s.textContent = fmt(stealDeadline - Date.now());
    }
    function render(force) {
      var k = screenKey();
      if (!force && k === lastKey) { tick(); return; }
      var inp = document.getElementById('guessIn');
      if (inp && document.activeElement === inp && st && st.phase === 'steal' && !force && lastKey.split('|')[0] === 'steal' && lastKey.split('|')[1] === String(st.turn)) { lastKey = k; tick(); return; }
      lastKey = k; app.innerHTML = view(); tick();
      var f = document.getElementById('guessForm');
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = document.getElementById('guessIn').value.trim(); if (!v) return;
        transport.send('guess', { teamId: myTeam, deviceId: deviceId, text: v, turn: st.turn });
        sentGuess[st.turn] = v; lastKey = ''; render(true);
      });
    }
    function header() {
      var t = teamById(myTeam);
      return '<header class="p-head"><span class="p-brand">' + esc(st && st.game ? st.game.title : 'Activity') + '</span>' +
        (t ? '<span class="p-team">' + esc(t.name) + ' · <b>' + t.score + '</b> ' + pointsWord(t.score) + '</span>' : '<span class="p-code">' + code + '</span>') + '</header>';
    }
    function view() {
      if (!st) {
        var late = ['SUBSCRIBED', 'ERROR', 'CHANNEL_ERROR', 'TIMED_OUT'].indexOf(connStatus) >= 0;
        return header() + '<div class="p-center"><div class="spinner"></div><p>' + (connStatus === 'SUBSCRIBED' ? 'Hledám hru s kódem <b>' + code + '</b>…' : 'Připojuji…') + '</p>' +
          (late ? '<p class="muted small-p">Pokud se nic neděje, zkontrolujte kód a jestli je hra spuštěná na projektoru.</p><a class="btn ghost" href="' + location.pathname + (LOCAL ? '?local' : '') + '">Zadat jiný kód</a>' : '') + '</div>';
      }
      if (!myTeam || !teamById(myTeam)) {
        if (!st.teams.length || st.phase === 'setup') return header() + '<div class="p-center"><p>Učitel připravuje hru…</p><p class="muted small-p">Skupiny se tu objeví, až budou rozlosované.</p></div>';
        return header() + '<div class="p-pad"><h2 class="p-h2">Která jste skupina?</h2><div class="p-teams">' + st.teams.map(function (t) {
          var taken = st.devices[t.id] && st.devices[t.id] !== deviceId;
          return '<button class="p-team-btn" data-pick="' + t.id + '"><span>' + esc(t.name) + '</span>' + (taken ? '<small>už má mobil · převzít</small>' : '') + '</button>';
        }).join('') + '</div></div>';
      }
      if (st.devices[myTeam] && st.devices[myTeam] !== deviceId) {
        return header() + '<div class="p-center"><p>Vaši skupinu teď ovládá jiný mobil.</p><button class="btn primary" data-pick="' + myTeam + '">Převzít zpět</button>' +
          '<button class="btn ghost" data-unpick="1">Vybrat jinou skupinu</button></div>';
      }
      var c = st.cur, mine = c && c.teamId === myTeam, activeTeam = c ? teamById(c.teamId) : null, ph = st.phase;
      if (ph === 'setup' || ph === 'lobby') {
        return header() + '<div class="p-center"><div class="p-ok">✓</div><p>Jste připojeni jako <b>' + esc(teamById(myTeam).name) + '</b>.</p><p class="muted">Čekáme na začátek hry.</p>' +
          '<button class="btn ghost small" data-unpick="1">Změnit skupinu</button></div>';
      }
      if (ph === 'end') {
        var sorted = st.teams.slice().sort(function (a, b) { return b.score - a.score; });
        return header() + '<div class="p-pad"><h2 class="p-h2">Konec hry</h2>' + sorted.map(function (t, i) {
          return '<div class="p-rank' + (t.id === myTeam ? ' me' : '') + '"><span>' + (i + 1) + '. ' + esc(t.name) + '</span><b>' + t.score + '</b></div>';
        }).join('') + '</div>';
      }
      if (!c) return header() + '<div class="p-center"><p>Čekejte…</p></div>';
      if (ph === 'choose' || ph === 'dice') {
        if (mine) return header() + '<div class="p-center p-turn"><div class="p-kicker">Jste na tahu!</div>' +
          (c.player ? '<div class="p-player">Mobil si vezme<br><b>' + esc(c.player) + '</b></div>' : '') +
          '<p>Vyberte obtížnost a řekněte ji učiteli:</p><div class="p-levels">' + ((st.game && st.game.levels) || []).map(chip).join('') + '</div>' +
          (ph === 'dice' ? '<p class="p-kicker">Losuje se způsob…</p>' : '') + '</div>';
        return header() + '<div class="p-center"><div class="p-kicker">Na tahu</div><div class="p-big">' + esc(activeTeam ? activeTeam.name : '') + '</div><p class="muted">se chystá…</p></div>';
      }
      if (ACTIVE_PHASES.indexOf(ph) >= 0) {
        var m = modeById(c.mode), lv = lvOf(c.level);
        if (mine && st.secret && st.secret.teamId === myTeam) {
          return header() + '<div class="p-pad p-secret">' + (c.player ? '<div class="p-only">Dívá se jen <b>' + esc(c.player) + '</b></div>' : '') +
            '<div class="mode-big mode-' + m.id + '"><span class="mode-ic">' + ICONS[m.id] + '</span><span>' + esc(m.name) + '</span></div>' +
            '<div class="p-rule">' + esc(m.rule) + '</div>' +
            '<div class="holdbox" id="holdbox" aria-label="Podržte prst pro zobrazení pojmu"><span class="hb-hint">Podrž prst<br>pro zobrazení pojmu</span><span class="hb-term">' + esc(st.secret.term) + '</span></div>' +
            '<div class="p-timer-row">' + chip(lv) + '<span class="p-timer" id="pTimer"></span>' +
            (ph === 'timeup' ? '<span class="err">Čas!</span>' : (ph === 'paused' ? '<span class="muted">pauza</span>' : '')) + '</div></div>';
        }
        return header() + '<div class="p-center"><div class="p-kicker">Hádá</div><div class="p-big">' + esc(activeTeam ? activeTeam.name : '') + '</div>' +
          (m ? '<div class="mode-big small mode-' + m.id + '"><span class="mode-ic">' + ICONS[m.id] + '</span><span>' + esc(m.name) + '</span></div>' : '') +
          '<div class="p-timer big" id="pTimer"></div><p class="muted">Nenapovídejte – za vykřikování je −1 bod.</p></div>';
      }
      if (ph === 'steal') {
        if (mine) return header() + '<div class="p-center"><div class="p-kicker">Neuhodli jste</div><p>Ostatní skupiny teď zkoušejí krádež.</p><div class="p-timer big" id="pSteal"></div></div>';
        if ((c.guessed || []).indexOf(myTeam) >= 0) return header() + '<div class="p-center"><div class="p-ok">✓</div><p>Tip odeslán' + (sentGuess[st.turn] ? ': <b>' + esc(sentGuess[st.turn]) + '</b>' : '') + '</p>' +
          '<div class="p-timer big" id="pSteal"></div><p class="muted small-p">Učitel teď tipy vyhodnotí.</p></div>';
        return header() + '<div class="p-pad"><div class="p-kicker red">Krádež!</div><h2 class="p-h2">Co skupina ' + esc(activeTeam ? activeTeam.name : '') + ' nepoznala?</h2>' +
          '<form id="guessForm" class="guess-form"><input id="guessIn" maxlength="80" autocomplete="off" placeholder="Váš tip" aria-label="Váš tip">' +
          '<button class="btn primary wide" type="submit">Odeslat tip</button></form><div class="p-timer big" id="pSteal"></div></div>';
      }
      if (ph === 'review' || ph === 'result') {
        var r = c.result, msg = '';
        if (ph === 'result' && r) {
          if (r.type === 'correct') msg = (mine ? 'Získali jste ' : esc(activeTeam.name) + ' získává ') + ptsLabel(r.pts) + '.';
          else if (r.winners && r.winners.length) msg = r.winners.indexOf(myTeam) >= 0 ? 'Krádež se vám povedla! +1 bod' : 'Krádež: ' + r.winners.map(function (w) { return esc((teamById(w) || {}).name); }).join(', ') + ' +1 bod';
          else msg = 'Body tentokrát nikdo nezískal.';
        }
        return header() + '<div class="p-center"><div class="p-kicker">Pojem byl</div><div class="p-big">' + esc(st.reveal || '') + '</div>' +
          (ph === 'review' ? '<p class="muted">Učitel vyhodnocuje tipy…</p>' : '<p class="p-result">' + msg + '</p>') + '</div>';
      }
      return header() + '<div class="p-center"><p>Čekejte…</p></div>';
    }
    app.addEventListener('click', function (e) {
      var p = e.target.closest('[data-pick]');
      if (p) { myTeam = p.getAttribute('data-pick'); store(PKEY, myTeam, LOCAL); transport.send('join', { teamId: myTeam, deviceId: deviceId }); if (st) st.devices[myTeam] = deviceId; render(true); return; }
      if (e.target.closest('[data-unpick]')) { myTeam = null; store(PKEY, null, LOCAL); render(true); }
    });
    function holdOn(e) { var h = e.target.closest('#holdbox'); if (h) { h.classList.add('show'); e.preventDefault(); } }
    function holdOff() { var h = document.getElementById('holdbox'); if (h) h.classList.remove('show'); }
    app.addEventListener('pointerdown', holdOn);
    window.addEventListener('pointerup', holdOff);
    window.addEventListener('pointercancel', holdOff);
    app.addEventListener('contextmenu', function (e) { if (e.target.closest('#holdbox')) e.preventDefault(); });
    render(true);
  }

  // spuštění až po definici všech proměnných
  if (params.get('r')) startPhone(params.get('r').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4));
  else if (params.has('host')) hostLogin();
  else renderLanding();
})();
