// Phase 12 : calculs financiers (fonctions pures, aucune base ni serveur requis).
const assert = require('assert'), f = require('../server/services/finance-calc');
let ok = 0, ko = 0; const T = async (n, fn) => { try { await fn(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
(async () => {
  await T('numéro de reçu : format, remplissage à 6 chiffres, séquence invalide refusée', () => { assert.strictEqual(f.receiptNumber(2026, 1), 'REC-2026-000001'); assert.strictEqual(f.receiptNumber(2026, 123456), 'REC-2026-123456'); assert.throws(() => f.receiptNumber(2026, 0)); assert.throws(() => f.receiptNumber(2026, 1.5)); });
  await T('clôture de caisse : conforme, excédent, manquant ; pas d\'erreur de virgule flottante', () => {
    assert.deepStrictEqual(f.cashClose({ opening: 10000, cashIn: 50000, cashOut: 5000, counted: 55000 }), { expected: 55000, counted: 55000, variance: 0, status: 'conforme' });
    assert.strictEqual(f.cashClose({ opening: 0, cashIn: 100, cashOut: 0, counted: 120 }).status, 'excédent'); const m = f.cashClose({ opening: 0, cashIn: 100, cashOut: 0, counted: 90 }); assert.strictEqual(m.variance, -10); assert.strictEqual(m.status, 'manquant');
    assert.strictEqual(f.cashClose({ opening: 0, cashIn: 0.1 + 0.2, cashOut: 0, counted: 0.3 }).variance, 0);
  });
  await T('budget : réalisé = validées, engagé = en attente, rejetées ignorées, reste et pourcentage', () => {
    const r = f.budgetLines([{ category_id: 1, name: 'Fournitures', amount: 100000 }, { category_id: 2, name: 'Transport', amount: 50000 }], [{ category_id: 1, amount: 30000, status: 'validée' }, { category_id: 1, amount: 20000, status: 'validée' }, { category_id: 1, amount: 10000, status: 'en attente' }, { category_id: 1, amount: 99999, status: 'rejetée' }]);
    const l = r.lines.find((x) => x.category_id === 1); assert.deepStrictEqual([l.used, l.pending, l.remaining, l.percent, l.over], [50000, 10000, 50000, 50, false]); assert.strictEqual(r.totals.budget, 150000); assert.strictEqual(r.totals.used, 50000);
  });
  await T('budget : dépassement signalé, catégorie sans budget affichée avec budget 0', () => {
    const r = f.budgetLines([{ category_id: 1, name: 'A', amount: 1000 }], [{ category_id: 1, amount: 1500, status: 'validée' }, { category_id: 9, name: 'Imprévus', amount: 200, status: 'validée' }]);
    assert.strictEqual(r.lines.find((x) => x.category_id === 1).over, true); const u = r.lines.find((x) => x.category_id === 9); assert.strictEqual(u.budget, 0); assert.strictEqual(u.percent, null); assert.strictEqual(u.over, true);
  });
  await T('wouldExceed : égalité autorisée, dépassement d\'un centime refusé', () => { assert.strictEqual(f.wouldExceed(1000, 900, 100), false); assert.strictEqual(f.wouldExceed(1000, 900, 100.01), true); assert.strictEqual(f.wouldExceed(0, 0, 1), true); });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
