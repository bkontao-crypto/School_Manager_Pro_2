// Phase 16 (RH) : règles pures — jours ouvrés, congés, double autorisation, paie paramétrable.
const assert = require('assert'), H = require('../server/services/hr-calc');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); return null; } catch (e) { return e.status || e.message; } };
const WD = [1, 2, 3, 4, 5];
T('dates : calendrier réel (29 février, 31 avril), jours ouvrés valides', () => { assert.ok(H.isDate('2028-02-29') && !H.isDate('2026-02-29') && !H.isDate('2026-04-31') && !H.isDate('2026-1-1') && !H.isDate(null)); assert.deepStrictEqual(H.cleanWorkDays('1,2,3,4,5'), WD); for (const v of ['', '7', '1,1', 'a', '-1']) assert.strictEqual(st(() => H.cleanWorkDays(v)), 400, v); });
T('jours ouvrés : week-ends et jours fériés exclus, bornes incluses', () => {
  assert.strictEqual(H.workingDays('2026-11-02', '2026-11-06', WD), 5); assert.strictEqual(H.workingDays('2026-11-02', '2026-11-08', WD), 5); assert.strictEqual(H.workingDays('2026-11-07', '2026-11-08', WD), 0);
  assert.strictEqual(H.workingDays('2026-11-02', '2026-11-06', WD, new Set(['2026-11-04'])), 4); assert.strictEqual(H.workingDays('2026-11-07', '2026-11-07', [6]), 1, 'samedi ouvré si configuré');
});
T('demande de congé : durée ouvrée, ordre des dates, deux années refusées, période sans jour ouvré refusée', () => {
  assert.strictEqual(H.leaveDays('2026-11-02', '2026-11-13', WD, new Set()), 10); assert.strictEqual(st(() => H.leaveDays('2026-11-10', '2026-11-02', WD)), 400); assert.strictEqual(st(() => H.leaveDays('2026-12-30', '2027-01-02', WD)), 400); assert.strictEqual(st(() => H.leaveDays('2026-11-07', '2026-11-08', WD)), 400); assert.strictEqual(st(() => H.leaveDays('2026-02-30', '2026-03-02', WD)), 400);
});
T('chevauchement de périodes (bornes incluses)', () => { const a = { start_date: '2026-11-02', end_date: '2026-11-06' }; assert.ok(H.overlaps(a, { start_date: '2026-11-06', end_date: '2026-11-10' }) && H.overlaps(a, { start_date: '2026-10-01', end_date: '2026-11-02' }) && !H.overlaps(a, { start_date: '2026-11-07', end_date: '2026-11-09' })); });
T('droit annuel : plein, proratisé l\'année d\'embauche (mois entiers dès le mois d\'embauche), nul avant embauche', () => { assert.strictEqual(H.entitlement(30, '2020-05-01', 2026), 30); assert.strictEqual(H.entitlement(30, '2026-01-15', 2026), 30); assert.strictEqual(H.entitlement(30, '2026-07-01', 2026), 15); assert.strictEqual(H.entitlement(30, '2026-10-20', 2026), 7.5); assert.strictEqual(H.entitlement(30, '2027-01-01', 2026), 0); assert.strictEqual(H.entitlement(30, null, 2026), 30); });
T('solde : pris, en attente, restant et disponible', () => assert.deepStrictEqual(H.balance(30, 12, 5), { entitled: 30, taken: 12, pending: 5, remaining: 18, available: 13 }));
T('double autorisation : on ne valide pas sa propre demande ; la paie est validée par une autre personne que celle qui l\'a calculée', () => {
  assert.ok(!H.canDecide(5, 5).ok && H.canDecide(5, 6).ok && H.canDecide(5, null).ok);
  assert.ok(H.canValidateRun({ status: 'calculé', calculated_by: 1 }, 2).ok); assert.match(H.canValidateRun({ status: 'calculé', calculated_by: 1 }, 1).reason, /autre personne/); for (const s of ['brouillon', 'validé', 'annulé']) assert.ok(!H.canValidateRun({ status: s, calculated_by: 1 }, 2).ok);
});
T('rubriques : validation du code, de la nature, du mode et des valeurs ; un gain ne peut pas dépendre du brut', () => {
  assert.deepStrictEqual(H.cleanComponent({ code: ' prime_x ', name: 'Prime', kind: 'gain', calc: 'fixe', value: '15000' }), { code: 'PRIME_X', name: 'Prime', kind: 'gain', calc: 'fixe', value: 15000, position: 100 });
  for (const b of [{ code: '1X', name: 'a', kind: 'gain', calc: 'fixe', value: 1 }, { code: 'AB', name: '', kind: 'gain', calc: 'fixe', value: 1 }, { code: 'AB', name: 'a', kind: 'prime', calc: 'fixe', value: 1 }, { code: 'AB', name: 'a', kind: 'gain', calc: 'pourcent_brut', value: 1 }, { code: 'AB', name: 'a', kind: 'retenue', calc: 'pourcent_base', value: 101 }, { code: 'AB', name: 'a', kind: 'retenue', calc: 'fixe', value: -1 }, { code: 'AB', name: 'a', kind: 'retenue', calc: 'fixe', value: 'x' }]) assert.strictEqual(st(() => H.cleanComponent(b)), 400, JSON.stringify(b));
});
T('bulletin : base + gains = brut ; retenues fixes, % de la base, % du brut ; net = brut − retenues', () => {
  const s = H.computeSlip({ base: 200000, components: [{ code: 'TRANS', name: 'Transport', kind: 'gain', calc: 'fixe', value: 15000, position: 10 }, { code: 'ANC', name: 'Ancienneté', kind: 'gain', calc: 'pourcent_base', value: 5, position: 20 }, { code: 'SOC', name: 'Cotisation', kind: 'retenue', calc: 'pourcent_brut', value: 4, position: 10 }, { code: 'AVA', name: 'Avance', kind: 'retenue', calc: 'fixe', value: 10000, position: 20 }, { code: 'MUT', name: 'Mutuelle', kind: 'retenue', calc: 'pourcent_base', value: 1, position: 30 }] });
  assert.deepStrictEqual([s.base, s.gross, s.deductions, s.net], [200000, 225000, 21000, 204000]); assert.deepStrictEqual(s.lines.map((l) => [l.code, l.amount]), [['BASE', 200000], ['TRANS', 15000], ['ANC', 10000], ['SOC', 9000], ['AVA', 10000], ['MUT', 2000]]); assert.deepStrictEqual(s.warnings, []);
});
T('bulletin : l\'ordre de calcul est celui de « position » puis du code, quel que soit l\'ordre d\'entrée ; arrondi paramétrable', () => {
  const comps = [{ code: 'B', name: 'b', kind: 'gain', calc: 'fixe', value: 1, position: 2 }, { code: 'A', name: 'a', kind: 'gain', calc: 'fixe', value: 1, position: 2 }, { code: 'C', name: 'c', kind: 'gain', calc: 'fixe', value: 1, position: 1 }];
  assert.deepStrictEqual(H.computeSlip({ base: 10, components: comps }).lines.map((l) => l.code), ['BASE', 'C', 'A', 'B']); assert.deepStrictEqual(H.computeSlip({ base: 10, components: [...comps].reverse() }).lines.map((l) => l.code), ['BASE', 'C', 'A', 'B']);
  assert.strictEqual(H.computeSlip({ base: 100, components: [{ code: 'T', name: 't', kind: 'gain', calc: 'pourcent_base', value: 3.333, position: 1 }], decimals: 2 }).gross, 103.33); assert.strictEqual(H.computeSlip({ base: 100, components: [{ code: 'T', name: 't', kind: 'gain', calc: 'pourcent_base', value: 3.333, position: 1 }], decimals: 0 }).gross, 103);
});
T('bulletin : congé sans solde déduit au prorata des jours ouvrés ; net jamais négatif (avertissement) ; base nulle signalée', () => {
  const s = H.computeSlip({ base: 220000, components: [], unpaidDays: 3, workDaysInMonth: 22 }); assert.strictEqual(s.deductions, 30000); assert.strictEqual(s.net, 190000); assert.strictEqual(s.lines.find((l) => l.code === 'CSS').amount, 30000);
  assert.strictEqual(H.computeSlip({ base: 100, components: [], unpaidDays: 40, workDaysInMonth: 22 }).deductions, 100, 'plafonné au salaire'); assert.strictEqual(H.unpaidDeduction(100, 0, 22), 0); assert.strictEqual(H.unpaidDeduction(100, 3, 0), 0);
  const n = H.computeSlip({ base: 1000, components: [{ code: 'R', name: 'r', kind: 'retenue', calc: 'fixe', value: 5000, position: 1 }] }); assert.deepStrictEqual([n.net, n.deductions, n.warnings.length], [0, 1000, 1]); assert.ok(H.computeSlip({ base: 0, components: [] }).warnings.some((w) => /nul/.test(w)));
});
T('salarié horaire, période de paie et couverture de contrat', () => {
  assert.strictEqual(H.hourlyBase(2500, 40), 100000); for (const h of [-1, 745, 'x']) assert.strictEqual(st(() => H.hourlyBase(2500, h)), 400); assert.strictEqual(H.cleanPeriod('2026-11'), '2026-11'); for (const p of ['2026-13', '2026-1', '26-11', null]) assert.strictEqual(st(() => H.cleanPeriod(p)), 400);
  assert.deepStrictEqual(H.monthBounds('2028-02'), { start: '2028-02-01', end: '2028-02-29' }); const c = { status: 'actif', start_date: '2026-09-01', end_date: null };
  assert.ok(H.contractCovers(c, '2026-11') && H.contractCovers(c, '2026-09') && !H.contractCovers(c, '2026-08') && !H.contractCovers({ ...c, end_date: '2026-10-31' }, '2026-11') && H.contractCovers({ ...c, end_date: '2026-11-01' }, '2026-11') && !H.contractCovers({ ...c, status: 'terminé' }, '2026-11'));
});
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
