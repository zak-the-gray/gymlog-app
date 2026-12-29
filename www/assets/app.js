/* app.js — Gymlog, the phone app. Screens only; every piece of data goes
   through engine.js, which keeps one database on this phone. */
(function () {
  'use strict';

  var G = window.GymEngine;
  var E = null;                         // the engine, once loaded
  var S = {
    unit: 'kg', exercises: [], byId: {}, routines: [], sessions: [], active: null,
    tab: null, statDays: 180, exFilter: '', exGroup: 'All'
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var app = $('#app');

  // ================================================================ native bits
  var Cap = window.Capacitor;
  var native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function plugin(name) {
    if (!native) return null;
    return (Cap.Plugins && Cap.Plugins[name]) || (Cap.registerPlugin ? Cap.registerPlugin(name) : null);
  }
  var FS = plugin('Filesystem'), SHARE = plugin('Share'), APP = plugin('App');

  // ================================================================ data
  function refresh() {
    S.exercises = E.exercises();
    S.byId = {};
    S.exercises.forEach(function (e) { S.byId[e.id] = e; });
    S.routines = E.routines();
    S.sessions = E.sessions();
    S.active = E.active();
    S.unit = E.settings().unit;
  }
  /* An exercise, even one deleted since it was logged. */
  function ex(id) { return S.byId[id] || E.exercise(id) || { id: id, name: 'Exercise', group: '', equipment: '', tracking: 'weight_reps', primary: [], secondary: [] }; }
  function run(p, ok) {
    return Promise.resolve(p).then(function (v) { refresh(); if (ok) ok(v); return v; })
      .catch(function (e) { toast(e.message || 'Something went wrong.'); });
  }

  /* One accent per measure, all from the same warm-ink family as the app. */
  var ACCENT = { volume: '#D93B22', reps: '#4E7BA8', sets: '#2E8B57', top: '#C7811A', rm: '#2B6F86' };
  var SAY = {
    volume: 'Weight × reps added up.', reps: 'Every rep, including bodyweight work.',
    sets: 'Working sets done, whatever the weight.', top: 'Your heaviest weight each session.',
    rm: 'What you could lift once, estimated.'
  };

  /* The chosen button of a chart switch takes that chart's colour. */
  function tintSeg(seg, attr) {
    if (!seg) return;
    seg.querySelectorAll('[' + attr + ']').forEach(function (b) {
      b.style.color = b.getAttribute('aria-pressed') === 'true' ? ACCENT[b.getAttribute(attr)] : '';
    });
  }

  // ================================================================ format
  function fmtN(n, dp) {
    if (n === null || n === undefined) return '–';
    var s = Number(n).toFixed(dp === undefined ? (n % 1 ? 1 : 0) : dp);
    return s.replace(/\.0$/, '');
  }
  function fmtLoad(v) {
    if (!v) return '0 ' + S.unit;
    if (v >= 1000) {
      var big = (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '');
      return S.unit === 'kg' ? big + ' t' : big + 'k ' + S.unit;
    }
    return Math.round(v) + ' ' + S.unit;
  }
  function fmtDur(s) {
    if (!s) return '–';
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60), r = s % 60;
    return r ? m + 'm ' + r + 's' : m + 'm';
  }
  function sessionLen(s) {
    if (!s.ended_at || !s.started_at) return null;
    var ms = new Date(s.ended_at) - new Date(s.started_at);
    if (!(ms > 0)) return null;
    var m = Math.round(ms / 60000);
    if (m < 1) return null;
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + 'h ' + (m % 60 ? (m % 60) + 'm' : '').trim();
  }
  function dayName(iso) {
    return new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function shortDate(iso) {
    return new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
  }
  function relDay(iso) {
    var d = new Date(iso.slice(0, 10) + 'T00:00:00');
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var diff = Math.round((t - d) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return diff + ' days ago';
    if (diff < 14) return 'Last week';
    return dayName(iso);
  }
  function clock(iso) { return iso.slice(11, 16); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  // ================================================================ icons
  var ICO = {
    up: '<path d="M4 17l6-6 4 4 6-6"/><path d="M15 9h5v5"/>',
    down: '<path d="M4 7l6 6 4-4 6 6"/><path d="M15 15h5v-5"/>',
    flat: '<path d="M4 12h15"/><path d="M15 8l4 4-4 4"/>',
    weight: '<path d="M4 9v6M20 9v6M7 6v12M17 6v12M7 12h10"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3.5 3.5M16 6h3a3 3 0 0 1-3.5 3.5M12 13v4M9 20h6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    train: '<path d="M4 9v6M20 9v6M7 6v12M17 6v12M7 12h10"/>',
    progress: '<path d="M4 19V5M4 19h16M8 15l3.5-4 3 2.5L20 8"/>',
    library: '<path d="M4 5h7v14H4zM13 5h7v14h-7M13 9h7M13 14h7"/>',
    routines: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    empty: '<circle cx="12" cy="12" r="8.6"/><path d="M12 8v8M8 12h8"/>',
    save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'
  };
  function icon(k, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICO[k] + '</svg>';
  }

  // ================================================================ pictures
  /* Dataset pictures ship inside the app in media/. Your own picture for an
     exercise lives in the database and wins over the dataset's. */
  var artCache = {};
  function artUrl(e, kind) {
    if (e.art && e.art[kind]) {
      var key = e.id + ':' + kind;
      if (artCache[key] !== undefined) return Promise.resolve(artCache[key]);
      return E.getArt(e.id, kind).then(function (d) { artCache[key] = d; return d; });
    }
    var f = kind === 'gif' ? e.gif : e.thumb;
    return Promise.resolve(f ? 'media/' + encodeURIComponent(f) : null);
  }

  // ================================================================ shell
  function shell() {
    app.innerHTML =
      '<div id="view"></div>' +
      '<nav class="tabbar" role="tablist">' +
        tabBtn('progress', 'Progress') + tabBtn('train', 'Train') +
        tabBtn('library', 'Exercises') +
      '</nav>';
    app.querySelectorAll('.tabbar button').forEach(function (b) {
      b.addEventListener('click', function () { go(b.dataset.tab); });
    });
    if (!S.tab) S.tab = S.active ? 'train' : (S.sessions.length ? 'progress' : 'train');
    go(S.tab);
  }
  function tabBtn(k, label) {
    return '<button role="tab" data-tab="' + k + '" aria-selected="false">' + icon(k) + label + '</button>';
  }
  function go(tab) {
    S.tab = tab;
    app.querySelectorAll('.tabbar button').forEach(function (b) {
      b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
    });
    window.scrollTo(0, 0);
    ({ train: viewTrain, progress: viewProgress, library: viewLibrary }[tab])();
  }
  function setView(html) { $('#view').innerHTML = html; }
  function head(title, sub, right) {
    return '<div class="topbar"><h1>' + esc(title) + '</h1>' +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + (right || '') + '</div>';
  }
  function refreshTab() { go(S.tab || 'progress'); }

  // ================================================================ TRAIN
  function viewTrain() {
    if (!S.active) return trainIdle();
    trainActive();
  }

  /* Small front-view figure, coloured from every exercise in the routine. */
  function routineFigure(r) {
    var P = [], Sx = [];
    r.items.forEach(function (i) {
      var e = E.exercise(i.exercise_id); if (!e) return;
      (e.primary || []).forEach(function (m) { if (P.indexOf(m) < 0) P.push(m); });
    });
    r.items.forEach(function (i) {
      var e = E.exercise(i.exercise_id); if (!e) return;
      (e.secondary || []).forEach(function (m) { if (P.indexOf(m) < 0 && Sx.indexOf(m) < 0) Sx.push(m); });
    });
    return window.Anatomy ? window.Anatomy.figure('front', P, Sx).outerHTML : '';
  }
  /* Routines live on Train: tap a card to start it, the pencil edits it. */
  function routinesBlock() {
    return '<div class="section-title"><h2>Your routines</h2><div class="rule"></div></div>' +
      (S.routines.length ? '' :
        '<p class="tiny muted" style="margin:0 2px 8px">A routine is an ordered list of exercises you repeat. ' +
        'Build one and it becomes a one-tap session.</p>') +
      '<div class="rgrid">' + S.routines.map(function (r) {
        return '<div class="rcard">' +
          '<button class="rmain" data-start="' + r.id + '" aria-label="Start ' + esc(r.name) + '">' +
            '<span class="rfig">' + routineFigure(r) + '</span>' +
            '<span class="rnm">' + esc(r.name) + '</span>' +
            '<span class="rct">' + r.items.length + ' exercise' + (r.items.length === 1 ? '' : 's') + '</span></button>' +
          '<button class="rcard-edit" data-edit="' + r.id + '" aria-label="Edit ' + esc(r.name) + '">' +
            icon('edit') + '</button></div>';
      }).join('') +
      '<button class="rcard rnew" id="newr">' + icon('plus') + '<span>New routine</span></button></div>';
  }
  /* All earlier sessions, folded away until you want them. */
  function historyHtml() {
    var n = S.sessions.length;
    if (!n) return '';
    return '<details class="hist" id="hist"' + (S.histOpen ? ' open' : '') + '>' +
      '<summary><span>Previous sessions</span><span class="hist-n">' + n + '</span></summary>' +
      '<div id="slist">' + S.sessions.slice(0, 60).map(sessionCard).join('') + '</div>' +
      (n > 60 ? '<p class="tiny muted" style="margin:10px 2px 0">The 60 most recent are shown.</p>' : '') +
      '</details>';
  }
  function wireTrainExtras() {
    var h = $('#hist');
    if (h) h.addEventListener('toggle', function () { S.histOpen = h.open; });
    wireSessCards($('#view'));
  }

  function trainIdle() {
    var last = S.sessions[0];
    setView(
      head('Train', relDay(G.localISO())) +
      '<div class="screen">' +
        '<div class="empty">' +
          '<span class="big">' + (last && relDay(last.started_at) === 'Today' ? 'Good work today.' : 'Nothing logged yet today.') + '</span>' +
          '<p>Start from a routine, or open an empty session and add exercises as you go.</p>' +
        '</div>' +
        routinesBlock() +
        '<div class="section-title"><h2>Or</h2><div class="rule"></div></div>' +
        '<button class="btn btn-block" id="blank">' + icon('empty') + 'Start an empty session</button>' +
        historyHtml() +
      '</div>');
    $('#blank').addEventListener('click', function () { startSession(null); });
    $('#newr').addEventListener('click', function () { routineEditor(null); });
    $('#view').querySelectorAll('[data-start]').forEach(function (b) {
      b.addEventListener('click', function () { startSession(+b.dataset.start); });
    });
    $('#view').querySelectorAll('[data-edit]').forEach(function (b) {
      b.addEventListener('click', function () {
        routineEditor(S.routines.find(function (r) { return r.id === +b.dataset.edit; }));
      });
    });
    wireTrainExtras();
  }

  function startSession(routineId) {
    if (S.active) return toast('Finish the session in progress first.');
    run(E.startSession(routineId), function () { go('train'); });
  }

  /* After a free session: offer to keep it as a routine. "Not now" changes nothing. */
  function saveAsRoutineSheet(sid, title) {
    var sheet = openSheet('Save as a routine?',
      '<p class="muted" style="margin:0 0 12px">Keep these exercises, with your sets and last weights as targets, to start the same workout again in one tap.</p>' +
      '<input class="input" id="rname" maxlength="40" placeholder="Routine name" value="' + esc(title || '') + '">' +
      '<div class="stack" style="margin-top:14px">' +
        '<button class="btn btn-block btn-primary" id="rsave">Save routine</button>' +
        '<button class="btn btn-block btn-ghost" id="rno">No thanks</button></div>');
    $('#rno', sheet).addEventListener('click', closeSheet);
    $('#rsave', sheet).addEventListener('click', function () {
      var name = $('#rname', sheet).value.trim();
      if (!name) return toast('Give the routine a name.');
      run(E.routineFromSession(sid, name), function () {
        closeSheet();
        toast('Saved as a routine');
        refreshTab();
      });
    });
  }

  function trainActive() {
    var s = S.active;
    var order = [], groups = {};
    (s.plan || []).forEach(function (p) {
      if (!groups[p.exercise_id]) { groups[p.exercise_id] = []; order.push(p.exercise_id); }
    });
    s.sets.forEach(function (x) {
      if (!groups[x.exercise_id]) { groups[x.exercise_id] = []; order.push(x.exercise_id); }
      groups[x.exercise_id].push(x);
    });
    setView(
      head(s.title || 'Session', 'Live', '<span class="pill pill-live">Recording</span>') +
      '<div class="screen">' +
        '<div class="stat-strip">' +
          stat('Volume', fmtLoad(s.volume)) + stat('Sets', String(s.set_count)) +
          stat('Started', clock(s.started_at)) +
        '</div>' +
        (order.length ? order.map(function (eid) { return exerciseBlock(eid, groups[eid]); }).join('') :
          '<div class="empty"><p>Add the first exercise to get going.</p></div>') +
        '<div class="section-title"><div class="rule"></div></div>' +
        '<div class="stack">' +
          '<button class="btn btn-block" id="addex">' + icon('plus') + 'Add exercise</button>' +
          '<button class="btn btn-block btn-primary" id="finish">Finish session</button>' +
          '<button class="btn btn-block btn-ghost btn-sm" id="scrap">Discard session</button>' +
        '</div>' +
        historyHtml() +
      '</div>');
    wireTrainExtras();
    hydrateAnat($('#view'));
    $('#addex').addEventListener('click', function () { pickExercise(); });
    $('#finish').addEventListener('click', function () {
      if (!s.set_count && !confirm('Nothing was logged. An empty session is not kept. Finish anyway?')) return;
      var free = !s.routine_id;
      run(E.finishSession(s.id), function (kept) {
        toast(kept ? 'Session saved' : 'Nothing logged — session dropped');
        if (kept && free) { go('progress'); saveAsRoutineSheet(s.id, s.title); }
        else go(kept ? 'progress' : 'train');
      });
    });
    $('#scrap').addEventListener('click', function () {
      if (!confirm('Discard this session and everything logged in it?')) return;
      run(E.deleteSession(s.id), function () { toast('Session discarded'); viewTrain(); });
    });
    $('#view').querySelectorAll('[data-log]').forEach(function (b) {
      b.addEventListener('click', function () { logSheet(+b.dataset.log); });
    });
    $('#view').querySelectorAll('[data-info]').forEach(function (b) {
      b.addEventListener('click', function () { exerciseSheet(+b.dataset.info); });
    });
    $('#view').querySelectorAll('[data-del-set]').forEach(function (b) {
      b.addEventListener('click', function () { run(E.deleteSet(+b.dataset.delSet), trainActive); });
    });
  }

  function stat(k, v) {
    return '<div class="stat"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span></div>';
  }

  function exerciseBlock(eid, sets) {
    var e = ex(eid);
    var plan = (S.active.plan || []).find(function (p) { return p.exercise_id === eid; });
    var target = plan && plan.target_sets ? plan.target_sets + '×' + (plan.target_reps || '–') : null;
    return '<div class="card exsplit" style="margin-top:12px">' +
      '<div class="exs-main card-head-tap" data-info="' + eid + '" role="button" tabindex="0" aria-label="Show ' + esc(e.name) + '">' +
        '<div class="thumb" data-anat="' + eid + '"></div>' +
        '<div class="exs-name"><h3>' + esc(e.name) + '</h3>' +
          '<span class="meta muted tiny">' + esc(e.group) + ' · ' + esc(e.equipment) +
          (target ? ' · target ' + target : '') + '</span></div>' +
      '</div>' +
      '<div class="exs-side">' +
        '<button class="btn btn-sm btn-block" data-log="' + eid + '">' + icon('plus') + 'Log set ' + (sets.length + 1) + '</button>' +
        (sets.length ? '<div class="exs-sets">' + sets.map(function (x, i) { return setLine(x, i, true); }).join('') + '</div>' : '') +
      '</div></div>';
  }

  function describeSet(x) {
    if (x.weight != null && x.reps != null)
      return { fig: fmtN(x.weight) + ' ' + S.unit + ' × ' + x.reps, vol: fmtLoad(x.weight * x.reps) };
    if (x.duration_s != null)
      return { fig: fmtDur(x.duration_s) + (x.distance ? ' · ' + fmtN(x.distance) + ' km' : ''), vol: '' };
    if (x.reps != null) return { fig: x.reps + ' reps', vol: '' };
    if (x.weight != null) return { fig: fmtN(x.weight) + ' ' + S.unit, vol: '' };
    return { fig: '–', vol: '' };
  }
  function setLine(x, i, removable) {
    var d = describeSet(x);
    return '<div class="setline"><span class="no">' + (i + 1) + '</span>' +
      '<span class="fig">' + esc(d.fig) + '</span><span class="vol">' + d.vol + '</span>' +
      (removable ? '<button class="x" data-del-set="' + x.id + '" aria-label="Remove set" title="Remove set">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12h9"/></svg></button>' : '') +
      '</div>';
  }

  // ---------------------------------------------------------- log a set
  function logSheet(eid) {
    var e = ex(eid);
    var today = S.active.sets.filter(function (x) { return x.exercise_id === eid; });
    var recent = today[today.length - 1] || null;
    var idx = today.length;
    var plan = (S.active.plan || []).find(function (p) { return p.exercise_id === eid; });
    var last = E.last(eid, S.active.id);
    // Start from today's last set; else the same set last time; else the routine's target.
    var src = recent || (last && last.sets.length ? (last.sets[idx] || last.sets[last.sets.length - 1]) : null);
    var w = src && src.weight != null ? src.weight : (plan && plan.target_weight) || 20;
    var reps = src && src.reps != null ? src.reps : (plan && plan.target_reps) || 10;
    var dur = src && src.duration_s != null ? src.duration_s : (e.tracking === 'cardio' ? 600 : 40);
    var dist = src && src.distance ? fmtN(src.distance) : '';

    var body;
    if (e.tracking === 'duration') body = '<div class="field"><label>Hold (seconds)</label>' + stepper('dur', dur, 5) + '</div>';
    else if (e.tracking === 'cardio') body = '<div class="log-grid">' +
        '<div class="field"><label>Minutes</label>' + stepper('dur', Math.round(dur / 60) || 10, 1) + '</div>' +
        '<div class="field"><label>Distance (km)</label><input class="input num" id="dist" inputmode="decimal" value="' + dist + '"></div></div>';
    else if (e.tracking === 'reps') body = '<div class="field"><label>Reps</label>' + stepper('reps', reps, 1) + '</div>';
    else body = '<div class="log-grid">' +
        '<div class="field"><label>Weight (' + S.unit + ')</label>' + stepper('w', w, 2.5) + '</div>' +
        '<div class="field"><label>Reps</label>' + stepper('reps', reps, 1) + '</div></div>';

    var lastTxt = '';
    if (last && !recent) {
      lastTxt = '<strong style="color:var(--chalk-2)">Last time (' + shortDate(last.date) + ')</strong><br><span class="num">' +
        esc(last.sets.map(function (x) {
          if (e.tracking === 'duration' || e.tracking === 'cardio') return fmtDur(x.duration_s);
          if (e.tracking === 'reps') return x.reps;
          return fmtN(x.weight) + '×' + x.reps;
        }).join('  ·  ')) + '</span>';
    } else if (!last && !recent) lastTxt = 'First time logging this one.';

    // Two quiet records under "last time": heaviest ever, and the last estimated 1RM.
    var badges = '';
    if (e.tracking === 'weight_reps') {
      var heavy = null, lastRm = null;
      // oldest first: "heaviest" keeps the day the record was first set
      E.sessions().slice().reverse().forEach(function (ss) {
        var d = ss.started_at.slice(0, 10), best = 0;
        ss.sets.forEach(function (x) {
          if (x.exercise_id !== eid || x.weight == null) return;
          if (!heavy || x.weight > heavy.w) heavy = { w: x.weight, d: d };
          if (x.reps) best = Math.max(best, x.weight * (1 + x.reps / 30));
        });
        if (best) lastRm = { v: best, d: d };          // ends on the latest session
      });
      var chip = function (k, v, d) {
        var ic = k === 'Heaviest' ? ['weight', ACCENT.top] : ['trophy', ACCENT.rm];
        return '<span class="minitile"><span class="mt-k" style="color:' + ic[1] + '">' + icon(ic[0]) + k + '</span>' +
          '<span class="mt-v num">' + v + '</span><span class="mt-d">' + esc(d) + '</span></span>';
      };
      if (heavy) badges = '<div class="recchips side">' +
        chip('Heaviest', fmtN(heavy.w) + ' ' + S.unit, shortDate(heavy.d)) +
        (lastRm ? chip('Est. 1RM', fmtN(Math.round(lastRm.v * 2) / 2) + ' ' + S.unit, shortDate(lastRm.d)) : '') + '</div>';
    }
    var sheet = openSheet(e.name,
      '<div class="lasthead"><div class="tiny muted">' + lastTxt + '</div>' + badges + '</div>' + body +
      '<button class="btn btn-primary btn-block" id="save">Add set</button>' +
      '<button class="btn btn-ghost btn-block btn-sm" id="rmex" style="margin-top:10px">Remove this exercise from the session</button>');

    $('#save', sheet).addEventListener('click', function () {
      var v = {};
      if (e.tracking === 'duration') v.duration_s = val('dur', sheet);
      else if (e.tracking === 'cardio') {
        v.duration_s = val('dur', sheet) * 60;
        var dv = parseFloat(String(($('#dist', sheet) || {}).value || '').replace(',', '.'));
        if (!isNaN(dv)) v.distance = dv;
      } else if (e.tracking === 'reps') v.reps = val('reps', sheet);
      else { v.weight = val('w', sheet); v.reps = val('reps', sheet); }
      run(E.addSet(S.active.id, eid, v), function () { closeSheet(); trainActive(); });
    });
    $('#rmex', sheet).addEventListener('click', function () {
      run(E.removeFromSession(S.active.id, eid), function () { closeSheet(); trainActive(); });
    });
  }

  function stepper(id, value, step) {
    return '<div class="stepper">' +
      '<button type="button" data-step="' + id + '" data-d="-' + step + '">–</button>' +
      '<input id="' + id + '" inputmode="decimal" value="' + fmtN(value) + '">' +
      '<button type="button" data-step="' + id + '" data-d="' + step + '">+</button></div>';
  }
  function val(id, root) {
    var v = parseFloat(String((($('#' + id, root)) || {}).value || '').replace(',', '.'));
    return isNaN(v) ? 0 : v;
  }

  // ---------------------------------------------------------- sheets
  var sheetEl = null;
  function openSheet(title, html) {
    closeSheet();
    var bg = document.createElement('div');
    bg.className = 'sheet-bg';
    bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' +
      '<div class="sheet-head"><h2>' + esc(title) + '</h2>' +
      '<button class="x-close" data-x aria-label="Close">' + icon('close') + '</button></div>' +
      '<div class="sheet-body">' + html + '</div></div>';
    document.body.appendChild(bg);
    sheetEl = bg;
    bg.addEventListener('click', function (e) { if (e.target === bg) closeSheet(); });
    bg.querySelector('[data-x]').addEventListener('click', closeSheet);
    bg.querySelectorAll('[data-step]').forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = bg.querySelector('#' + b.dataset.step);
        var v = (parseFloat(String(inp.value).replace(',', '.')) || 0) + parseFloat(b.dataset.d);
        inp.value = fmtN(Math.max(0, v));
      });
    });
    return bg;
  }
  function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }

  // ---------------------------------------------------------- exercise picker
  function filterList(list, q, g) {
    var ql = q.toLowerCase().trim(), words = ql.split(/\s+/).filter(Boolean);
    var out = list.filter(function (e) {
      if (g !== 'All' && e.group !== g) return false;
      if (!words.length) return true;
      var hay = (e.name + ' ' + e.equipment + ' ' + e.primary.map(function (k) { return G.MUSCLES[k] || k; }).join(' ')).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) > -1; });
    });
    if (!ql) return out;
    // Best matches first: the name starts with what was typed, then contains it.
    var rank = function (e) { var n = e.name.toLowerCase(); return n.indexOf(ql) === 0 ? 0 : n.indexOf(ql) > -1 ? 1 : 2; };
    return out.map(function (e, i) { return [rank(e), i, e]; })
      .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  function groupChips(id, sel) {
    return '<div class="wrapchips" id="' + id + '" style="margin-bottom:12px">' +
      ['All'].concat(G.GROUPS).filter(function (g) {
        return g === 'All' || S.exercises.some(function (e) { return e.group === g; });
      }).map(function (g) {
        return '<button class="chip" data-g="' + esc(g) + '" aria-pressed="' + (g === sel) + '">' + esc(g === 'All' ? 'All Favorites' : g) + '</button>';
      }).join('') + '</div>';
  }
  function exRow(e, attr) {
    return '<button class="row" ' + attr + '="' + e.id + '">' +
      '<div class="thumb" data-anat="' + e.id + '"></div>' +
      '<div class="grow"><span class="title">' + esc(e.name) + '</span>' +
      '<span class="meta">' + esc(e.group) + ' · ' + esc(e.equipment) + '</span></div></button>';
  }

  /* Pick an exercise for the running session, or for a routine (onPick). */
  function pickExercise(onPick) {
    var q = '', g = S.pickGroup || 'All';   // the group used last time
    // Exercises already used come first: they're the likely picks.
    var used = {};
    S.sessions.slice(0, 30).forEach(function (s) { s.sets.forEach(function (x) { used[x.exercise_id] = (used[x.exercise_id] || 0) + 1; }); });
    var sheet = openSheet('Add exercise',
      '<div class="searchbar">' + icon('search') + '<input class="input" id="q" placeholder="Search name, muscle, equipment" autocomplete="off"></div>' +
      groupChips('gchips', g) + '<div class="card" id="exlist"></div>' +
      '<button class="btn btn-block btn-sm" id="impex" style="margin-top:12px">Add exercises from the library</button>');
    function draw() {
      var list = filterList(S.exercises, q, g);
      if (!q) list = list.slice().sort(function (a, b) { return (used[b.id] || 0) - (used[a.id] || 0); });
      var more = list.length - 80;
      list = list.slice(0, 80);
      $('#exlist', sheet).innerHTML = (list.length ? list.map(function (e) { return exRow(e, 'data-pick'); }).join('')
        : '<div class="empty"><p>No exercise matches that.</p></div>') +
        (more > 0 ? '<div class="libcount"><span>' + more + ' more — keep typing to narrow it down.</span></div>' : '');
      hydrateAnat($('#exlist', sheet));
      $('#exlist', sheet).querySelectorAll('[data-pick]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = +b.dataset.pick;
          closeSheet();
          if (typeof onPick === 'function') return onPick(id);
          run(E.addToPlan(S.active.id, id), function () { trainActive(); logSheet(id); });
        });
      });
    }
    $('#q', sheet).addEventListener('input', function (e) { q = e.target.value; draw(); });
    $('#gchips', sheet).querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () {
        g = S.pickGroup = b.dataset.g;
        $('#gchips', sheet).querySelectorAll('[data-g]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        draw();
      });
    });
    $('#impex', sheet).addEventListener('click', function () {
      importSheet(function () { pickExercise(onPick); });
    });
    draw();
  }

  // ================================================================ PROGRESS
  function rangeSince(d) {
    if (d >= 1500) return null;
    var n = new Date();
    if (d === 7) n.setDate(n.getDate() - 6);
    else if (d > 0) n.setDate(n.getDate() - d);
    return G.localISO(n).slice(0, 10);
  }

  function viewProgress() {
    S.statDays = E.settings().statDays;
    var r = E.stats(rangeSince(S.statDays));
    var days = r.days;
    var totalVol = days.reduce(function (a, d) { return a + d.volume; }, 0);
    var totalSets = days.reduce(function (a, d) { return a + d.sets; }, 0);
    setView(head('Progress', S.sessions.length + ' sessions logged') +
      '<div class="screen">' +
        '<div class="seg" id="range" style="margin-bottom:14px">' +
          [[0, 'Today'], [7, '7d'], [30, '30d'], [90, '90d'], [180, '6m'], [365, '1y'], [1500, 'All']].map(function (x) {
            return '<button data-d="' + x[0] + '" aria-pressed="' + (S.statDays === x[0]) + '">' + x[1] + '</button>';
          }).join('') + '</div>' +
        '<div class="stat-strip">' + stat('Volume', fmtLoad(totalVol)) + stat('Sessions', String(days.length)) + stat('Sets', String(totalSets)) + '</div>' +
        '<div class="section-title"><h2 id="c1t">' + ({ volume: 'Volume', reps: 'Reps', sets: 'Sets' })[S.mainMetric || 'volume'] + ' per day</h2><div class="rule"></div></div>' +
        '<div class="card"><div class="seg" id="mm" style="margin:12px 12px 0">' +
          [['volume', 'Volume'], ['reps', 'Reps'], ['sets', 'Sets']].map(function (m) {
            return '<button data-m="' + m[0] + '" aria-pressed="' + ((S.mainMetric || 'volume') === m[0]) + '">' + m[1] + '</button>';
          }).join('') + '</div>' +
        '<p class="tiny muted" style="margin:8px 16px 0">' + SAY[S.mainMetric || 'volume'] + '</p>' +
        '<div class="card-body chart-wrap" id="c1"></div>' +
          '<div id="pick" class="tiny muted" style="padding:0 16px 14px">Tap a point to see that day.</div></div>' +
        '<div class="section-title"><h2>Where the work landed</h2><div class="rule"></div></div>' +
        '<div class="card"><div class="card-body"><div class="anat-plate"><div class="anat-pair" id="heat"></div>' +
          '<div class="heat-scale"><span>Light</span><span class="bar"></span><span>Heavy</span></div>' +
          '<p class="tiny muted" style="margin:8px 0 0;text-align:center">' +
          (r.heat_metric === 'volume' ? 'Shaded by weight × reps per muscle. Bodyweight and timed work cannot register here.'
            : 'Shaded by working sets per muscle, assisting muscles counted at a third of a set.') + '</p></div></div></div>' +
        '<div class="section-title"><h2 id="rkt">' + { volume: 'Volume', top: 'Heaviest', rm: 'Est. 1RM' }[S.rank || 'volume'] + ' by exercise</h2><div class="rule"></div></div>' +
        '<div class="seg" id="rk" style="margin-bottom:10px">' +
          [['volume', 'Volume'], ['top', 'Heaviest'], ['rm', 'Est. 1RM']].map(function (m) {
            return '<button data-r="' + m[0] + '" aria-pressed="' + ((S.rank || 'volume') === m[0]) + '">' + m[1] + '</button>';
          }).join('') + '</div>' +
        '<div id="c2"></div>' +
        backupHtml() +
      '</div>');

    var mm = S.mainMetric || 'volume';
    $('#c1').appendChild(window.Charts.trend(days.map(function (d) {
      return { y: d[mm], label: shortDate(d.date), date: d.date, raw: d };
    }), {
      height: 160, accent: ACCENT[mm],
      onPick: function (i, p) {
        $('#pick').innerHTML = '<strong style="color:var(--chalk-2)">' + esc(dayName(p.date)) + '</strong> — <span class="num">' +
          fmtLoad(p.raw.volume) + '</span> · ' + p.raw.sets + ' sets · ' + p.raw.reps + ' reps';
      }
    }));
    $('#heat').appendChild(window.Anatomy.heat('front', r.heat));
    $('#heat').appendChild(window.Anatomy.heat('back', r.heat));
    // By exercise: one slim card each, ranked by volume, heaviest or est. 1RM.
    var idByName = {}, topW = {}, rmW = {};
    S.exercises.forEach(function (e) { idByName[e.name] = e.id; });
    var since = rangeSince(S.statDays);
    S.sessions.forEach(function (ss) {
      if (since && ss.started_at.slice(0, 10) < since) return;
      ss.sets.forEach(function (x) {
        if (x.weight == null) return;
        var n = ex(x.exercise_id).name;
        topW[n] = Math.max(topW[n] || 0, x.weight);
        if (x.reps) rmW[n] = Math.max(rmW[n] || 0, x.weight * (1 + x.reps / 30));
      });
    });
    var rk = S.rank || 'volume';
    function drawList() {
      var val = function (x) { return rk === 'top' ? (topW[x.name] || 0) : rk === 'rm' ? (rmW[x.name] || 0) : x.volume; };
      var list = r.by_exercise.slice().sort(function (a, b) { return val(b) - val(a) || b.sets - a.sets; });
      var maxV = Math.max.apply(null, list.map(val).concat([1]));
      $('#c2').innerHTML = list.map(function (x) {
        var id = idByName[x.name], v = val(x);
        var txt = v > 0 ? (rk === 'volume' ? fmtLoad(v) : fmtN(Math.round(v * 2) / 2) + ' ' + S.unit)
          : (x.seconds ? fmtDur(x.seconds) : (x.reps ? x.reps + ' reps' : x.sets + ' sets'));
        return '<button class="exbar"' + (id ? ' data-exb="' + id + '"' : ' disabled') + '>' +
          '<span class="thumb sm"' + (id ? ' data-anat="' + id + '"' : '') + '></span>' +
          '<span class="exbar-mid"><span class="exbar-name">' + esc(x.name) + '</span>' +
            '<span class="exbar-track"><i style="background:' + ACCENT[rk] + ';width:' + (v > 0 ? Math.max(2, v / maxV * 100) : 0) + '%"></i></span></span>' +
          '<span class="exbar-val num">' + esc(txt) + '</span><span class="exbar-chev">›</span></button>';
      }).join('') || '<div class="empty"><p>Nothing trained in this window.</p></div>';
      var cap = document.createElement('div');
      cap.className = 'tiny muted'; cap.style.padding = '6px 2px 0';
      cap.textContent = SAY[rk] + ' · Tap an exercise to open its card.';
      $('#c2').appendChild(cap);
      hydrateAnat($('#c2'));
      $('#c2').querySelectorAll('[data-exb]').forEach(function (b) {
        b.addEventListener('click', function () { exerciseSheet(+b.dataset.exb); });
      });
    }
    $('#rk').querySelectorAll('[data-r]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.rank = rk = b.dataset.r;
        $('#rk').querySelectorAll('[data-r]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        $('#rkt').textContent = { volume: 'Volume', top: 'Heaviest', rm: 'Est. 1RM' }[rk] + ' by exercise';
        tintSeg($('#rk'), 'data-r');
        drawList();
    tintSeg($('#mm'), 'data-m'); tintSeg($('#rk'), 'data-r');
      });
    });
    drawList();
    tintSeg($('#mm'), 'data-m'); tintSeg($('#rk'), 'data-r');
    $('#mm').querySelectorAll('[data-m]').forEach(function (b) {
      b.addEventListener('click', function () { S.mainMetric = b.dataset.m; var y = window.scrollY; viewProgress(); window.scrollTo(0, y); });
    });
    $('#range').querySelectorAll('[data-d]').forEach(function (b) {
      b.addEventListener('click', function () { E.setSetting('statDays', +b.dataset.d).then(viewProgress); });
    });
    wireBackup();
  }

  function sessionCard(s) {
    return '<button class="card row" data-sess="' + s.id + '" style="margin-top:10px">' +
      '<div class="grow"><span class="title">' + esc(s.title || 'Session') + '</span>' +
      '<span class="meta">' + esc(relDay(s.started_at)) + ' · ' + s.set_count + ' sets' +
      (sessionLen(s) ? ' · ' + sessionLen(s) : '') + '</span></div>' +
      '<span class="val">' + (s.volume ? fmtLoad(s.volume) : '—') + '</span></button>';
  }
  function wireSessCards(root) {
    root.querySelectorAll('[data-sess]').forEach(function (b) {
      b.addEventListener('click', function () { sessionSheet(+b.dataset.sess); });
    });
  }

  function sessionSheet(id) {
    var s = E.session(id);
    if (!s) return;
    var order = [], groups = {};
    s.sets.forEach(function (x) {
      if (!groups[x.exercise_id]) { groups[x.exercise_id] = []; order.push(x.exercise_id); }
      groups[x.exercise_id].push(x);
    });
    var sheet = openSheet(s.title || 'Session',
      '<p class="tiny muted" style="margin:0 0 14px">' + esc(dayName(s.started_at)) + ' · ' + s.set_count + ' sets · ' + fmtLoad(s.volume) +
        (sessionLen(s) ? ' · ' + sessionLen(s) : '') + (s.seconds ? ' · ' + fmtDur(s.seconds) + ' under tension' : '') + '</p>' +
      order.map(function (eid) {
        return '<div class="card" style="margin-bottom:10px"><div class="card-head"><h3>' + esc(ex(eid).name) + '</h3></div>' +
          groups[eid].map(function (x, i) { return setLine(x, i, false); }).join('') + '</div>';
      }).join('') +
      '<button class="btn btn-danger btn-block btn-sm" id="delsess">Delete this session</button>');
    $('#delsess', sheet).addEventListener('click', function () {
      if (!confirm('Delete this session permanently?')) return;
      run(E.deleteSession(id), function () { closeSheet(); toast('Session deleted'); refreshTab(); });
    });
  }

  // ================================================================ BACKUP & SETTINGS
  function backupHtml() {
    var st = E.settings();
    return '<div class="section-title"><h2>Backup</h2><div class="rule"></div></div>' +
      '<div class="card"><div class="card-body stack">' +
        '<p class="tiny muted" style="margin:0">Your training lives on this phone only. Export it to Excel to keep a copy: ' +
          'save it to the phone, or share it to Google Drive, email, or anywhere else.</p>' +
        '<button class="btn btn-block btn-primary" id="xsave">' + icon('save') + 'Save Excel to this phone</button>' +
        '<button class="btn btn-block" id="xshare">' + icon('share') + 'Share Excel (Drive, email…)</button>' +
        '<button class="btn btn-block btn-ghost" id="impbtn">Import a training log</button>' +
        '<input type="file" id="impfile" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>' +
        '<p class="tiny muted" id="impnote" style="margin:0">Takes a Gym Log Excel export, a Gymlog web CSV or a GymRun log. ' +
          'Days already on this phone are skipped.</p>' +
      '</div></div>' +
      '<div class="section-title"><h2>Settings</h2><div class="rule"></div></div>' +
      '<div class="card"><div class="card-body stack">' +
        '<div><span class="tiny muted">Units (labels only)</span><div class="seg" id="unit" style="margin-top:6px">' +
          ['kg', 'lb'].map(function (u) { return '<button data-u="' + u + '" aria-pressed="' + (st.unit === u) + '">' + u + '</button>'; }).join('') + '</div></div>' +
        '<div><span class="tiny muted">Body map shading</span><div class="seg" id="heatm" style="margin-top:6px">' +
          [['sets', 'Working sets'], ['volume', 'Weight × reps']].map(function (h) { return '<button data-h="' + h[0] + '" aria-pressed="' + (st.heat === h[0]) + '">' + h[1] + '</button>'; }).join('') + '</div></div>' +
        '<button class="btn btn-sm btn-ghost btn-block" id="wipe" style="color:var(--flame)">Delete all my data</button>' +
      '</div></div>' +
      '<p class="tiny muted" style="margin:16px 2px 0;line-height:1.5">Gym Log · everything stays on this phone, no account. ' +
        'Exercise data: exercises-dataset © Hasan Emir Yıldırım, MIT licence. Exercise pictures © Gym visual — https://gymvisual.com/ (private use).</p>';
  }

  function wireBackup() {
    $('#xsave').addEventListener('click', function () { exportExcel('save'); });
    $('#xshare').addEventListener('click', function () { exportExcel('share'); });
    var inp = $('#impfile');
    $('#impbtn').addEventListener('click', function () { inp.value = ''; inp.click(); });
    inp.addEventListener('change', function () { if (inp.files && inp.files[0]) importFile(inp.files[0]); });
    $('#unit').querySelectorAll('[data-u]').forEach(function (b) {
      b.addEventListener('click', function () { E.setSetting('unit', b.dataset.u).then(function () { refresh(); viewProgress(); }); });
    });
    $('#heatm').querySelectorAll('[data-h]').forEach(function (b) {
      b.addEventListener('click', function () { E.setSetting('heat', b.dataset.h).then(viewProgress); });
    });
    $('#wipe').addEventListener('click', function () {
      if (!confirm('Delete every session, set, routine and your own exercises from this phone?')) return;
      if (!confirm('This cannot be undone. Export to Excel first if you want a copy. Delete everything?')) return;
      artCache = {};
      run(E.reset(), function () { toast('All data deleted'); S.tab = 'train'; go('train'); });
    });
  }

  // ---------------------------------------------------------- Excel
  function fileStamp() { return G.localISO().slice(0, 16).replace('T', '_').replace(':', 'h'); }

  /* A real .xlsx with three sheets: every set, every session, a summary per exercise. */
  function buildWorkbook() {
    var wb = new window.ExcelJS.Workbook();
    wb.creator = 'Gym Log';
    wb.created = new Date();
    var head = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD93B22' } } };
    function sheet(name, cols, rows) {
      var ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.columns = cols;
      ws.getRow(1).eachCell(function (c) { c.font = head.font; c.fill = head.fill; });
      rows.forEach(function (r) { ws.addRow(r); });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
      return ws;
    }
    function day(iso) { var p = iso.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
    var u = S.unit;

    sheet('Sets', [
      { header: 'Date', key: 'Date', width: 12, style: { numFmt: 'yyyy-mm-dd' } },
      { header: 'Time', key: 'Time', width: 10 },
      { header: 'Session start', key: 'Session start', width: 13 },
      { header: 'Routine', key: 'Routine', width: 18 },
      { header: 'Exercise', key: 'Exercise', width: 34 },
      { header: 'Set', key: 'Set', width: 6 },
      { header: 'Weight', key: 'Weight', width: 9 },
      { header: 'Reps', key: 'Reps', width: 7 },
      { header: 'Duration', key: 'Duration', width: 10 },
      { header: 'Distance', key: 'Distance', width: 10 },
      { header: 'Note', key: 'Note', width: 20 },
      { header: 'Volume', key: 'Volume', width: 10 }
    ], E.exportRows().map(function (r) { var o = Object.assign({}, r); o.Date = day(r.Date); return o; }));

    sheet('Sessions', [
      { header: 'Date', key: 'date', width: 12, style: { numFmt: 'yyyy-mm-dd' } },
      { header: 'Session', key: 'title', width: 22 },
      { header: 'Start', key: 'start', width: 8 },
      { header: 'End', key: 'end', width: 8 },
      { header: 'Minutes', key: 'min', width: 9 },
      { header: 'Exercises', key: 'ex', width: 10 },
      { header: 'Sets', key: 'sets', width: 7 },
      { header: 'Reps', key: 'reps', width: 7 },
      { header: 'Volume (' + u + ')', key: 'vol', width: 13 }
    ], S.sessions.slice().reverse().map(function (s) {
      var m = s.ended_at ? Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000) : null;
      var exs = {}; s.sets.forEach(function (x) { exs[x.exercise_id] = 1; });
      return { date: day(s.started_at), title: s.title || 'Session', start: clock(s.started_at), end: s.ended_at ? clock(s.ended_at) : '',
               min: m > 0 ? m : null, ex: Object.keys(exs).length, sets: s.set_count, reps: s.reps, vol: s.volume };
    }));

    var st = E.stats(null), sessCount = {};
    S.sessions.forEach(function (s) {
      var seen = {};
      s.sets.forEach(function (x) { var n = ex(x.exercise_id).name; if (!seen[n]) { seen[n] = 1; sessCount[n] = (sessCount[n] || 0) + 1; } });
    });
    sheet('Exercises', [
      { header: 'Exercise', key: 'n', width: 34 },
      { header: 'Sessions', key: 's', width: 10 },
      { header: 'Sets', key: 'sets', width: 7 },
      { header: 'Reps', key: 'reps', width: 7 },
      { header: 'Volume (' + u + ')', key: 'vol', width: 13 },
      { header: 'Best set', key: 'best', width: 14 },
      { header: 'Heaviest (' + u + ')', key: 'top', width: 13 },
      { header: 'Time (s)', key: 'secs', width: 9 }
    ], st.by_exercise.map(function (x) {
      var b = st.best[x.name];
      return { n: x.name, s: sessCount[x.name] || 0, sets: x.sets, reps: x.reps, vol: x.volume,
               best: b ? fmtN(b.weight) + ' × ' + b.reps : '', top: b ? b.top_weight : null, secs: x.seconds || null };
    }));
    return wb;
  }

  function b64(buf) {
    var bytes = new Uint8Array(buf), s = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }

  function exportExcel(mode) {
    if (!E.exportRows().length) return toast('Nothing to export yet — log a session first.');
    var name = 'gymlog-' + fileStamp() + '.xlsx';
    var MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    toast('Preparing Excel…');
    buildWorkbook().xlsx.writeBuffer().then(function (buf) {
      if (!native) {
        // Browser: download, or the browser's own share sheet.
        var file = new File([buf], name, { type: MIME });
        if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] }))
          return navigator.share({ files: [file], title: 'Gym Log export' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(file); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        return toast('Downloaded ' + name);
      }
      var data = b64(buf);
      if (mode === 'save') {
        // Documents/Gymlog on the phone, visible in the Files app.
        return ensureStoragePermission().then(function () {
          return FS.writeFile({ path: 'Gymlog/' + name, data: data, directory: 'DOCUMENTS', recursive: true });
        }).then(function () { toast('Saved to Documents/Gymlog/' + name); });
      }
      // Share: Drive, Gmail and any email app, WhatsApp… whatever the phone offers.
      return FS.writeFile({ path: name, data: data, directory: 'CACHE' }).then(function (w) {
        return SHARE.share({ title: 'Gym Log export', text: 'My Gym Log training log (Excel).', files: [w.uri], dialogTitle: 'Send the Excel file to…' });
      });
    }).catch(function (e) {
      if (e && /cancel/i.test(String(e.message || e))) return;
      toast('Could not export: ' + (e && e.message ? e.message : e));
    });
  }

  /* Only Android 9 and older ask for this; newer phones save without it. */
  function ensureStoragePermission() {
    if (!FS || !FS.checkPermissions) return Promise.resolve();
    return FS.checkPermissions().then(function (p) {
      if (p.publicStorage === 'granted') return;
      return FS.requestPermissions().then(function (q) {
        if (q.publicStorage !== 'granted') throw new Error('storage permission was refused');
      });
    }, function () {});
  }

  function importFile(f) {
    var note = $('#impnote');
    note.textContent = 'Reading ' + f.name + '…';
    var isX = /\.xlsx$/i.test(f.name) || /spreadsheetml/.test(f.type);
    var read = isX ? f.arrayBuffer().then(readXlsx) : f.text().then(G.parseCSV);
    read.then(function (rows) {
      if (!rows.length || !('Date' in rows[0]) || !('Exercise' in rows[0]))
        throw new Error('That file needs Date and Exercise columns.');
      return E.importRows(rows);
    }).then(function (r) {
      refresh();
      var bits = [r.imported + ' sets imported'];
      if (r.sessions) bits.push(r.sessions + ' sessions');
      if (r.skipped) bits.push(r.skipped + ' already on this phone');
      toast(r.imported ? 'Imported ' + r.imported + ' sets' : 'Nothing new to import');
      viewProgress();
      var n2 = $('#impnote');
      if (n2) n2.textContent = bits.join(' · ') + (r.unknown.length
        ? '. Added as your own exercises (not in the library): ' + r.unknown.slice(0, 6).join(', ') +
          (r.unknown.length > 6 ? '…' : '') + ' — set their muscles under Exercises.' : '.');
    }).catch(function (e) { note.textContent = e.message; toast(e.message); });
  }

  function readXlsx(buf) {
    var wb = new window.ExcelJS.Workbook();
    return wb.xlsx.load(buf).then(function () {
      var ws = wb.getWorksheet('Sets') || wb.worksheets[0];
      if (!ws) return [];
      var head = [], rows = [];
      ws.getRow(1).eachCell({ includeEmpty: true }, function (c, i) { head[i] = String(c.value == null ? '' : c.value).trim(); });
      ws.eachRow(function (row, n) {
        if (n === 1) return;
        var o = {};
        head.forEach(function (h, i) {
          if (!h) return;
          var v = row.getCell(i).value;
          if (v && typeof v === 'object' && v.result !== undefined) v = v.result;     // formula
          if (v instanceof Date) {
            v = h === 'Time'
              ? ('0' + v.getUTCHours()).slice(-2) + ':' + ('0' + v.getUTCMinutes()).slice(-2) + ':' + ('0' + v.getUTCSeconds()).slice(-2)
              : v.toISOString().slice(0, 10);
          }
          o[h] = v == null ? '' : v;
        });
        rows.push(o);
      });
      return rows;
    });
  }

  // ================================================================ EXERCISES
  function viewLibrary() {
    setView(head('Exercises', S.exercises.length + ' in your collection') +
      '<div class="screen">' +
        '<div class="searchbar">' + icon('search') + '<input class="input" id="lq" placeholder="Search name, muscle, equipment" value="' + esc(S.exFilter) + '"></div>' +
        groupChips('lg', S.exGroup) +
        '<div class="card" id="llist"></div>' +
        '<button class="btn btn-block" id="limport" style="margin-top:12px">' + icon('plus') + 'Add exercises</button>' +
        '<p class="tiny muted" style="margin:6px 2px 0;text-align:center">Pick from the ' + E.allExercises().length +
          ' exercises in the library. Only what you choose is added.</p>' +
      '</div>');
    function draw() {
      var list = filterList(S.exercises, S.exFilter, S.exGroup);
      var more = list.length - 150;
      list = list.slice(0, 150);
      $('#llist').innerHTML = (list.length ? list.map(function (e) { return exRow(e, 'data-ex'); }).join('')
        : '<div class="empty"><p>Nothing matches that search.</p></div>') +
        (more > 0 ? '<div class="libcount"><span>' + more + ' more — search or pick a group to narrow it down.</span></div>' : '');
      hydrateAnat($('#llist'));
      $('#llist').querySelectorAll('[data-ex]').forEach(function (b) {
        b.addEventListener('click', function () { exerciseSheet(+b.dataset.ex); });
      });
    }
    $('#lq').addEventListener('input', function (e) { S.exFilter = e.target.value; draw(); });
    $('#lg').querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.exGroup = b.dataset.g;
        $('#lg').querySelectorAll('[data-g]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        draw();
      });
    });
    $('#limport').addEventListener('click', function () { importSheet(); });
    draw();
  }

  /* Add exercises: browse the whole library; tick the box to add, tap the row to
     open its card. Closing the card lands back here, same scroll, same ticks. */
  function importSheet(after) {
    var sheet = openSheet('Add exercises',
      '<div class="searchbar">' + icon('search') +
        '<input class="input" id="iq" placeholder="Search the library" autocomplete="off"></div>' +
      '<div class="wrapchips" id="igroups" style="margin-bottom:12px"></div>' +
      '<div class="card" id="ilist"></div>' +
      '<div class="import-bar"><button class="btn btn-primary btn-block" id="iadd" disabled>' +
        'Select exercises to add</button></div>');
    var chosen = {}, q = '', g = 'All';
    var mine = {}; S.exercises.forEach(function (e) { mine[e.id] = 1; });
    var pool = E.allExercises().filter(function (e) { return !mine[e.id]; });
    function count() { return Object.keys(chosen).length; }
    function bar() {
      var n = count(), b = $('#iadd', sheet);
      b.disabled = !n;
      b.textContent = n ? 'Add ' + n + ' exercise' + (n > 1 ? 's' : '') + ' to my collection' : 'Select exercises to add';
    }
    function draw() {
      var list = pool.filter(function (e) {
        return (g === 'All' || e.group === g) &&
          (!q || e.name.toLowerCase().indexOf(q) > -1 || e.equipment.toLowerCase().indexOf(q) > -1);
      });
      var more = list.length - 100;
      list = list.slice(0, 100);
      $('#ilist', sheet).innerHTML = (list.length ? list.map(function (e) {
        return '<div class="row irow" data-irow="' + e.id + '" aria-pressed="' + !!chosen[e.id] + '">' +
          '<button class="irowmain" data-open="' + e.id + '" aria-label="Open ' + esc(e.name) + '">' +
          '<div class="thumb" data-anat="' + e.id + '"></div>' +
          '<div class="grow"><span class="title">' + esc(e.name) + '</span>' +
          '<span class="meta">' + esc(e.group) + ' · ' + esc(e.equipment) + '</span></div></button>' +
          '<button class="tick" data-imp="' + e.id + '" role="checkbox" aria-checked="' + !!chosen[e.id] +
          '" aria-label="Add ' + esc(e.name) + '"></button></div>';
      }).join('') : '<div class="empty"><p>Nothing matches that.</p></div>') +
        (more > 0 ? '<div class="libcount"><span>' + more + ' more — search or pick a group.</span></div>' : '');
      hydrateAnat($('#ilist', sheet));
      function mark(id) {
        var row = $('#ilist', sheet).querySelector('[data-irow="' + id + '"]');
        if (!row) return;
        row.setAttribute('aria-pressed', chosen[id] ? 'true' : 'false');
        row.querySelector('.tick').setAttribute('aria-checked', chosen[id] ? 'true' : 'false');
      }
      function toggle(id) { if (chosen[id]) delete chosen[id]; else chosen[id] = 1; mark(id); bar(); }
      $('#ilist', sheet).querySelectorAll('[data-imp]').forEach(function (b) {
        b.addEventListener('click', function () { toggle(+b.dataset.imp); });
      });
      $('#ilist', sheet).querySelectorAll('[data-open]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = +b.dataset.open, hold = sheet;
          hold.style.visibility = 'hidden'; hold.style.pointerEvents = 'none';
          sheetEl = null;
          exerciseSheet(id, { preview: true, selected: function () { return !!chosen[id]; },
            toggle: function () { toggle(id); } });
          var card = sheetEl;
          var mo = new MutationObserver(function () {
            if (document.body.contains(card)) return;
            mo.disconnect();
            hold.style.visibility = ''; hold.style.pointerEvents = '';
            sheetEl = hold;
          });
          mo.observe(document.body, { childList: true });
        });
      });
    }
    var groups = ['All'].concat(Array.from(new Set(pool.map(function (e) { return e.group; }))));
    $('#igroups', sheet).innerHTML = groups.map(function (x) {
      return '<button class="chip" data-g="' + esc(x) + '" aria-pressed="' + (x === 'All') + '">' + esc(x) + '</button>';
    }).join('');
    $('#igroups', sheet).querySelectorAll('[data-g]').forEach(function (b) {
      b.addEventListener('click', function () {
        g = b.dataset.g;
        $('#igroups', sheet).querySelectorAll('[data-g]').forEach(function (o) {
          o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
        });
        draw();
      });
    });
    $('#iq', sheet).addEventListener('input', function (e) { q = e.target.value.toLowerCase(); draw(); });
    $('#iadd', sheet).addEventListener('click', function () {
      var ids = Object.keys(chosen).map(Number);
      $('#iadd', sheet).disabled = true;
      run(E.addToCollection(ids), function (n) {
        toast(n + ' exercise' + (n === 1 ? '' : 's') + ' added');
        closeSheet();
        if (typeof after === 'function') after(); else refreshTab();
      });
    });
    draw();
  }

  /* The exercise's card: animation, body figures, how-to, your progress. */
  function exerciseSheet(id, opt) {
    opt = opt || {};
    var e = ex(id);
    var names = function (arr) { return arr.map(function (k) { return G.MUSCLES[k] || k; }).join(', ') || '—'; };
    var sheet = openSheet(e.name,
      '<div id="demo"></div>' +
      '<div class="anat-plate" style="margin-bottom:16px"><div class="anat-pair" id="bigfig"></div></div>' +
      '<div class="card"><div class="row"><div class="grow"><span class="meta">Target</span><span class="title">' + esc(names(e.primary)) + '</span></div></div>' +
        '<div class="row"><div class="grow"><span class="meta">Assisting</span><span class="title">' + esc(names(e.secondary)) + '</span></div></div>' +
        '<div class="row"><div class="grow"><span class="meta">Equipment</span><span class="title">' + esc(e.equipment) + '</span></div></div></div>' +
      (e.instructions && e.instructions.length ? '<details class="howto" open style="margin-top:12px"><summary>How to do it</summary><ol>' +
        e.instructions.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol></details>' : '') +
      '<div class="section-title"><h2>Your progress</h2><div class="rule"></div></div>' +
      '<div class="card"><div class="card-body chart-wrap" id="exc"></div>' +
      '<div id="exs" class="tiny muted" style="padding:0 16px 14px"></div></div>' +
      '<div class="cardfoot">' +
        (opt.preview ? '<button class="btn btn-primary btn-sm" id="selpick"></button>'
          : S.byId[id] ? '<button class="btn btn-ghost btn-sm" id="unpick">Remove from my collection</button>' : '<span></span>') +
      '</div>');

    $('#bigfig', sheet).appendChild(window.Anatomy.figure('front', e.primary, e.secondary));
    $('#bigfig', sheet).appendChild(window.Anatomy.figure('back', e.primary, e.secondary));
    var lg = document.createElement('div');
    lg.className = 'anat-legend';
    lg.innerHTML = '<span><i class="sw sw-p"></i>Target</span><span><i class="sw sw-s"></i>Assisting</span>';
    $('#bigfig', sheet).appendChild(lg);

    // Shown at its real 180×180 so it stays sharp. No file → no box.
    artUrl(e, 'gif').then(function (src) {
      var d = $('#demo', sheet);
      if (!d || !src) return;
      d.innerHTML = '<div class="demo"><img alt="' + esc(e.name) + '" width="180" height="180" src="' + esc(src) + '"></div>' +
        (e.credit ? '<p class="credit">© Gym visual — https://gymvisual.com/</p>' : '');
      d.querySelector('img').onerror = function () { d.innerHTML = ''; };
    });

    if ($('#selpick', sheet)) {
      var sp = $('#selpick', sheet);
      var paint = function () { sp.textContent = opt.selected() ? 'Selected ✓ (tap to undo)' : 'Add to my selection'; };
      paint();
      sp.addEventListener('click', function () { opt.toggle(); paint(); });
    }
    if ($('#unpick', sheet)) $('#unpick', sheet).addEventListener('click', function () {
      run(E.removeFromCollection(id), function () {
        toast('Removed from your lists. It is not deleted, and anything logged with it stays.');
        closeSheet();
        refreshTab();
      });
    });

    var r = E.stats(null, id), days = r.days;
    // per session day: heaviest weight and best estimated 1RM (Epley: w × (1 + reps/30))
    var top = {}, rm = {};
    E.sessions().forEach(function (s) {
      var d = s.started_at.slice(0, 10);
      s.sets.forEach(function (x) {
        if (x.exercise_id !== id || x.weight == null) return;
        top[d] = Math.max(top[d] || 0, x.weight);
        if (x.reps) rm[d] = Math.max(rm[d] || 0, x.weight * (1 + x.reps / 30));
      });
    });
    days.forEach(function (d) { d.top = top[d.date] || 0; d.rm = rm[d.date] || 0; });
    var weighted = e.tracking === 'weight_reps' && Object.keys(top).length;
    var cm = 'volume';
    function drawCard() {
      var pts = days.map(function (d) {
        var y = cm === 'top' ? (top[d.date] || 0) : cm === 'rm' ? Math.round((rm[d.date] || 0) * 10) / 10
              : e.tracking === 'weight_reps' ? d.volume : (e.tracking === 'reps' ? d.reps : d.seconds);
        return { y: y, label: shortDate(d.date), date: d.date };
      });
      var box = $('#exc', sheet); box.innerHTML = '';
      box.appendChild((cm === 'rm' ? window.Charts.columns : window.Charts.trend)(pts, { height: 140, accent: ACCENT[cm] }));
      var u = $('#excu', sheet);
      if (u) u.textContent = SAY[cm];
    }
    if (weighted) {
      var seg = document.createElement('div');
      seg.className = 'seg'; seg.style.margin = '12px 12px 0';
      seg.innerHTML = [['volume', 'Volume'], ['top', 'Heaviest'], ['rm', 'Est. 1RM']].map(function (m) {
        return '<button data-c="' + m[0] + '" aria-pressed="' + (m[0] === 'volume') + '">' + m[1] + '</button>';
      }).join('');
      $('#exc', sheet).parentNode.insertBefore(seg, $('#exc', sheet));
      tintSeg(seg, 'data-c');
      var cap = document.createElement('div');
      cap.id = 'excu'; cap.className = 'tiny muted'; cap.style.padding = '8px 16px 0';
      $('#exc', sheet).parentNode.insertBefore(cap, $('#exc', sheet));
      tintSeg(seg, 'data-c');
      seg.querySelectorAll('[data-c]').forEach(function (b) {
        b.addEventListener('click', function () {
          cm = b.dataset.c;
          seg.querySelectorAll('[data-c]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
          tintSeg(seg, 'data-c');
          drawCard();
        });
      });
    }
    var tiles = document.createElement('div');
    tiles.innerHTML = statTiles(e, days);
    $('#exc', sheet).parentNode.insertBefore(tiles, $('#exc', sheet));
    drawCard();
    var best = r.best[e.name];
    $('#exs', sheet).innerHTML = days.length
      ? (best ? 'Best set <span class="num">' + fmtN(best.weight) + ' ' + S.unit + ' × ' + best.reps + '</span> · ' : '') + days.length + ' sessions'
      : 'No history for this exercise yet.';
  }

  /* Three small tiles under the chart's caption: trend (last 4 sessions vs the
     4 before), heaviest ever (first day lifted), best estimated 1RM. */
  function statTiles(e, days) {
    if (days.length < 2) return '';
    var weighted = e.tracking === 'weight_reps' && days.some(function (d) { return d.top > 0; });
    var key = weighted ? 'volume' : e.tracking === 'reps' ? 'reps' : 'seconds';
    var n = Math.min(4, Math.floor(days.length / 2));
    var avg = function (a) { return a.reduce(function (t, d) { return t + (d[key] || 0); }, 0) / a.length; };
    var now = avg(days.slice(-n)), before = avg(days.slice(-2 * n, -n));
    var pct = before > 0 ? Math.round((now - before) / before * 100) : 0;
    var dir = pct >= 3 ? 'up' : pct <= -3 ? 'down' : 'flat';
    var tile = function (ic, color, k, v, sub) {
      return '<div class="stile"><span class="stile-k" style="color:' + color + '">' + icon(ic) + esc(k) + '</span>' +
        '<span class="stile-v num">' + v + '</span><span class="stile-d">' + esc(sub) + '</span></div>';
    };
    var out = tile(dir, ACCENT.volume, (weighted ? 'Volume' : key === 'reps' ? 'Reps' : 'Time') + ' trend',
      (pct > 0 ? '+' : '') + pct + '%', 'last ' + n + ' vs ' + n + ' before');
    if (weighted) {
      // heaviest ever (first day lifted) and the latest estimated 1RM
      var h = null, b = null;
      days.forEach(function (d) {
        if (d.top > 0 && (!h || d.top > h.v)) h = { v: d.top, d: d.date };
        if (d.rm > 0) b = { v: d.rm, d: d.date };
      });
      if (h) out += tile('weight', ACCENT.top, 'Heaviest', fmtN(h.v) + ' ' + S.unit, shortDate(h.d));
      if (b) out += tile('trophy', ACCENT.rm, 'Est. 1RM', fmtN(Math.round(b.v * 2) / 2) + ' ' + S.unit, shortDate(b.d));
    }
    return '<div class="stiles">' + out + '</div>';
  }

  /* Create (id null) or edit an exercise: fields, your own picture, delete. */
  function editExercise(id, after) {
    var e = id ? ex(id) : { name: '', group: 'Other', equipment: 'None', tracking: 'weight_reps', primary: [], secondary: [] };
    var keys = Object.keys(G.MUSCLES);
    var opt = function (list, sel) {
      return list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
    };
    var equip = G.EQUIPMENT.indexOf(e.equipment) > -1 ? G.EQUIPMENT : G.EQUIPMENT.concat([e.equipment]);
    var chips = function (chosen) {
      return keys.map(function (k) {
        return '<button type="button" class="chip" data-m="' + k + '" aria-pressed="' + (chosen.indexOf(k) > -1) + '">' + esc(G.MUSCLES[k]) + '</button>';
      }).join('');
    };
    var tr = [['weight_reps', 'Weight × reps'], ['reps', 'Reps only'], ['duration', 'Time held'], ['cardio', 'Cardio (minutes + km)']];
    var edited = id && id < G.CUSTOM_BASE && E.db.edits[id];
    var sheet = openSheet(id ? 'Edit exercise' : 'New exercise',
      '<div class="field"><label>Name</label><input class="input" id="exname" value="' + esc(e.name) + '" placeholder="e.g. Cable pullover"></div>' +
      '<div class="log-grid">' +
        '<div class="field"><label>Group</label><select class="input" id="exgroup">' + opt(G.GROUPS, e.group) + '</select></div>' +
        '<div class="field"><label>Equipment</label><select class="input" id="exequip">' + opt(equip, e.equipment) + '</select></div></div>' +
      '<div class="field"><label>Measured as</label><select class="input" id="extrack">' +
        tr.map(function (t) { return '<option value="' + t[0] + '"' + (e.tracking === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Target muscles</label><div class="wrapchips" id="exprim">' + chips(e.primary) + '</div></div>' +
      '<div class="field"><label>Assisting muscles</label><div class="wrapchips" id="exsec">' + chips(e.secondary) + '</div></div>' +
      '<button class="btn btn-primary btn-block" id="exsave">' + (id ? 'Save changes' : 'Create exercise') + '</button>' +
      (edited ? '<button class="btn btn-ghost btn-block btn-sm" id="exreset" style="margin-top:8px">Undo my changes (back to the library version)</button>' : '') +
      (id ? '<div class="section-title"><h2>Your picture</h2><div class="rule"></div></div>' +
        '<div class="card"><div class="card-body stack">' +
          '<p class="tiny muted" style="margin:0">Replaces the standard picture for this exercise.</p>' +
          '<button class="btn btn-sm" id="upcam">Take photo</button>' +
          '<button class="btn btn-sm" id="upthumb">Choose from gallery</button>' +
          '<button class="btn btn-sm" id="upgif">Use a GIF animation</button>' +
          (e.art ? '<button class="btn btn-sm btn-ghost" id="upclear">Back to the standard picture</button>' : '') +
          '<input type="file" id="upfilecam" accept="image/*" capture="environment" hidden>' +
          '<input type="file" id="upfile" accept="image/*" hidden>' +
          '<input type="file" id="upfilegif" accept="image/gif" hidden>' +
        '</div></div>' +
        '<div class="section-title"><h2>Delete</h2><div class="rule"></div></div>' +
        '<div class="card"><div class="card-body stack">' +
          '<p class="tiny muted" style="margin:0">' + (E.usage(id)
            ? 'It has ' + E.usage(id) + ' logged sets. They stay in your history under its name.'
            : 'Nothing has been logged with it yet.') + ' It leaves every list and routine.' +
            (id < G.CUSTOM_BASE ? ' You can bring library exercises back from Progress → Settings.' : '') + '</p>' +
          '<button class="btn btn-danger btn-block btn-sm" id="exdel">Delete this exercise</button>' +
        '</div></div>' : ''));

    ['#exprim', '#exsec'].forEach(function (sel) {
      $(sel, sheet).querySelectorAll('[data-m]').forEach(function (b) {
        b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
      });
    });
    function picked(sel) {
      return Array.from($(sel, sheet).querySelectorAll('[aria-pressed="true"]')).map(function (b) { return b.dataset.m; });
    }
    $('#exsave', sheet).addEventListener('click', function () {
      var f = { name: $('#exname', sheet).value, group: $('#exgroup', sheet).value, equipment: $('#exequip', sheet).value,
                tracking: $('#extrack', sheet).value, primary: picked('#exprim'), secondary: picked('#exsec') };
      var p;
      try { p = id ? E.updateExercise(id, f) : E.createExercise(f); } catch (er) { return toast(er.message); }
      run(p, function (newId) {
        closeSheet();
        toast(id ? 'Exercise updated' : 'Exercise created');
        if (typeof after === 'function') return after(id || newId);
        refreshTab();
      });
    });
    if ($('#exreset', sheet)) $('#exreset', sheet).addEventListener('click', function () {
      run(E.resetExercise(id), function () { closeSheet(); toast('Back to the library version'); refreshTab(); });
    });
    if (!id) return;

    function save(kind, dataUrl) {
      run(E.setArt(id, kind, dataUrl), function () {
        artCache[id + ':' + kind] = dataUrl;
        closeSheet(); toast('Picture saved'); refreshTab();
      });
    }
    function wire(btnSel, inputSel, kind) {
      var inp = $(inputSel, sheet);
      $(btnSel, sheet).addEventListener('click', function () { inp.value = ''; inp.click(); });
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        if (kind === 'gif' && f.type === 'image/gif') {
          if (f.size > 4 * 1024 * 1024) return toast('That GIF is over 4 MB.');
          var fr = new FileReader();
          fr.onload = function () { save('gif', fr.result); };
          return fr.readAsDataURL(f);
        }
        shrinkImage(f, 720).then(function (d) {
          // a still picked as "animation" is shown in both places
          if (kind === 'gif') { save('thumb', d); setTimeout(function () { save('gif', d); }, 50); }
          else save('thumb', d);
        }, function () { toast('That image could not be read.'); });
      });
    }
    wire('#upcam', '#upfilecam', 'thumb');
    wire('#upthumb', '#upfile', 'thumb');
    wire('#upgif', '#upfilegif', 'gif');
    if ($('#upclear', sheet)) $('#upclear', sheet).addEventListener('click', function () {
      delete artCache[id + ':thumb']; delete artCache[id + ':gif'];
      run(E.clearArt(id), function () { closeSheet(); toast('Standard picture back'); refreshTab(); });
    });
    $('#exdel', sheet).addEventListener('click', function () {
      if (!confirm('Delete "' + e.name + '"?')) return;
      run(E.deleteExercise(id, false), function () { closeSheet(); toast('Exercise deleted'); refreshTab(); });
    });
  }

  /* Longest side down to `max` px, as JPEG. */
  function shrinkImage(file, max) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        var g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  // ================================================================ ROUTINE EDITOR
  function routineEditor(r) {
    var draft = r && r.items ? { id: r.id || null, name: r.name, items: r.items.map(function (i) { return Object.assign({}, i); }) }
                             : { id: null, name: '', items: [] };
    if (r && r.draft) draft = r.draft;
    var sheet = openSheet(draft.id ? 'Edit routine' : 'New routine',
      '<div class="field"><label>Name</label><input class="input" id="rn" placeholder="e.g. Chest & Shoulders" value="' + esc(draft.name) + '"></div>' +
      '<div class="section-title"><h2>Exercises</h2><div class="rule"></div></div>' +
      '<div class="card" id="ritems"></div>' +
      '<button class="btn btn-block btn-sm" id="radd" style="margin-top:10px">' + icon('plus') + 'Add exercise</button>' +
      '<div class="stack" style="margin-top:18px">' +
        '<button class="btn btn-primary btn-block" id="rsave">Save routine</button>' +
        (draft.id ? '<button class="btn btn-danger btn-block btn-sm" id="rdel">Delete routine</button>' : '') +
      '</div>');
    function drawItems() {
      $('#ritems', sheet).innerHTML = draft.items.length ? draft.items.map(function (it, i) {
        return '<div class="row"><div class="grow"><span class="title">' + esc(ex(it.exercise_id).name) + '</span>' +
          '<span class="meta">' + (it.target_sets || 3) + ' sets × ' + (it.target_reps || 10) + ' reps</span></div>' +
          '<button class="btn btn-sm btn-ghost" data-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button class="btn btn-sm btn-ghost" data-tune="' + i + '">Set</button>' +
          '<button class="x" data-rm="' + i + '" aria-label="Remove">×</button></div>';
      }).join('') : '<div class="empty"><p>Add the exercises you want in this routine.</p></div>';
      $('#ritems', sheet).querySelectorAll('[data-rm]').forEach(function (b) {
        b.addEventListener('click', function () { draft.items.splice(+b.dataset.rm, 1); drawItems(); });
      });
      $('#ritems', sheet).querySelectorAll('[data-up]').forEach(function (b) {
        b.addEventListener('click', function () {
          var i = +b.dataset.up, t = draft.items[i - 1];
          draft.items[i - 1] = draft.items[i]; draft.items[i] = t; drawItems();
        });
      });
      $('#ritems', sheet).querySelectorAll('[data-tune]').forEach(function (b) {
        b.addEventListener('click', function () {
          var it = draft.items[+b.dataset.tune];
          var s = prompt('Sets × reps (e.g. 3x10)', (it.target_sets || 3) + 'x' + (it.target_reps || 10));
          if (!s) return;
          var m = s.toLowerCase().split(/[x×*]/);
          it.target_sets = parseInt(m[0], 10) || null;
          it.target_reps = parseInt(m[1], 10) || null;
          drawItems();
        });
      });
    }
    $('#rn', sheet).addEventListener('input', function (e) { draft.name = e.target.value; });
    $('#radd', sheet).addEventListener('click', function () {
      pickExercise(function (id) {
        if (draft.items.some(function (i) { return i.exercise_id === id; })) toast('Already in this routine.');
        else draft.items.push({ exercise_id: id, target_sets: 3, target_reps: 10 });
        routineEditor({ draft: draft });
      });
    });
    $('#rsave', sheet).addEventListener('click', function () {
      draft.name = $('#rn', sheet).value.trim();
      var p;
      try { p = E.saveRoutine(draft); } catch (er) { return toast(er.message); }
      run(p, function () { closeSheet(); toast('Routine saved'); refreshTab(); });
    });
    if ($('#rdel', sheet)) $('#rdel', sheet).addEventListener('click', function () {
      if (!confirm('Delete this routine? Logged sessions are not affected.')) return;
      run(E.deleteRoutine(draft.id), function () { closeSheet(); refreshTab(); });
    });
    drawItems();
  }

  // ================================================================ thumbnails
  /* Lazy: a list of 150 pictures at once would stall a phone. Picture when
     the file is there, the body figure when it isn't. */
  var io = null;
  function hydrateAnat(root) {
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var n = en.target;
        io.unobserve(n);
        if (n.dataset.done) return;
        n.dataset.done = '1';
        var e = ex(+n.dataset.anat);
        var fig = function () { n.textContent = ''; n.appendChild(window.Anatomy.figure('front', e.primary, e.secondary)); };
        artUrl(e, 'thumb').then(function (src) {
          if (!src) return fig();
          var im = new Image();
          im.alt = ''; im.onerror = fig; im.src = src;
          n.appendChild(im);
        });
      });
    }, { rootMargin: '150px' });
    (root || document).querySelectorAll('[data-anat]').forEach(function (n) { if (!n.dataset.done) io.observe(n); });
  }

  // ================================================================ boot
  function boot() {
    var store = (native && FS) ? G.nativeStore(FS) : G.idbStore(window.indexedDB);
    fetch('data/exercises.json').then(function (r) { return r.json(); }).then(function (lib) {
      E = new G.Engine(store, lib);
      return E.load();
    }).then(function () {
      refresh();
      shell();
    }).catch(function (e) {
      app.innerHTML = '<div class="gate"><h1>Gym Log</h1><div class="notice">Could not start: ' + esc(e.message || e) + '</div></div>';
    });

    // Android back button: close what's open, then go back to Train, then leave.
    if (APP && APP.addListener) APP.addListener('backButton', function () {
      if (sheetEl) return closeSheet();
      if (S.tab && S.tab !== 'train') return go('train');
      APP.exitApp();
    });
  }

  window.GymlogApp = { engine: function () { return E; } };   // for tests
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
