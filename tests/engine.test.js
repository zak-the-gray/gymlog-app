/* node tests/engine.test.js — the on-phone engine, without a phone. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const G = require('../www/assets/engine.js');
const lib = JSON.parse(fs.readFileSync(path.join(__dirname, '../www/data/exercises.json'), 'utf8'));
let n = 0;
async function t(name, fn) { try { await fn(); n++; console.log('PASS', name); } catch (e) { console.log('FAIL', name, '\n ', e.message); process.exitCode = 1; } }

(async () => {
  const store = G.memoryStore();
  let E = await new G.Engine(store, lib).load();

  await t('library is the original dataset as is: 1,324, no GEORGE', () => {
    assert.strictEqual(E.exercises().length, 1324);
    assert.ok(!E.exercises().some(e => /delt machine/i.test(e.name)));
    const lv = E.exercises().find(e => e.name === 'Lever Lateral Raise');
    assert.deepStrictEqual(lv.primary, ['side_delts']);
    assert.strictEqual(lv.gif, '0584-dRTfGZT.gif');
    assert.ok(lv.credit);
  });

  const bench = lib.find(e => e.name === 'Barbell Bench Press').id;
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

  await t('sample Full-Body routine: Day 1-3 shipped once, deletable, not brought back', async () => {
    const r = E.routines();
    assert.strictEqual(r.length, 3);
    assert.deepStrictEqual(r.map(x => x.name), [1, 2, 3].map(n => 'Sample Full-Body Routine - Day ' + n));
    r.forEach(x => { assert.strictEqual(x.items.length, 6); x.items.forEach(i => assert.ok(i.name && !/^#/.test(i.name))); });
    for (const x of r) await E.deleteRoutine(x.id);
    assert.strictEqual(E.routines().length, 0);
    await E.load();                               // restart: stays deleted
    assert.strictEqual(E.routines().length, 0);
  });

  await t('routines: save, start from one (plan), delete', async () => {
    const rid = await E.saveRoutine({ name: 'Push', items: [{ exercise_id: bench, target_sets: 3, target_reps: 8 }] });
    assert.strictEqual(E.routines()[0].items[0].name, 'Barbell Bench Press');
    const s = await E.startSession(rid);
    assert.strictEqual(E.active().title, 'Push');
    assert.strictEqual(E.active().plan[0].target_reps, 8);
    await E.finishSession(s);   // empty → dropped
    await E.deleteRoutine(rid);
    assert.strictEqual(E.routines().length, 0);
  });

  await t('own exercise, edit a library one, delete keeps history name', async () => {
    const id = await E.createExercise({ name: 'Sled push', group: 'Legs', tracking: 'cardio', primary: ['quads', 'nope'] });
    assert.ok(id >= G.CUSTOM_BASE);
    assert.deepStrictEqual(E.exercise(id).primary, ['quads']);
    await E.updateExercise(bench, { name: 'Bench (flat)', group: 'Chest', equipment: 'Barbell', tracking: 'weight_reps', primary: ['chest'], secondary: ['triceps'] });
    assert.strictEqual(E.exercise(bench).name, 'Bench (flat)');
    await E.deleteExercise(bench, false);
    assert.ok(!E.exercises().some(e => e.id === bench));
    assert.strictEqual(E.sessions()[1].sets.length, 3);
    assert.strictEqual(E.nameOf(bench), 'Bench (flat)');
    assert.strictEqual(await E.restoreHidden(), 1);
    await E.resetExercise(bench);
    assert.strictEqual(E.exercise(bench).name, 'Barbell Bench Press');
  });

  await t('export rows → import into a fresh phone = same history; re-import skipped', async () => {
    const rows = E.exportRows();
    assert.strictEqual(rows.length, 4);
    assert.strictEqual(rows[0].Exercise, 'Barbell Bench Press');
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
