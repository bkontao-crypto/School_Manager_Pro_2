// Phase 16 (Bibliothèque) : règles pures.
const assert = require('assert'), L = require('../server/services/library-calc');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); return null; } catch (e) { return e.status || e.message; } };
T('ISBN : formes valides (tirets, espaces, X final) normalisées ; clé de contrôle fausse ou format invalide refusés ; vide = null', () => {
  assert.strictEqual(L.cleanIsbn('978-0-306-40615-7'), '9780306406157'); assert.strictEqual(L.cleanIsbn(' 0 306 40615 2 '), '0306406152'); assert.strictEqual(L.cleanIsbn('0-8044-2957-x'), '080442957X'); assert.strictEqual(L.cleanIsbn(''), null); assert.strictEqual(L.cleanIsbn(null), null);
  for (const v of ['9780306406158', '0306406153', '12345', 'abcdefghij', '97803064061577']) assert.strictEqual(st(() => L.cleanIsbn(v)), 400, v);
});
T('code-barres : majuscules, 3 à 40 caractères sûrs ; génération automatique', () => { assert.strictEqual(L.cleanBarcode(' liv-000123 '), 'LIV-000123'); for (const v of ['ab', '', '-abc', 'a b c', "x';--", 'x'.repeat(41)]) assert.strictEqual(st(() => L.cleanBarcode(v)), 400, v); assert.strictEqual(L.autoBarcode(42), 'LIV-000042'); });
T('échéance : fin du jour d\'échéance ; retard compté en jours calendaires', () => {
  assert.strictEqual(L.dueAt('2026-11-02 10:30:00', 14), '2026-11-16 23:59:59'); assert.strictEqual(L.dueAt('2026-12-25 08:00:00', 14), '2027-01-08 23:59:59');
  assert.strictEqual(L.daysLate('2026-11-16 23:59:59', '2026-11-16 23:59:59'), 0); assert.strictEqual(L.daysLate('2026-11-16 23:59:59', '2026-11-17 00:00:00'), 1); assert.strictEqual(L.daysLate('2026-11-16 23:59:59', '2026-11-20 12:00:00'), 4); assert.strictEqual(L.daysLate('2026-11-16 23:59:59', '2026-11-01 12:00:00'), 0);
  const loan = { returned_at: null, due_at: '2026-11-16 23:59:59' }; assert.ok(!L.isOverdue(loan, '2026-11-16 23:59:59') && L.isOverdue(loan, '2026-11-17 00:00:01') && !L.isOverdue({ ...loan, returned_at: 'x' }, '2027-01-01 00:00:00'));
});
T('pénalité : jours × tarif, plafonnée, 0 si tarif nul ou pas de retard', () => { assert.strictEqual(L.fine(5, 50, 0), 250); assert.strictEqual(L.fine(100, 50, 1000), 1000); assert.strictEqual(L.fine(100, 50, 0), 5000); assert.strictEqual(L.fine(0, 50, 0), 0); assert.strictEqual(L.fine(5, 0, 0), 0); assert.strictEqual(L.fine(3, 33.5, 0), 101); });
T('réglages : valeurs par défaut, lecture depuis la base, validation des bornes et des noms', () => {
  assert.deepStrictEqual(L.readSettings([{ key: 'library_loan_days', value: '21' }, { key: 'library_fine_per_day', value: '25.5' }, { key: 'autre', value: '9' }, { key: 'library_renewals', value: 'x' }]), { ...L.DEFAULTS, loan_days: 21, fine_per_day: 25.5 });
  assert.deepStrictEqual(L.cleanSettings({ loan_days: '10', fine_per_day: 12.5 }), { loan_days: 10, fine_per_day: 12.5 }); for (const b of [{ loan_days: 0 }, { loan_days: 1.5 }, { loan_days: 'abc' }, { loan_days: '' }, { pirate: 1 }, { block_unpaid: 2 }, { fine_per_day: -1 }]) assert.strictEqual(st(() => L.cleanSettings(b)), 400, JSON.stringify(b));
});
T('droit d\'emprunter : plafond élève / personnel, retard bloquant, pénalités impayées bloquantes (désactivable)', () => {
  const c = L.DEFAULTS; assert.ok(L.canBorrow('student', { open: 2, overdue: 0, unpaid: 0 }, c).ok); assert.match(L.canBorrow('student', { open: 3, overdue: 0, unpaid: 0 }, c).reason, /maximal.*\(3\)/); assert.ok(L.canBorrow('staff', { open: 4, overdue: 0, unpaid: 0 }, c).ok && !L.canBorrow('staff', { open: 5, overdue: 0, unpaid: 0 }, c).ok);
  assert.match(L.canBorrow('student', { open: 1, overdue: 1, unpaid: 0 }, c).reason, /retard/); assert.match(L.canBorrow('student', { open: 0, overdue: 0, unpaid: 100 }, c).reason, /impayées/); assert.ok(L.canBorrow('student', { open: 0, overdue: 0, unpaid: 100 }, { ...c, block_unpaid: 0 }).ok);
});
T('prolongation : refusée si rendu, en retard, plafond atteint ou réservation en attente ; sinon nouvelle échéance', () => {
  const c = L.DEFAULTS, loan = { returned_at: null, due_at: '2026-11-16 23:59:59', renewals: 0 }, now = '2026-11-10 09:00:00';
  assert.deepStrictEqual(L.canRenew(loan, 0, c, now), { ok: true, due_at: '2026-11-30 23:59:59' }); assert.match(L.canRenew({ ...loan, returned_at: 'x' }, 0, c, now).reason, /déjà rendu/); assert.match(L.canRenew(loan, 0, c, '2026-11-18 09:00:00').reason, /en retard/);
  assert.match(L.canRenew({ ...loan, renewals: 1 }, 0, c, now).reason, /maximal/); assert.match(L.canRenew(loan, 2, c, now).reason, /réservation/); assert.ok(!L.canRenew(loan, 0, { ...c, renewals: 0 }, now).ok);
});
T('file de réservations : la plus ancienne active d\'abord ; retenue expirée détectée ; autres statuts ignorés', () => {
  const l = [{ id: 3, status: 'active', created_at: '2026-11-02 10:00:00' }, { id: 2, status: 'active', created_at: '2026-11-02 10:00:00' }, { id: 1, status: 'annulée', created_at: '2026-11-01 08:00:00' }, { id: 4, status: 'prête', created_at: '2026-10-30 08:00:00' }];
  assert.strictEqual(L.nextReservation(l).id, 2); assert.strictEqual(L.nextReservation([l[2]]), null); assert.strictEqual(L.holdUntil('2026-11-02 10:00:00', 3), '2026-11-05 23:59:59');
  assert.ok(L.holdExpired({ status: 'prête', expires_at: '2026-11-05 23:59:59' }, '2026-11-06 00:00:00') && !L.holdExpired({ status: 'prête', expires_at: '2026-11-05 23:59:59' }, '2026-11-05 23:59:59') && !L.holdExpired({ status: 'active', expires_at: '2020-01-01 00:00:00' }, '2026-11-06 00:00:00'));
});
T('exemplaire prêtable : en rayon, libre, et retenu seulement pour son bénéficiaire', () => {
  const c = { status: 'en_rayon' }; assert.ok(L.copyLendable(c, null, null, 's:1').ok); assert.match(L.copyLendable({ status: 'perdu' }, null, null, 's:1').reason, /perdu/); assert.match(L.copyLendable({ status: 'retiré' }, null, null, 's:1').reason, /retiré/); assert.match(L.copyLendable(c, { id: 1 }, null, 's:1').reason, /déjà prêté/);
  assert.match(L.copyLendable(c, null, { key: 's:2' }, 's:1').reason, /retenu/); assert.ok(L.copyLendable(c, null, { key: 's:1' }, 's:1').ok);
});
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
