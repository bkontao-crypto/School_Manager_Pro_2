// Phase 11 : calcul paramétrable des moyennes / classements et dessin du QR dans le PDF (fonctions pures, sans base).
const assert = require('assert'), g = require('../server/services/grading'), { drawQr } = require('../server/services/qrpdf'), { Pdf } = require('../server/services/pdf');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const input = () => ({
  subjects: [{ id: 1, name: 'A', coef: 3 }, { id: 2, name: 'B', coef: 2 }], students: [{ id: 1 }, { id: 2 }, { id: 3 }], assessed: [1, 2],
  rows: [{ student_id: 1, subject_id: 1, score: 12, scale: 20, coefficient: 1 }, { student_id: 1, subject_id: 1, score: 15, scale: 20, coefficient: 2 }, { student_id: 1, subject_id: 2, score: 8, scale: 10, coefficient: 1 },
    { student_id: 2, subject_id: 1, score: 9, scale: 20, coefficient: 1 }, { student_id: 3, subject_id: 1, score: 9, scale: 20, coefficient: 1 }],
});
(async () => {
  await T('configuration par défaut : résultats identiques à l\'ancien calcul (14,8 / 9 / 9 ; rangs 1, 2, 2 ; classe 10,93)', () => {
    const r = g.computeClass(input()); const [s1, s2, s3] = r.students;
    assert.strictEqual(s1.subjects[1], 14); assert.strictEqual(s1.subjects[2], 16); assert.strictEqual(s1.average, 14.8); assert.strictEqual(s2.average, 9); assert.strictEqual(s2.subjects[2], null);
    assert.deepStrictEqual([s1.rank, s2.rank, s3.rank], [1, 2, 2]); assert.strictEqual(r.stats.class_average, 10.93); assert.strictEqual(r.stats.success_rate, 33.33); assert.strictEqual(r.stats.best, 14.8);
    assert.strictEqual(s1.mention, 'Bien'); assert.strictEqual(s2.mention, 'Insuffisant');
  });
  await T('notes manquantes : « zero » compte 0 dans les matières évaluées ; « ignore » les saute', () => {
    const r = g.computeClass(input(), { missing: 'zero' }); assert.strictEqual(r.students[1].average, 5.4); assert.strictEqual(r.students[0].average, 14.8);
    const noB = { ...input(), assessed: [1] }; assert.strictEqual(g.computeClass(noB, { missing: 'zero' }).students[1].average, 9, 'matière non évaluée : jamais comptée');
  });
  await T('classement : « dense » donne 1, 2, 2 puis 3 ; « competition » donne 1, 2, 2 puis 4', () => {
    const mk = (avgRows) => ({ subjects: [{ id: 1, name: 'A', coef: 1 }], students: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], assessed: [1], rows: avgRows.map((v, i) => ({ student_id: i + 1, subject_id: 1, score: v, scale: 20, coefficient: 1 })) });
    assert.deepStrictEqual(g.computeClass(mk([15, 12, 12, 8]), { rank: 'competition' }).students.map((s) => s.rank), [1, 2, 2, 4]); assert.deepStrictEqual(g.computeClass(mk([15, 12, 12, 8]), { rank: 'dense' }).students.map((s) => s.rank), [1, 2, 2, 3]);
  });
  await T('arrondi et moyenne de passage paramétrables', () => {
    const r0 = g.computeClass(input(), { decimals: 0, pass_mark: 9 }); assert.strictEqual(r0.students[0].average, 15); assert.strictEqual(r0.stats.success_rate, 100);
    const r1 = g.computeClass(input(), { decimals: 1 }); assert.strictEqual(r1.stats.class_average, 10.9);
  });
  await T('mentions personnalisées : seuils triés, palier 0 obligatoire, doublons et libellés invalides refusés', () => {
    assert.strictEqual(g.mention(13, [{ min: 0, label: 'Non admis' }, { min: 12, label: 'Admis' }]), 'Admis'); assert.strictEqual(g.mention(null), ''); assert.strictEqual(g.mention(9.99), 'Insuffisant');
    assert.throws(() => g.normalize({ mentions: [{ min: 10, label: 'X' }] }), /commencer à 0/); assert.throws(() => g.normalize({ mentions: [{ min: 0, label: 'A' }, { min: 0, label: 'B' }] }), /même seuil/); assert.throws(() => g.normalize({ mentions: [{ min: 0, label: '' }] }), /invalide/);
  });
  await T('validation de la configuration : valeurs hors limites refusées (400)', () => {
    for (const bad of [{ decimals: 9 }, { decimals: 1.5 }, { pass_mark: 25 }, { missing: 'x' }, { rank: 'x' }]) assert.throws(() => g.normalize(bad), (e) => e.status === 400);
    assert.strictEqual(g.normalize({ only_validated: 'true' }).only_validated, true); assert.strictEqual(g.normalize({}).decimals, 2); assert.strictEqual(g.normalize({}).teacher_self_validate, true); assert.strictEqual(g.normalize({ teacher_self_validate: false }).teacher_self_validate, false); assert.strictEqual(g.normalize({ teacher_self_validate: 'true' }).teacher_self_validate, true);
  });
  await T('barème différent de 20 : 8/10 vaut 16/20 ; coefficients d\'évaluation pondérés', () => { const r = g.computeClass(input()); assert.strictEqual(r.students[0].subjects[2], 16); });
  await T('QR dans le PDF : un module noir par run, PDF valide', () => {
    const rec = []; const fake = { rect: (...a) => rec.push(a) }; const m = [[1, 1, 0], [0, 1, 0], [1, 0, 1]]; drawQr(fake, { size: 3, get: (r, c) => !!m[r][c] }, 10, 20, 70);
    assert.strictEqual(rec.length, 1 + 4, 'fond + 4 runs (2+1+1+1)'); const dark = rec.filter((a) => a[4].fill[0] === 0); assert.strictEqual(dark.length, 4); assert.ok(Math.abs(dark[0][2] - 2 * (70 / 7)) < 1e-9, 'run de 2 modules');
    const p = new Pdf().page(); drawQr(p, { size: 3, get: (r, c) => !!m[r][c] }, 10, 20, 70); const b = p.toBuffer(); assert.ok(b.slice(0, 5).toString() === '%PDF-' && b.toString('latin1').includes('%%EOF'));
  });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
