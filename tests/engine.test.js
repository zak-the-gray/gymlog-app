/* node tests/engine.test.js — the on-phone engine, without a phone. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const G = require('../www/assets/engine.js');
const lib = JSON.parse(fs.readFileSync(path.join(__dirname, '../www/data/exercises.json'), 'utf8'));
let n = 0;
async function t(name, fn) { try { await fn(); n++; console.log('PASS', name); } catch (e) { console.log('FAIL', name, '\n ', e.message); process.exitCode = 1; } }

(async () => {
  const store = G.memoryStore();
  let E = await new G.Engine(store, lib).load();

  await t('29 favourites in your lists, the rest of the library one tap away (1,325 in all)', () => {
    assert.strictEqual(E.exercises().length, 29);
    assert.strictEqual(E.allExercises().length, 1325);
    assert.ok(E.exercises().every(e => e.picked));
    assert.ok(E.allExercises().filter(e => e.hidden).length === 1296);
    const ap = E.allExercises().find(e => e.name === 'Archer Push Up');
    assert.deepStrictEqual(ap.primary.slice(0, 1), ['chest']);
    assert.ok(ap.gif && ap.credit && ap.hidden);          // in the library, not in your lists yet
  });

  const bench = lib.find(e => e.name === 'Barbell Flat Bench Press').id;
  const plank = lib.find(e => e.tracking === 'duration').id;
  let sid;
  await t('start, log, finish a session; empty one is dropped', async () => {
    sid = await E.startSession(null, '2026-10-30T18:00:00');
    await assert.rejects(() => Promise.resolve().then(() => E.startSession(null)), /Finish/);
    await E.addSet(sid, bench, { weight: 60, reps: 10 }, '2026-10-30T18:02:00');
    await E.addSet(sid, bench, { weight: '65', reps: 8 }, '2026-10-30T18:05:00');
    await E.addSet(sid, plank, { duration_s: 45 }, '2026-10-30T18:20:00');
    assert.strictEqual(E.active().set_count, 3);
    assert.strictEqual(E.active().volume, 1120);
    assert.strictEqual(await E.finishSession(sid, '2026-10-30T18:40:00'), true);
    assert.strictEqual(E.active(), null);
    const e2 = await E.startSession(null);
    assert.strictEqual(await E.finishSession(e2), false);
    assert.strictEqual(E.sessions().length, 1);
  });

  await t('a finished free session can be saved as a routine', async () => {
    const before = E.routines().length;
    const sid2 = await E.startSession(null, '2026-11-02T10:00:00');
    await E.addSet(sid2, bench, { weight: 60, reps: 8 }, '2026-11-02T10:01:00');
    await E.addSet(sid2, bench, { weight: 65, reps: 6 }, '2026-11-02T10:05:00');
    await E.finishSession(sid2, '2026-11-02T10:30:00');
    const rid = await E.routineFromSession(sid2, 'My push day');
    const r = E.routines().find(x => x.id === rid);
    assert.strictEqual(E.routines().length, before + 1);
    assert.strictEqual(r.items.length, 1);
    assert.strictEqual(r.items[0].target_sets, 2);
    assert.strictEqual(r.items[0].target_weight, 65);
    await E.deleteRoutine(rid);
    await E.deleteSession(sid2);
  });

  await t('last time = the previous session, set by set', async () => {
    const s2 = await E.startSession(null, '2026-10-31T18:00:00');
    const last = E.last(bench, s2);
    assert.strictEqual(last.date, '2026-10-30');
    assert.deepStrictEqual(last.sets.map(x => x.weight), [60, 65]);
    await E.addSet(s2, bench, { weight: 70, reps: 5 }, '2026-10-31T18:03:00');
    await E.addSet(s2, bench, { weight: 70, reps: 5 });
    const del = E.active().sets[0].id;
    await E.deleteSet(del);
    assert.strictEqual(E.active().sets[0].set_no, 1);
    await E.finishSession(s2, '2026-10-31T18:30:00');
  });

  await t('survives a restart (persisted)', async () => {
    E = await new G.Engine(store, lib).load();
    assert.strictEqual(E.sessions().length, 2);
    assert.strictEqual(E.sessions()[0].started_at, '2026-10-31T18:00:00');
  });

  await t('stats like the server: volume, heat by sets with 0.35 assist, best set', () => {
    const st = E.stats(null);
    assert.strictEqual(st.days.length, 2);
    assert.strictEqual(st.days[0].volume, 1120);
    const e = E.exercise(bench);
    assert.strictEqual(st.heat[e.primary[0]], 1);
    assert.strictEqual(st.best[e.name].top_weight, 70);
    assert.strictEqual(E.stats('2026-10-31').days.length, 1);
  });

  await t('three starter routines shipped once, deletable, not brought back', async () => {
    const r = E.routines();
    assert.strictEqual(r.length, 3);
    assert.deepStrictEqual(r.map(x => x.name), ['Chest & Biceps', 'Shoulders & Triceps', 'Back & Legs']);
    r.forEach(x => { assert.strictEqual(x.items.length, 6); x.items.forEach(i => assert.ok(i.name && !/^#/.test(i.name))); });
    for (const x of r) await E.deleteRoutine(x.id);
    assert.strictEqual(E.routines().length, 0);
    await E.load();                               // restart: stays deleted
  });

  await t('own exercise, edit a library one, delete keeps history name', async () => {
    const id = await E.createExercise({ name: 'Sled push', group: 'Legs', tracking: 'cardio', primary: ['quads', 'nope'] });
    assert.ok(id >= G.CUSTOM_BASE);
    assert.deepStrictEqual(E.exercise(id).primary, ['quads']);
    await E.updateExercise(bench, { name: 'Bench (flat)', group: 'Chest', equipment: 'Barbell', tracking: 'weight_reps', primary: ['chest'], secondary: ['triceps'] });
    assert.strictEqual(E.exercise(bench).name, 'Bench (flat)');
    await E.removeFromCollection(bench);          // out of your lists, nothing deleted
    assert.ok(!E.exercises().some(e => e.id === bench));
    assert.strictEqual(E.exercises().length, 29);     // 28 favourites + the own exercise
    assert.strictEqual(E.sessions()[1].sets.length, 3);
    assert.strictEqual(E.nameOf(bench), 'Bench (flat)');
    assert.strictEqual(await E.addToCollection([bench, bench]), 1);   // back through Add exercises, once
    await E.resetExercise(bench);
    assert.strictEqual(E.exercise(bench).name, 'Barbell Flat Bench Press');
  });

  await t('export rows → import into a fresh phone = same history; re-import skipped', async () => {
    const rows = E.exportRows();
    assert.strictEqual(rows.length, 4);
    assert.strictEqual(rows[0].Exercise, 'Barbell Flat Bench Press');
    const F = await new G.Engine(G.memoryStore(), lib).load();
    let r = await F.importRows(rows);
    assert.deepStrictEqual([r.imported, r.sessions, r.created], [4, 2, 0]);
    // two sessions on one day stay two
    const two = rows.map(x => Object.assign({}, x, x.Date === '2026-10-31' ? { Date: '2026-10-30', 'Session start': '20:00:00' } : {}));
    const H = await new G.Engine(G.memoryStore(), lib).load();
    assert.strictEqual((await H.importRows(two)).sessions, 2);
    r = await F.importRows(rows);
    assert.deepStrictEqual([r.imported, r.skipped], [0, 4]);
    assert.strictEqual(F.stats(null).days[0].volume, 1120);
  });

  await t('web app CSV / GymRun log imports (unknown names become own exercises)', async () => {
    const f = '/home/claude/work/baseline/data/log_GymRun_25Aug26.csv';
    if (!fs.existsSync(f)) return;
    const F = await new G.Engine(G.memoryStore(), lib).load();
    const r = await F.importRows(G.parseCSV(fs.readFileSync(f, 'utf8')));
    console.log('   GymRun log:', r.sessions, 'days,', r.imported, 'sets,', r.created, 'names not in the dataset:', r.unknown.slice(0, 4).join(', '), '…');
    assert.strictEqual(r.imported, 917);
    assert.strictEqual(r.sessions, 30);
  });

  await t('own picture stored and cleared', async () => {
    await E.setArt(bench, 'thumb', 'data:image/jpeg;base64,AAAA');
    assert.strictEqual(await E.getArt(bench, 'thumb'), 'data:image/jpeg;base64,AAAA');
    assert.ok(E.exercise(bench).art.thumb);
    await E.clearArt(bench);
    assert.strictEqual(E.exercise(bench).art, null);
  });

  console.log(process.exitCode ? 'FAILED' : `ALL ${n} PASSED`);
})();
