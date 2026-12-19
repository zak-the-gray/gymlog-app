/* engine.js — Gymlog's whole "server", running on the phone.
 *
 * One database per install, kept as a single JSON document:
 *   - inside the app (Android/iPhone): a private file in the app's data folder,
 *     written atomically (temp file, then rename), included in Android backup;
 *   - in a browser (testing): IndexedDB.
 * Every change is saved before the screen moves on.
 *
 * The exercise library ships with the app (data/exercises.json, the original
 * dataset as is). The database only stores what the user adds or changes:
 * their own exercises, edits, hidden exercises, their pictures, and training.
 *
 * No network, no account. Works the same in Node for the tests.
 */
(function (root) {
  'use strict';

  var MUSCLES = {
    chest: 'Chest', front_delts: 'Front deltoid', side_delts: 'Side deltoid',
    rear_delts: 'Rear deltoid', traps: 'Trapezius', lats: 'Lats',
    biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
    abs: 'Abdominals', obliques: 'Obliques', lower_back: 'Lower back',
    glutes: 'Glutes', quads: 'Quadriceps', hamstrings: 'Hamstrings',
    calves: 'Calves', adductors: 'Adductors', abductors: 'Abductors', neck: 'Neck'
  };
  var GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio', 'Mobility', 'Other'];
  var EQUIPMENT = ['None', 'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight',
                   'Kettlebell', 'Band', 'Smith', 'Other'];
  var TRACKING = ['weight_reps', 'reps', 'duration', 'cardio'];
  var ASSIST_WEIGHT = 0.35;          // an assisting muscle counts as 0.35 of a set
  var CUSTOM_BASE = 100000;          // ids for the user's own exercises start here

  function blank() {
    return {
      v: 1,
      next: { session: 1, set: 1, routine: 1, exercise: CUSTOM_BASE },
      sessions: [],      // {id,title,routine_id,started_at,ended_at,notes,plan:[...]}
      sets: [],          // {id,session_id,exercise_id,set_no,weight,reps,duration_s,distance,note,logged_at}
      routines: [],      // {id,name,position,items:[{exercise_id,target_sets,target_reps,target_weight}]}
      custom: [],        // the user's own exercises, same shape as the library's
      edits: {},         // library id -> changed fields
      hidden: [],        // (old) library ids removed from the list; now folded into `collection`
      collection: null,  // ids of the library exercises in your lists; null = the 29 favourites
      art: {},           // exercise id -> {thumb:bool, gif:bool}; the images live in the store
      settings: { unit: 'kg', statDays: 180, heat: 'sets' },
      sampled: false     // the sample routines were offered once (never again after deleting)
    };
  }

  /* A starter plan, shipped once and deletable like any routine. Ids are the
     dataset numbers. */
  var SAMPLE_DAYS = [
    ['Chest & Biceps', [['Barbell Flat Bench Press', 3, 8], ['Machine Chest Press (incline)', 3, 10],
      ['Machine Chest Press', 3, 10], ['Machine Chest Fly', 3, 12],
      ['Scott Machine Biceps Curl', 3, 10], ['Dumbbell Alternating Biceps Curl', 3, 12]]],
    ['Shoulders & Triceps', [['Machine Shoulder Press', 3, 10], ['Dumbbell Lateral Raise', 3, 12],
      ['Dumbbell Front Raise', 3, 12], ['Rear Delt Fly', 3, 12],
      ['Machine Triceps Press', 3, 10], ['Triceps Extension Machine (seated)', 3, 12]]],
    ['Back & Legs', [['Lat Pulldown', 3, 10], ['Pulley Machine Row (seated)', 3, 10],
      ['Lower Back Hyperextensions', 3, 12], ['Leg Press Machine', 3, 10],
      ['Pelvic Lift', 3, 12], ['Machine Calf Raise', 3, 15]]]
  ];

  // ================================================================ storage
  /* Key/value persistence with two back ends. */
  function nativeStore(fs) {
    var DIR = 'DATA';
    function path(k) { return 'gymlog/' + k; }
    return {
      get: function (k) {
        return fs.readFile({ path: path(k), directory: DIR, encoding: 'utf8' })
          .then(function (r) { return r.data; }, function () { return null; });
      },
      set: function (k, v) {
        var tmp = path(k) + '.tmp';
        return fs.writeFile({ path: tmp, data: v, directory: DIR, encoding: 'utf8', recursive: true })
          .then(function () {
            return fs.deleteFile({ path: path(k), directory: DIR }).catch(function () {});
          })
          .then(function () {
            return fs.rename({ from: tmp, to: path(k), directory: DIR, toDirectory: DIR });
          });
      },
      del: function (k) {
        return fs.deleteFile({ path: path(k), directory: DIR }).catch(function () {});
      }
    };
  }

  function idbStore(indexedDB) {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, bad) {
        var rq = indexedDB.open('gymlog', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = function () { bad(rq.error); };
      });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (ok, bad) {
          var t = db.transaction('kv', mode), st = t.objectStore('kv'), out;
          var r = fn(st);
          if (r) r.onsuccess = function () { out = r.result; };
          t.oncomplete = function () { ok(out === undefined ? null : out); };
          t.onerror = function () { bad(t.error); };
        });
      });
    }
    return {
      get: function (k) { return tx('readonly', function (s) { return s.get(k); }); },
      set: function (k, v) { return tx('readwrite', function (s) { return s.put(v, k); }); },
      del: function (k) { return tx('readwrite', function (s) { return s.delete(k); }); }
    };
  }

  function memoryStore() {
    var m = {};
    return {
      get: function (k) { return Promise.resolve(k in m ? m[k] : null); },
      set: function (k, v) { m[k] = v; return Promise.resolve(); },
      del: function (k) { delete m[k]; return Promise.resolve(); },
      _m: m
    };
  }

  // ================================================================ engine
  function Engine(store, library) {
    this.store = store;
    this.lib = library || [];
    this.libById = {};
    var self = this;
    this.lib.forEach(function (e) { self.libById[e.id] = e; });
    this.db = blank();
    this.saving = Promise.resolve();
  }

  Engine.prototype.load = function () {
    var self = this;
    return this.store.get('db.json').then(function (txt) {
      if (txt) {
        try {
          var d = JSON.parse(txt), b = blank();
          Object.keys(b).forEach(function (k) { if (d[k] === undefined) d[k] = b[k]; });
          Object.keys(b.settings).forEach(function (k) { if (d.settings[k] === undefined) d.settings[k] = b.settings[k]; });
          self.db = d;
        } catch (e) { /* unreadable: keep the blank one, never overwrite until a change */ }
      }
      if (!txt || !self.db.sampled) return self.seedSample().then(function () { return self; });
      return self;
    });
  };

  /* First run only: add the three sample days unless the person already has routines. */
  Engine.prototype.seedSample = function () {
    var self = this, db = this.db;
    var fresh = db.routines.length === 0;
    db.sampled = true;
    if (fresh) {
      var byName = {};
      this.lib.forEach(function (e) { if (e.fav) byName[e.name] = e.id; });
      SAMPLE_DAYS.forEach(function (day, i) {
        var items = day[1].filter(function (x) { return byName[x[0]]; }).map(function (x) {
          return { exercise_id: byName[x[0]], target_sets: x[1], target_reps: x[2], target_weight: null };
        });
        if (!items.length) return;
        db.routines.push({ id: db.next.routine++, name: day[0], position: i + 1, items: items });
      });
    }
    return this.save();
  };

  /* Saves are queued so two quick changes can never write out of order. */
  Engine.prototype.save = function () {
    var self = this, snapshot = JSON.stringify(this.db);
    this.saving = this.saving.then(function () { return self.store.set('db.json', snapshot); },
                                   function () { return self.store.set('db.json', snapshot); });
    return this.saving;
  };

  Engine.prototype.settings = function () { return this.db.settings; };
  Engine.prototype.setSetting = function (k, v) { this.db.settings[k] = v; return this.save(); };

  // ---------------------------------------------------------------- exercises
  Engine.prototype.exercise = function (id) {
    id = +id;
    var base = id >= CUSTOM_BASE
      ? this.db.custom.find(function (e) { return e.id === id; })
      : this.libById[id];
    if (!base) return null;
    var e = Object.assign({}, base, this.db.edits[id] || {});
    e.custom = id >= CUSTOM_BASE;
    e.hidden = !this.inCollection(id);
    e.picked = !e.custom && !e.hidden;               // in your lists, so it can be taken out of them
    e.art = this.db.art[id] || null;
    // The dataset's pictures carry Gym visual's credit; the user's own don't.
    e.credit = !e.custom && !(e.art && e.art.gif);
    return e;
  };

  /* The 29 favourites are in your lists to begin with; Add exercises brings in more. */
  Engine.prototype.collectionSet = function () {
    var c = this.db.collection, m = {};
    if (!c) this.lib.forEach(function (e) { if (e.fav) m[e.id] = 1; });
    else c.forEach(function (id) { m[id] = 1; });
    (this.db.hidden || []).forEach(function (id) { delete m[id]; });
    return m;
  };
  Engine.prototype.inCollection = function (id) { return !!this.collectionSet()[+id]; };
  Engine.prototype.addToCollection = function (ids) {
    var m = this.collectionSet(), n = 0;
    ids.forEach(function (id) { id = +id; if (!m[id]) { m[id] = 1; n++; } });
    this.db.hidden = [];
    this.db.collection = Object.keys(m).map(Number);
    return this.save().then(function () { return n; });
  };
  /* Takes it out of your lists only. Nothing is deleted: past sessions still show it. */
  Engine.prototype.removeFromCollection = function (id) {
    var m = this.collectionSet();
    delete m[+id];
    this.db.hidden = [];
    this.db.collection = Object.keys(m).map(Number);
    return this.save();
  };
  /* The whole library, for the Add exercises list. */
  Engine.prototype.allExercises = function () {
    var self = this;
    return this.lib.map(function (b) { return self.exercise(b.id); }).sort(function (a, b) {
      return a.group < b.group ? -1 : a.group > b.group ? 1 : a.name.localeCompare(b.name);
    });
  };

  /* What is in your lists: your collection plus your own exercises. */
  Engine.prototype.exercises = function () {
    var self = this, out = [], m = this.collectionSet();
    this.lib.forEach(function (b) {
      if (m[b.id]) out.push(self.exercise(b.id));
    });
    this.db.custom.forEach(function (c) { if (!c.archived) out.push(self.exercise(c.id)); });
    return out.sort(function (a, b) {
      return a.group < b.group ? -1 : a.group > b.group ? 1 : a.name.localeCompare(b.name);
    });
  };

  function cleanFields(f) {
    var valid = Object.keys(MUSCLES);
    var pick = function (a) {
      var o = [];
      (a || []).forEach(function (k) { if (valid.indexOf(k) > -1 && o.indexOf(k) === -1) o.push(k); });
      return o;
    };
    var p = pick(f.primary);
    return {
      name: String(f.name || '').trim(),
      group: GROUPS.indexOf(f.group) > -1 ? f.group : 'Other',
      equipment: String(f.equipment || '').trim() || 'None',
      tracking: TRACKING.indexOf(f.tracking) > -1 ? f.tracking : 'weight_reps',
      primary: p,
      secondary: pick(f.secondary).filter(function (k) { return p.indexOf(k) === -1; })
    };
  }

  Engine.prototype.createExercise = function (f) {
    var c = cleanFields(f);
    if (!c.name) throw new Error('Give the exercise a name.');
    c.id = this.db.next.exercise++;
    c.thumb = null; c.gif = null; c.instructions = [];
    this.db.custom.push(c);
    return this.save().then(function () { return c.id; });
  };

  Engine.prototype.updateExercise = function (id, f) {
    id = +id;
    var c = cleanFields(f);
    if (!c.name) throw new Error('The exercise needs a name.');
    if (id >= CUSTOM_BASE) {
      var e = this.db.custom.find(function (x) { return x.id === id; });
      if (!e) throw new Error('Exercise not found.');
      Object.assign(e, c);
    } else {
      if (!this.libById[id]) throw new Error('Exercise not found.');
      this.db.edits[id] = c;
    }
    return this.save();
  };

  /* Put a library exercise back the way the dataset has it. */
  Engine.prototype.resetExercise = function (id) {
    delete this.db.edits[+id];
    return this.save();
  };

  Engine.prototype.usage = function (id) {
    id = +id;
    return this.db.sets.filter(function (s) { return s.exercise_id === id; }).length;
  };

  /* Deleting: it leaves every list and routine. Logged sets are removed only
     when asked; otherwise history keeps showing them under the name. */
  Engine.prototype.deleteExercise = function (id, withHistory) {
    id = +id;
    var self = this;
    if (withHistory) this.db.sets = this.db.sets.filter(function (s) { return s.exercise_id !== id; });
    this.db.routines.forEach(function (r) {
      r.items = r.items.filter(function (i) { return i.exercise_id !== id; });
    });
    this.db.sessions.forEach(function (s) {
      if (s.plan) s.plan = s.plan.filter(function (p) { return p.exercise_id !== id; });
    });
    var used = this.usage(id) > 0;
    if (id >= CUSTOM_BASE) {
      var e = this.db.custom.find(function (x) { return x.id === id; });
      if (e && used) e.archived = true;
      else this.db.custom = this.db.custom.filter(function (x) { return x.id !== id; });
    }
    var hadArt = this.db.art[id];
    delete this.db.art[id];
    return this.save().then(function () {
      if (hadArt) return Promise.all([self.store.del('art-' + id + '-thumb'), self.store.del('art-' + id + '-gif')]);
    });
  };


  /* Your own picture for an exercise, as a data URL. */
  Engine.prototype.setArt = function (id, kind, dataUrl) {
    id = +id;
    var self = this;
    return this.store.set('art-' + id + '-' + kind, dataUrl).then(function () {
      self.db.art[id] = Object.assign({}, self.db.art[id] || {});
      self.db.art[id][kind] = true;
      return self.save();
    });
  };
  Engine.prototype.getArt = function (id, kind) { return this.store.get('art-' + (+id) + '-' + kind); };
  Engine.prototype.clearArt = function (id) {
    id = +id;
    delete this.db.art[id];
    return Promise.all([this.store.del('art-' + id + '-thumb'), this.store.del('art-' + id + '-gif'), this.save()]);
  };

  /* Name even for an exercise that has since been deleted. */
  Engine.prototype.nameOf = function (id) {
    id = +id;
    var e = this.exercise(id);
    return e ? e.name : 'Exercise';
  };

  // ---------------------------------------------------------------- routines
  Engine.prototype.routines = function () {
    var self = this;
    return this.db.routines.slice().sort(function (a, b) { return a.position - b.position || a.id - b.id; })
      .map(function (r) {
        return {
          id: r.id, name: r.name,
          items: r.items.map(function (i) {
            return Object.assign({ name: self.nameOf(i.exercise_id) }, i);
          })
        };
      });
  };

  Engine.prototype.saveRoutine = function (r) {
    var name = String(r.name || '').trim();
    if (!name) throw new Error('Give the routine a name.');
    var items = (r.items || []).map(function (i) {
      return {
        exercise_id: +i.exercise_id,
        target_sets: i.target_sets ? +i.target_sets : null,
        target_reps: i.target_reps ? +i.target_reps : null,
        target_weight: i.target_weight != null && i.target_weight !== '' ? +i.target_weight : null
      };
    });
    var ex = r.id && this.db.routines.find(function (x) { return x.id === +r.id; });
    if (ex) { ex.name = name; ex.items = items; }
    else {
      var pos = this.db.routines.reduce(function (m, x) { return Math.max(m, x.position); }, 0) + 1;
      ex = { id: this.db.next.routine++, name: name, position: pos, items: items };
      this.db.routines.push(ex);
    }
    var id = ex.id;
    return this.save().then(function () { return id; });
  };

  Engine.prototype.deleteRoutine = function (id) {
    this.db.routines = this.db.routines.filter(function (r) { return r.id !== +id; });
    return this.save();
  };

  // ---------------------------------------------------------------- sessions
  function setsOf(db, sid) { return db.sets.filter(function (x) { return x.session_id === sid; }); }

  function summary(db, s) {
    var sets = setsOf(db, s.id), vol = 0, reps = 0, secs = 0;
    sets.forEach(function (x) {
      if (x.weight != null && x.reps != null) vol += x.weight * x.reps;
      reps += x.reps || 0; secs += x.duration_s || 0;
    });
    return {
      id: s.id, title: s.title, routine_id: s.routine_id, started_at: s.started_at,
      ended_at: s.ended_at, notes: s.notes || null,
      volume: Math.round(vol * 10) / 10, reps: reps, seconds: secs, set_count: sets.length,
      sets: sets.map(function (x) { return Object.assign({}, x); }),
      plan: (s.plan || []).slice()
    };
  }

  /* Finished sessions, newest first. */
  Engine.prototype.sessions = function (limit) {
    var self = this;
    var list = this.db.sessions.filter(function (s) { return s.ended_at; })
      .sort(function (a, b) { return a.started_at < b.started_at ? 1 : a.started_at > b.started_at ? -1 : b.id - a.id; });
    if (limit) list = list.slice(0, limit);
    return list.map(function (s) { return summary(self.db, s); });
  };

  Engine.prototype.session = function (id) {
    var s = this.db.sessions.find(function (x) { return x.id === +id; });
    return s ? summary(this.db, s) : null;
  };

  /* The session being recorded (at most one). */
  Engine.prototype.active = function () {
    var s = this.db.sessions.find(function (x) { return !x.ended_at; });
    return s ? summary(this.db, s) : null;
  };

  Engine.prototype.startSession = function (routineId, now) {
    if (this.active()) throw new Error('Finish the session in progress first.');
    var r = routineId && this.db.routines.find(function (x) { return x.id === +routineId; });
    var s = {
      id: this.db.next.session++, title: r ? r.name : null, routine_id: r ? r.id : null,
      started_at: now || localISO(), ended_at: null, notes: null,
      plan: r ? r.items.map(function (i) { return Object.assign({}, i); }) : []
    };
    this.db.sessions.push(s);
    var id = s.id;
    return this.save().then(function () { return id; });
  };

  Engine.prototype.addToPlan = function (sid, eid) {
    var s = this.db.sessions.find(function (x) { return x.id === +sid; });
    if (!s) return Promise.resolve();
    s.plan = s.plan || [];
    if (!s.plan.some(function (p) { return p.exercise_id === +eid; })) s.plan.push({ exercise_id: +eid });
    return this.save();
  };

  Engine.prototype.addSet = function (sid, eid, v, now) {
    sid = +sid; eid = +eid;
    var n = this.db.sets.filter(function (x) { return x.session_id === sid && x.exercise_id === eid; }).length;
    var num = function (x) { return x === undefined || x === null || x === '' || isNaN(+x) ? null : +x; };
    var set = {
      id: this.db.next.set++, session_id: sid, exercise_id: eid, set_no: n + 1,
      weight: num(v.weight), reps: v.reps != null ? Math.round(+v.reps) : null,
      duration_s: v.duration_s != null ? Math.round(+v.duration_s) : null,
      distance: num(v.distance), note: v.note || null, logged_at: now || localISO()
    };
    this.db.sets.push(set);
    return this.save().then(function () { return set; });
  };

  Engine.prototype.deleteSet = function (id) {
    var x = this.db.sets.find(function (s) { return s.id === +id; });
    if (!x) return Promise.resolve();
    this.db.sets = this.db.sets.filter(function (s) { return s !== x; });
    // renumber what's left of that exercise in that session
    var n = 0;
    this.db.sets.forEach(function (s) {
      if (s.session_id === x.session_id && s.exercise_id === x.exercise_id) s.set_no = ++n;
    });
    return this.save();
  };

  Engine.prototype.removeFromSession = function (sid, eid) {
    sid = +sid; eid = +eid;
    this.db.sets = this.db.sets.filter(function (s) { return !(s.session_id === sid && s.exercise_id === eid); });
    var s = this.db.sessions.find(function (x) { return x.id === sid; });
    if (s && s.plan) s.plan = s.plan.filter(function (p) { return p.exercise_id !== eid; });
    return this.save();
  };

  /* An empty session isn't kept. Returns whether it was. */
  Engine.prototype.finishSession = function (sid, now) {
    var s = this.db.sessions.find(function (x) { return x.id === +sid; });
    if (!s) return Promise.resolve(false);
    if (!setsOf(this.db, s.id).length) return this.deleteSession(s.id).then(function () { return false; });
    s.ended_at = now || localISO();
    delete s.plan;
    return this.save().then(function () { return true; });
  };

  /* Turn a finished session into a routine: its exercises in the order you did
     them, with the number of sets and the last set's reps and weight as targets. */
  Engine.prototype.routineFromSession = function (sid, name) {
    sid = +sid;
    var order = [], by = {};
    this.db.sets.filter(function (x) { return x.session_id === sid; })
      .sort(function (a, b) { return a.id - b.id; })
      .forEach(function (x) {
        if (!by[x.exercise_id]) { by[x.exercise_id] = []; order.push(x.exercise_id); }
        by[x.exercise_id].push(x);
      });
    if (!order.length) return Promise.reject(new Error('Nothing logged in that session.'));
    return this.saveRoutine({
      name: name,
      items: order.map(function (eid) {
        var l = by[eid][by[eid].length - 1];
        return { exercise_id: eid, target_sets: by[eid].length, target_reps: l.reps || null, target_weight: l.weight };
      })
    });
  };

  Engine.prototype.deleteSession = function (sid) {
    sid = +sid;
    this.db.sets = this.db.sets.filter(function (x) { return x.session_id !== sid; });
    this.db.sessions = this.db.sessions.filter(function (x) { return x.id !== sid; });
    return this.save();
  };

  /* The most recent other session with this exercise in it. */
  Engine.prototype.last = function (eid, excludeSid) {
    eid = +eid;
    var self = this, best = null;
    this.db.sessions.forEach(function (s) {
      if (s.id === excludeSid) return;
      if (!self.db.sets.some(function (x) { return x.session_id === s.id && x.exercise_id === eid; })) return;
      if (!best || s.started_at > best.started_at || (s.started_at === best.started_at && s.id > best.id)) best = s;
    });
    if (!best) return null;
    return {
      date: best.started_at.slice(0, 10),
      sets: this.db.sets.filter(function (x) { return x.session_id === best.id && x.exercise_id === eid; })
        .map(function (x) { return Object.assign({}, x); })
    };
  };

  // ---------------------------------------------------------------- stats
  /* The same numbers the web app's server worked out. since = 'YYYY-MM-DD' or null. */
  Engine.prototype.stats = function (since, exerciseId) {
    var self = this, byVolume = this.db.settings.heat === 'volume';
    var ended = {};
    this.db.sessions.forEach(function (s) { if (s.ended_at && (!since || s.started_at.slice(0, 10) >= since)) ended[s.id] = s; });
    var byDay = {}, heat = {}, perEx = {}, best = {};
    this.db.sets.forEach(function (x) {
      var s = ended[x.session_id];
      if (!s) return;
      if (exerciseId && x.exercise_id !== +exerciseId) return;
      var e = self.exercise(x.exercise_id) || { name: 'Exercise', primary: [], secondary: [] };
      var d = s.started_at.slice(0, 10);
      var v = (x.weight != null && x.reps != null) ? x.weight * x.reps : 0;
      var D = byDay[d] || (byDay[d] = { date: d, volume: 0, reps: 0, seconds: 0, sets: 0 });
      D.volume += v; D.reps += x.reps || 0; D.seconds += x.duration_s || 0; D.sets++;
      var load = byVolume ? v : 1;
      e.primary.forEach(function (m) { heat[m] = (heat[m] || 0) + load; });
      e.secondary.forEach(function (m) { heat[m] = (heat[m] || 0) + load * ASSIST_WEIGHT; });
      var P = perEx[e.name] || (perEx[e.name] = { name: e.name, volume: 0, sets: 0, reps: 0, seconds: 0 });
      P.volume += v; P.sets++; P.reps += x.reps || 0; P.seconds += x.duration_s || 0;
      if (v > 0) {
        var b = best[e.name] || { set_volume: 0, weight: 0, reps: 0, top_weight: 0 };
        if (v > b.set_volume) { b.set_volume = v; b.weight = x.weight; b.reps = x.reps; }
        if (x.weight > b.top_weight) b.top_weight = x.weight;
        best[e.name] = b;
      }
    });
    var mx = 0;
    Object.keys(heat).forEach(function (k) { mx = Math.max(mx, heat[k]); });
    var heatNorm = {};
    Object.keys(heat).forEach(function (k) { heatNorm[k] = mx > 0 ? Math.round(heat[k] / mx * 10000) / 10000 : 0; });
    var byEx = Object.keys(perEx).map(function (k) {
      var p = perEx[k]; p.volume = Math.round(p.volume * 10) / 10; return p;
    }).sort(function (a, b) { return b.volume - a.volume || b.sets - a.sets; });
    return {
      days: Object.keys(byDay).sort().map(function (k) { return byDay[k]; }),
      heat: heatNorm, best: best, by_exercise: byEx, heat_metric: byVolume ? 'volume' : 'sets'
    };
  };

  // ---------------------------------------------------------------- backup rows
  /* Every logged set, oldest first, in the columns the web app exports. */
  Engine.prototype.exportRows = function () {
    var self = this, sess = {};
    this.db.sessions.forEach(function (s) { if (s.ended_at) sess[s.id] = s; });
    return this.db.sets.filter(function (x) { return sess[x.session_id]; })
      .sort(function (a, b) {
        var A = sess[a.session_id].started_at, B = sess[b.session_id].started_at;
        return A < B ? -1 : A > B ? 1 : a.id - b.id;
      })
      .map(function (x) {
        var s = sess[x.session_id], stamp = x.logged_at || s.started_at;
        return {
          Date: stamp.slice(0, 10), Time: stamp.slice(11, 19) || '00:00:00',
          'Session start': s.started_at.slice(11, 19),
          Routine: s.title || '', Exercise: self.nameOf(x.exercise_id), Set: x.set_no,
          Weight: x.weight, Reps: x.reps, Duration: x.duration_s, Distance: x.distance,
          Note: x.note || '', Volume: (x.weight != null && x.reps != null) ? x.weight * x.reps : null
        };
      });
  };

  /* Puts a training log back (rows with Date, Exercise, … as exported here, by
     the web app, or by GymRun). A day already present is skipped whole, so
     importing the same file twice is harmless. An unknown movement becomes one
     of your own exercises. */
  Engine.prototype.importRows = function (rows) {
    var self = this;
    var map = {};
    this.lib.forEach(function (e) { map[e.name.toLowerCase()] = e.id; });
    Object.keys(this.db.edits).forEach(function (id) { map[self.db.edits[id].name.toLowerCase()] = +id; });
    this.db.custom.forEach(function (e) { map[e.name.toLowerCase()] = e.id; });

    // One workout per calendar day, or per "Session start" when the file has
    // it (Gymlog's own export), so two sessions on one day stay two.
    var byDay = {}, order = [];
    rows.forEach(function (r) {
      var date = parseDate(String(r.Date == null ? '' : r.Date)), name = String(r.Exercise || '').trim();
      if (!date || !name) return;
      var st = timeOf(r['Session start']);
      var key = date + (st ? 'T' + st : '');
      if (!byDay[key]) { byDay[key] = []; order.push(key); }
      byDay[key].push(r);
    });
    var res = { imported: 0, skipped: 0, created: 0, sessions: 0, unknown: [] };
    var n = function (v) {
      if (v === null || v === undefined || v === '') return null;
      var x = parseFloat(String(v).replace(',', '.'));
      return isNaN(x) ? null : x;
    };
    order.forEach(function (key) {
      var list = byDay[key], date = key.slice(0, 10);
      var t0 = key.length > 10 ? key.slice(11) : (timeOf(list[0].Time) || '00:00:00');
      var started = date + 'T' + t0;
      if (self.db.sessions.some(function (s) { return s.started_at.slice(0, 19) === started; })) {
        res.skipped += list.length; return;
      }
      var titles = [];
      list.forEach(function (r) { var t = String(r.Routine || '').trim(); if (t && titles.indexOf(t) === -1) titles.push(t); });
      var title = titles.length === 0 ? null : titles.length === 1 ? titles[0]
        : titles.length === 2 ? titles[0] + ' + ' + titles[1] : 'Full body';
      var last = timeOf(list[list.length - 1].Time);
      var s = { id: self.db.next.session++, title: title, routine_id: null, started_at: started,
                ended_at: date + 'T' + (last || t0), notes: null };
      self.db.sessions.push(s);
      res.sessions++;
      var count = {};
      list.forEach(function (r) {
        var name = String(r.Exercise).trim(), key = name.toLowerCase();
        if (!map[key]) {
          var w0 = n(r.Weight), r0 = n(r.Reps), d0 = n(r.Duration);
          var c = { id: self.db.next.exercise++, name: name, group: 'Other', equipment: 'None',
                    tracking: w0 != null && r0 != null ? 'weight_reps' : d0 != null ? 'duration' : r0 != null ? 'reps' : 'weight_reps',
                    primary: [], secondary: [], thumb: null, gif: null, instructions: [] };
          self.db.custom.push(c);
          map[key] = c.id; res.created++; res.unknown.push(name);
        }
        var eid = map[key];
        count[eid] = (count[eid] || 0) + 1;
        var dur = n(r.Duration);
        var book = String(r.Book || '');
        if (dur != null && (book === '2' || book === '3')) dur = dur * 60;   // GymRun books 2/3: minutes
        self.db.sets.push({
          id: self.db.next.set++, session_id: s.id, exercise_id: eid,
          set_no: n(r.Set) ? Math.round(n(r.Set)) : count[eid],
          weight: n(r.Weight), reps: n(r.Reps) != null ? Math.round(n(r.Reps)) : null,
          duration_s: dur != null ? Math.round(dur) : null, distance: n(r.Distance),
          note: r.Note ? String(r.Note) : null, logged_at: date + 'T' + (timeOf(r.Time) || t0)
        });
        res.imported++;
      });
    });
    return this.save().then(function () { return res; });
  };

  /* Wipe everything (Settings → Delete all my data). */
  Engine.prototype.reset = function () {
    var self = this, art = Object.keys(this.db.art);
    this.db = blank();
    this.db.sampled = true;           // a wipe stays empty
    return this.save().then(function () {
      return Promise.all(art.map(function (id) {
        return Promise.all([self.store.del('art-' + id + '-thumb'), self.store.del('art-' + id + '-gif')]);
      }));
    });
  };

  // ================================================================ helpers
  function localISO(d) {
    d = d || new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function parseDate(s) {
    s = s.trim();
    var m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[1] + '-' + m[2] + '-' + m[3];
    if ((m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)))
      return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return null;
  }

  /* "18:05", "18:05:30", or an Excel time fraction. */
  function timeOf(t) {
    if (t === null || t === undefined || t === '') return null;
    if (typeof t === 'number' && t >= 0 && t < 1) {
      var s = Math.round(t * 86400), p = function (n) { return (n < 10 ? '0' : '') + n; };
      return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s % 3600 / 60)) + ':' + p(s % 60);
    }
    var m = String(t).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    return ('0' + m[1]).slice(-2) + ':' + m[2] + ':' + (m[3] || '00');
  }

  /* Small RFC-4180 CSV reader (quotes, doubled quotes, , ; or tab). */
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', d = ',', best = -1;
    [',', ';', '\t'].forEach(function (c) { var k = first.split(c).length; if (k > best) { best = k; d = c; } });
    var rows = [], row = [], f = '', q = false, i = 0, started = false;
    for (; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"' && !f) { q = true; started = true; }
      else if (c === d) { row.push(f); f = ''; started = false; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f); f = ''; started = false;
        if (!(row.length === 1 && row[0] === '')) rows.push(row);
        row = [];
      } else { f += c; started = true; }
    }
    if (f || row.length || started) { row.push(f); rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).map(function (r) {
      var o = {};
      head.forEach(function (h, j) { o[h] = r[j] === undefined ? '' : r[j].trim(); });
      return o;
    });
  }

  var api = {
    Engine: Engine, nativeStore: nativeStore, idbStore: idbStore, memoryStore: memoryStore,
    MUSCLES: MUSCLES, GROUPS: GROUPS, EQUIPMENT: EQUIPMENT, CUSTOM_BASE: CUSTOM_BASE,
    localISO: localISO, parseCSV: parseCSV, parseDate: parseDate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymEngine = api;
})(this);
