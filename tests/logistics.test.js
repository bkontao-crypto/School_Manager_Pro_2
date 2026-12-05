// Phase 13 : calculs de stock, maintenance et transport (fonctions pures, aucune base ni serveur requis).
const assert = require('assert'), L = require('../server/services/logistics-calc');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
(async () => {
  await T('stock : entrée, sortie, ajustement ; arrondi à 3 décimales', () => {
    assert.deepStrictEqual(L.applyMovement(10, { type: 'entrée', quantity: 5 }), { delta: 5, after: 15 }); assert.deepStrictEqual(L.applyMovement(10, { type: 'sortie', quantity: 4 }), { delta: -4, after: 6 });
    assert.deepStrictEqual(L.applyMovement(10, { type: 'ajustement', delta: -3 }), { delta: -3, after: 7 }); assert.strictEqual(L.applyMovement(0.1, { type: 'entrée', quantity: 0.2 }).after, 0.3);
  });
  await T('stock : sortie supérieure au stock refusée, stock jamais négatif', () => {
    assert.throws(() => L.applyMovement(3, { type: 'sortie', quantity: 4 }), /Stock insuffisant/); assert.strictEqual(L.applyMovement(3, { type: 'sortie', quantity: 3 }).after, 0); assert.throws(() => L.applyMovement(3, { type: 'ajustement', delta: -3.001 }), /insuffisant/);
  });
  await T('stock : quantités et types invalides refusés (400)', () => {
    for (const m of [{ type: 'entrée', quantity: 0 }, { type: 'entrée', quantity: -1 }, { type: 'entrée', quantity: 'x' }, { type: 'sortie' }, { type: 'ajustement', delta: 0 }, { type: 'vol', quantity: 1 }, { type: 'entrée', quantity: 1.0001 }]) assert.throws(() => L.applyMovement(10, m), (e) => e.status === 400);
  });
  await T('seuil : alerte au franchissement seulement (pas à chaque sortie), stock bas et valorisation', () => {
    assert.strictEqual(L.crossedThreshold(10, 5, 5), true); assert.strictEqual(L.crossedThreshold(5, 3, 5), false, 'déjà sous le seuil'); assert.strictEqual(L.crossedThreshold(10, 6, 5), false);
    assert.deepStrictEqual(L.lowStock([{ active: 1, quantity: 2, min_threshold: 5 }, { active: 1, quantity: 9, min_threshold: 5 }, { active: 0, quantity: 0, min_threshold: 5 }]).length, 1);
    assert.strictEqual(L.valuation([{ quantity: 10, unit_cost: 250 }, { quantity: 3, unit_cost: null }]), 2500); assert.strictEqual(L.inventoryDelta(12, 10), -2);
  });
  await T('maintenance : prochaine échéance, état (en retard / bientôt / ok / non planifiée)', () => {
    assert.strictEqual(L.nextDue('2026-10-01', 30), '2026-10-31'); assert.strictEqual(L.nextDue(null, 30), null); assert.strictEqual(L.nextDue('2026-10-01', null), null);
    assert.deepStrictEqual(['2026-10-31', '2026-11-10', '2026-12-31', null].map((d) => L.dueStatus(d, '2026-11-02')), ['en retard', 'bientôt', 'ok', 'non planifiée']);
  });
  await T('maintenance : cycle de vie des ordres (pas de retour en arrière, terminal définitif)', () => {
    assert.ok(L.canTransition('ouverte', 'en cours')); assert.ok(L.canTransition('en cours', 'terminée')); assert.ok(!L.canTransition('ouverte', 'terminée')); assert.ok(!L.canTransition('terminée', 'en cours')); assert.ok(!L.canTransition('annulée', 'ouverte')); assert.ok(!L.canTransition('x', 'y'));
  });
  await T('transport : échéance des documents (expiré, bientôt, valide, non renseigné)', () => {
    assert.deepStrictEqual(['2026-11-01', '2026-11-20', '2027-06-01', null].map((d) => L.expiryStatus(d, '2026-11-02')), ['expiré', 'bientôt', 'valide', 'non renseigné']); assert.strictEqual(L.expiryStatus('2026-11-02', '2026-11-02'), 'bientôt', 'expire aujourd\'hui : encore utilisable');
  });
  await T('transport : conflits de tournées (même véhicule ou chauffeur à la même heure) et capacité', () => {
    const a = { vehicle_id: 1, driver_id: 1, departure_time: '06:30' }; assert.ok(L.routeConflict(a, { vehicle_id: 1, driver_id: 2, departure_time: '06:30' })); assert.ok(L.routeConflict(a, { vehicle_id: 2, driver_id: 1, departure_time: '06:30' }));
    assert.ok(!L.routeConflict(a, { vehicle_id: 1, driver_id: 1, departure_time: '16:30' })); assert.ok(!L.routeConflict(a, { vehicle_id: 2, driver_id: 2, departure_time: '06:30' })); assert.ok(!L.routeConflict({ vehicle_id: null, driver_id: null, departure_time: null }, { vehicle_id: null, driver_id: null, departure_time: null }));
    assert.strictEqual(L.capacityLeft(30, 28), 2); assert.ok(L.capacityLeft(30, 30) <= 0);
  });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
