// Phase 16 (cantine, tickets, réunions) : règles pures.
const assert = require('assert'), S = require('../server/services/services-calc');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); return null; } catch (e) { return e.status || e.message; } };
T('jours de la semaine (lundi = 1) et liste de jours validée', () => { assert.strictEqual(S.weekday('2026-11-02'), 1); assert.strictEqual(S.weekday('2026-11-08'), 0); assert.deepStrictEqual(S.cleanDays('3,1,2'), [1, 2, 3]); for (const v of ['', '7', '1,1', 'x']) assert.strictEqual(st(() => S.cleanDays(v)), 400, v); });
T('formule de cantine : code, libellé, prix (forfait ou repas obligatoire), jours', () => {
  assert.deepStrictEqual(S.cleanPlan({ code: ' forfait ', name: 'Forfait', price_month: '15000' }), { code: 'FORFAIT', name: 'Forfait', price_month: 15000, price_meal: 0, days: '1,2,3,4,5' }); assert.strictEqual(S.cleanPlan({ code: 'OCC', name: 'Occasionnel', price_meal: 500, days: [1, 3] }).days, '1,3');
  for (const b of [{ code: '1', name: 'a', price_month: 1 }, { code: 'AB', name: '', price_month: 1 }, { code: 'AB', name: 'a' }, { code: 'AB', name: 'a', price_month: -1 }, { code: 'AB', name: 'a', price_meal: 'x' }]) assert.strictEqual(st(() => S.cleanPlan(b)), 400, JSON.stringify(b));
});
T('repas servi : abonnement actif, période, jour prévu, pas de doublon ; raisons explicites', () => {
  const sub = { status: 'actif', start_date: '2026-09-01', end_date: null }, plan = { days: '1,2,3,4,5' };
  assert.ok(S.canServe(sub, plan, '2026-11-03', false).ok); assert.match(S.canServe(null, null, '2026-11-03', false).reason, /Aucun abonnement/); assert.match(S.canServe({ ...sub, status: 'suspendu' }, plan, '2026-11-03', false).reason, /suspendu/);
  assert.match(S.canServe(sub, plan, '2026-08-31', false).reason, /période/); assert.match(S.canServe({ ...sub, end_date: '2026-10-31' }, plan, '2026-11-03', false).reason, /période/); assert.ok(S.canServe({ ...sub, end_date: '2026-11-03' }, plan, '2026-11-03', false).ok);
  assert.match(S.canServe(sub, plan, '2026-11-07', false).reason, /non prévu/); assert.match(S.canServe(sub, plan, '2026-11-03', true).reason, /déjà servi/);
});
T('facturation : forfait mensuel prioritaire, sinon repas × prix ; arrondi', () => { assert.deepStrictEqual(S.billing({ price_month: 15000, price_meal: 0 }, 12), { meals: 12, amount: 15000, basis: 'forfait' }); assert.deepStrictEqual(S.billing({ price_month: 0, price_meal: 500 }, 12), { meals: 12, amount: 6000, basis: 'repas' }); assert.strictEqual(S.billing({ price_month: 0, price_meal: 333.5 }, 3).amount, 1001); assert.strictEqual(S.billing({ price_month: 0, price_meal: 500 }, 0).amount, 0); });
T('ticket : échéance selon la priorité (4 h, 24 h, 72 h, 168 h) et retard', () => {
  assert.strictEqual(S.dueAt('2026-11-02 10:00:00', 'urgente'), '2026-11-02 14:00:00'); assert.strictEqual(S.dueAt('2026-11-02 10:00:00', 'haute'), '2026-11-03 10:00:00'); assert.strictEqual(S.dueAt('2026-11-02 10:00:00', 'normale'), '2026-11-05 10:00:00'); assert.strictEqual(S.dueAt('2026-11-02 10:00:00', 'basse'), '2026-11-09 10:00:00');
  const t = { status: 'ouvert', due_at: '2026-11-02 14:00:00' }; assert.ok(!S.isOverdue(t, '2026-11-02 14:00:00') && S.isOverdue(t, '2026-11-02 14:00:01') && !S.isOverdue({ ...t, status: 'résolu' }, '2030-01-01 00:00:00') && !S.isOverdue({ ...t, status: 'clos' }, '2030-01-01 00:00:00'));
});
T('ticket : transitions autorisées ; le demandeur ne traite ni ne clôt avant résolution ; un ticket clos est définitif', () => {
  const ok = (a, b, who) => S.canTransition(a, b, who).ok; assert.ok(ok('ouvert', 'en_cours', 'handler') && ok('en_cours', 'résolu', 'handler') && ok('résolu', 'clos', 'handler') && ok('en_cours', 'ouvert', 'handler') && ok('ouvert', 'résolu', 'handler'));
  assert.ok(ok('résolu', 'ouvert', 'requester') && ok('résolu', 'clos', 'requester')); assert.ok(!ok('ouvert', 'en_cours', 'requester') && !ok('en_cours', 'résolu', 'requester') && !ok('ouvert', 'clos', 'handler') && !ok('clos', 'ouvert', 'handler')); assert.match(S.canTransition('ouvert', 'en_cours', 'requester').reason, /assistance/); assert.match(S.canTransition('clos', 'ouvert', 'handler').reason, /impossible/); assert.ok(!ok('inconnu', 'clos', 'handler'));
});
T('réunions : créneau valide (≤ 12 h), chevauchement strict (bout à bout autorisé)', () => {
  assert.deepStrictEqual(S.cleanSlot('2026-11-10T09:00', '2026-11-10 10:30'), { starts_at: '2026-11-10 09:00:00', ends_at: '2026-11-10 10:30:00' }); for (const [a, b] of [['2026-11-10 10:00', '2026-11-10 09:00'], ['2026-11-10 10:00', '2026-11-10 10:00'], ['demain', '2026-11-10 10:00'], ['2026-11-10 08:00', '2026-11-10 20:01'], ['2026-13-10 08:00', '2026-13-10 09:00']]) assert.strictEqual(st(() => S.cleanSlot(a, b)), 400, a + b);
  const a = { starts_at: '2026-11-10 09:00:00', ends_at: '2026-11-10 10:00:00' }; assert.ok(S.overlap(a, { starts_at: '2026-11-10 09:59:59', ends_at: '2026-11-10 11:00:00' }) && !S.overlap(a, { starts_at: '2026-11-10 10:00:00', ends_at: '2026-11-10 11:00:00' }) && !S.overlap(a, { starts_at: '2026-11-10 08:00:00', ends_at: '2026-11-10 09:00:00' }));
});
T('présences d\'une réunion : décompte et taux sur les réponses données', () => { assert.deepStrictEqual(S.attendanceStats([{ attendance: 'présent' }, { attendance: 'présent' }, { attendance: 'absent' }, { attendance: 'excusé' }, { attendance: 'invité' }]), { invité: 1, présent: 2, excusé: 1, absent: 1, total: 5, rate: 50 }); assert.strictEqual(S.attendanceStats([{ attendance: 'invité' }]).rate, null); assert.strictEqual(S.attendanceStats([]).total, 0); });
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
