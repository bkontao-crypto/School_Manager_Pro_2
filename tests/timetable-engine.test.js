// Phase 9 : moteur d'emploi du temps (fonctions pures, aucune base ni serveur requis).
const assert = require('assert'), tt = require('../server/services/timetable');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const E = (o) => ({ class_id: 1, subject_id: 1, teacher_id: 1, day: 1, start_time: '08:00', end_time: '09:00', room: null, ...o });
const grid = [['08:00', '09:00'], ['09:00', '10:00'], ['10:15', '11:15'], ['11:15', '12:15']].map(([s, e]) => ({ start_time: s, end_time: e }));
(async () => {
  await T('chevauchement : bornes jointives sans conflit, recouvrement partiel en conflit, jours différents sans conflit', () => {
    assert.ok(!tt.overlap(E({}), E({ start_time: '09:00', end_time: '10:00' })));
    assert.ok(tt.overlap(E({}), E({ start_time: '08:30', end_time: '09:30' })));
    assert.ok(!tt.overlap(E({}), E({ day: 2 })));
  });
  await T('conflit enseignant, classe, salle et indisponibilité détectés', () => {
    const ex = [E({ id: 1, room: 'S1' })];
    assert.deepStrictEqual(tt.conflictsFor(E({ class_id: 2, subject_id: 2 }), ex).map((c) => c.type), ['enseignant']);
    assert.deepStrictEqual(tt.conflictsFor(E({ teacher_id: 2 }), ex).map((c) => c.type), ['classe']);
    assert.deepStrictEqual(tt.conflictsFor(E({ class_id: 2, teacher_id: 2, room: ' s1 ' }), ex).map((c) => c.type), ['salle']);
    assert.deepStrictEqual(tt.conflictsFor(E({ class_id: 2, teacher_id: 2, room: 'S2' }), ex), []);
    assert.deepStrictEqual(tt.conflictsFor(E({ class_id: 2, teacher_id: 2 }), [], [{ teacher_id: 2, day: 1, start_time: '07:00', end_time: '08:30', reason: 'marché' }]).map((c) => c.type), ['indisponibilité']);
  });
  await T("modification : une séance n'entre pas en conflit avec elle-même", () => assert.deepStrictEqual(tt.conflictsFor(E({ id: 5 }), [E({ id: 5 })]), []));
  await T('findConflicts : chaque paire signalée une fois', () => {
    const c = tt.findConflicts([E({ id: 1 }), E({ id: 2, class_id: 2 }), E({ id: 3, teacher_id: 3, class_id: 3, day: 2 })]);
    assert.strictEqual(c.length, 1); assert.strictEqual(c[0].type, 'enseignant');
  });
  await T('sessionsFor : volume horaire converti en séances', () => { assert.strictEqual(tt.sessionsFor(3, 60), 3); assert.strictEqual(tt.sessionsFor(1.5, 55), 2); assert.strictEqual(tt.sessionsFor(0, 60), 0); assert.strictEqual(tt.sessionsFor(null, 60), 0); });
  await T('génération : 2 classes, 3 matières, 2 enseignants -> tout placé, aucun conflit, maxPerDay respecté', () => {
    const req = [];
    for (const c of [1, 2]) { req.push({ class_id: c, subject_id: 1, teacher_id: 1, sessions: 4 }, { class_id: c, subject_id: 2, teacher_id: 2, sessions: 3 }, { class_id: c, subject_id: 3, teacher_id: 1 + c, sessions: 2 }); }
    const r = tt.generate({ requirements: req, grid, days: [1, 2, 3, 4, 5], classRoom: { 1: 'A', 2: 'B' } });
    assert.strictEqual(r.unplaced.length, 0, JSON.stringify(r.unplaced)); assert.strictEqual(r.entries.length, 18);
    assert.deepStrictEqual(tt.findConflicts(r.entries), []);
    const per = {}; for (const e of r.entries) { const k = `${e.class_id}-${e.subject_id}-${e.day}`; per[k] = (per[k] || 0) + 1; } assert.ok(Math.max(...Object.values(per)) <= 2);
  });
  await T('génération déterministe : même graine, même résultat', () => {
    const req = [{ class_id: 1, subject_id: 1, teacher_id: 1, sessions: 5 }, { class_id: 2, subject_id: 1, teacher_id: 1, sessions: 5 }];
    const a = tt.generate({ requirements: req, grid, seed: 42 }), b = tt.generate({ requirements: req, grid, seed: 42 });
    assert.deepStrictEqual(a, b);
  });
  await T('génération : indisponibilités et entrées fixes respectées', () => {
    const unav = [{ teacher_id: 1, day: 1, start_time: '00:00', end_time: '23:59' }, { teacher_id: 1, day: 2, start_time: '00:00', end_time: '23:59' }];
    const fixed = [E({ id: 9, teacher_id: 7, class_id: 1, subject_id: 9, day: 3, start_time: '08:00', end_time: '09:00' })];
    const r = tt.generate({ requirements: [{ class_id: 1, subject_id: 1, teacher_id: 1, sessions: 6 }], grid, days: [1, 2, 3, 4, 5], unavailability: unav, fixed });
    assert.strictEqual(r.unplaced.length, 0); assert.ok(r.entries.every((e) => e.day > 2)); assert.ok(!r.entries.some((e) => e.day === 3 && e.start_time === '08:00'));
    assert.deepStrictEqual(tt.findConflicts([...fixed, ...r.entries], unav), []);
  });
  await T('génération impossible : séances non placées signalées, jamais de conflit forcé', () => {
    const req = [{ class_id: 1, subject_id: 1, teacher_id: 1, sessions: 10 }, { class_id: 2, subject_id: 2, teacher_id: 1, sessions: 10 }];
    const r = tt.generate({ requirements: req, grid, days: [1], maxPerDay: 4 });
    assert.strictEqual(r.entries.length, 4); assert.strictEqual(r.unplaced.reduce((a, u) => a + u.missing, 0), 16);
    assert.deepStrictEqual(tt.findConflicts(r.entries), []);
  });
  await T('génération : charge maximale de l\'enseignant respectée', () => {
    const r = tt.generate({ requirements: [{ class_id: 1, subject_id: 1, teacher_id: 1, sessions: 6 }], grid, teacherMax: { 1: 4 } });
    assert.strictEqual(r.entries.length, 4); assert.deepStrictEqual(r.unplaced, [{ class_id: 1, subject_id: 1, teacher_id: 1, missing: 2 }]);
  });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
