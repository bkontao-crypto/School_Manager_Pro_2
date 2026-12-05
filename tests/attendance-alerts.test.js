// Phase 10 : règles d'alerte d'assiduité (fonctions pures, aucune base ni serveur requis).
const assert = require('assert'), al = require('../server/services/attendance-alerts');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const R = (d, status = 'absent') => ({ date: d, status });
(async () => {
  await T('addDays : changement de mois et d\'année', () => { assert.strictEqual(al.addDays('2026-11-02', -2), '2026-10-31'); assert.strictEqual(al.addDays('2026-12-31', 1), '2027-01-01'); });
  await T('5 absences non justifiées sur 30 jours -> alerte ; 4 -> rien ; justifiées non comptées', () => {
    const four = ['2026-10-05', '2026-10-09', '2026-10-14', '2026-10-20'].map((d) => R(d));
    assert.ok(!al.evaluate(four, '2026-10-20').some((a) => a.rule === 'absences_30j'));
    const five = [...four, R('2026-10-27')]; const a = al.evaluate(five, '2026-10-27').find((x) => x.rule === 'absences_30j'); assert.ok(a); assert.strictEqual(a.count, 5); assert.strictEqual(a.period_key, '2026-10');
    assert.ok(!al.evaluate([...four, R('2026-10-27', 'absence justifiée')], '2026-10-27').some((x) => x.rule === 'absences_30j'));
  });
  await T('fenêtre glissante de 30 jours : une absence trop ancienne n\'est pas comptée', () => {
    const recs = ['2026-09-01', '2026-10-09', '2026-10-14', '2026-10-20', '2026-10-27'].map((d) => R(d)); assert.ok(!al.evaluate(recs, '2026-10-27').some((a) => a.rule === 'absences_30j'));
  });
  await T('même situation réévaluée : même clé de période (la base refusera le doublon)', () => {
    const recs = ['2026-10-05', '2026-10-09', '2026-10-14', '2026-10-20', '2026-10-27'].map((d) => R(d));
    const a = al.evaluate(recs, '2026-10-27'), b = al.evaluate([...recs, R('2026-10-28')], '2026-10-28');
    assert.strictEqual(a.find((x) => x.rule === 'absences_30j').period_key, b.find((x) => x.rule === 'absences_30j').period_key);
  });
  await T('retards : 4 sur 30 jours -> alerte', () => { const recs = ['2026-10-05', '2026-10-09', '2026-10-14', '2026-10-20'].map((d) => R(d, 'retard')); assert.ok(al.evaluate(recs, '2026-10-20').some((a) => a.rule === 'retards_30j')); });
  await T('absences consécutives : 3 jours d\'école de suite (week-end sauté) -> alerte clé = début de série', () => {
    const recs = ['2026-10-29', '2026-10-30', '2026-10-31'].map((d) => R(d)); // jeu, ven, sam (samedi ouvré)
    const a = al.evaluate(recs, '2026-10-31').find((x) => x.rule === 'absences_consecutives'); assert.ok(a); assert.strictEqual(a.count, 3); assert.strictEqual(a.period_key, '2026-10-29');
    const sunday = al.evaluate(['2026-10-30', '2026-10-31', '2026-11-02'].map((d) => R(d)), '2026-11-02').find((x) => x.rule === 'absences_consecutives'); assert.ok(sunday, 'le dimanche fermé est sauté');
    assert.ok(!al.evaluate(['2026-10-26', '2026-10-28', '2026-10-30'].map((d) => R(d)), '2026-10-30').some((x) => x.rule === 'absences_consecutives'), 'jours non consécutifs');
  });
  await T('statut journalier déduit des séances : absent seulement si toutes les séances sont des absences', () => {
    assert.strictEqual(al.dayStatusFromSessions(['absent', 'absent']), 'absent'); assert.strictEqual(al.dayStatusFromSessions(['absent', 'présent']), null); assert.strictEqual(al.dayStatusFromSessions([]), null);
  });
  await T('recouvrement de justificatifs : bornes incluses', () => {
    const j = (a, b) => ({ from_date: a, to_date: b }); assert.ok(al.rangesOverlap(j('2026-10-01', '2026-10-05'), j('2026-10-05', '2026-10-09'))); assert.ok(!al.rangesOverlap(j('2026-10-01', '2026-10-04'), j('2026-10-05', '2026-10-09')));
  });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
