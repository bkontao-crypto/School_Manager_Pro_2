// Phase 5 (Superadmin) : règles pures (quotas, packs, annonces, assistance, incidents, accès support, audit) et nouveaux statuts de licence — SANS base.
const assert = require('assert'), C = require('../server/services/platform-calc'), L = require('../server/services/licence');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); } catch (e) { return e.status; } return null; };
(async () => {
  await T('quotas : normalisation, clé inconnue, valeur négative ou décimale refusées, null = illimité', () => {
    assert.deepStrictEqual(C.normalizeQuotas({ users: 10, students: null }), { users: 10, students: null });
    assert.deepStrictEqual(C.normalizeQuotas(undefined), {});
    for (const b of [{ pirate: 1 }, { users: -1 }, { users: 1.5 }, { users: '10' }, [], 'x']) assert.strictEqual(st(() => C.normalizeQuotas(b)), 400, JSON.stringify(b));
  });
  await T('checkQuota : plafond atteint refusé, un cran avant accepté, absent/null illimité, plafond 0 bloque', () => {
    assert.strictEqual(C.checkQuota({ students: 10 }, { students: 10 }, 'students').allowed, false);
    assert.strictEqual(C.checkQuota({ students: 10 }, { students: 9 }, 'students').allowed, true);
    assert.strictEqual(C.checkQuota({ students: 10 }, { students: 5 }, 'students', 6).allowed, false);
    assert.strictEqual(C.checkQuota({}, { students: 999 }, 'students').allowed, true);
    assert.strictEqual(C.checkQuota({ students: null }, { students: 999 }, 'students').remaining, null);
    assert.strictEqual(C.checkQuota({ students: 0 }, { students: 0 }, 'students').allowed, false);
  });
  await T('rapport de quotas : ok / proche (≥ 90 %) / dépassé / illimité', () => {
    const r = Object.fromEntries(C.quotaReport({ users: 100, students: 10, classes: 10 }, { users: 50, students: 9, classes: 12 }).map((x) => [x.key, x]));
    assert.strictEqual(r.users.state, 'ok'); assert.strictEqual(r.students.state, 'proche'); assert.strictEqual(r.classes.state, 'depasse'); assert.strictEqual(r.schools.state, 'illimite');
    assert.strictEqual(r.users.percent, 50);
  });
  await T('pack : création valide ; code, nom, modules, tarif, durée, fonctionnalités invalides refusés', () => {
    const v = C.validatePack({ code: ' Pro-1 ', name: 'Pro', modules: ['students', 'finance', 'students'], quotas: { users: 5 }, price_monthly: 10, duration_days: 365, features: { messaging_video: false } });
    assert.strictEqual(v.code, 'pro-1'); assert.deepStrictEqual(v.modules, ['students', 'finance']);
    for (const b of [{ code: 'A B', name: 'x' }, { code: 'ok', name: '' }, { code: 'ok', name: 'xx', modules: ['A B'] }, { code: 'ok', name: 'xx', price_monthly: -1 }, { code: 'ok', name: 'xx', duration_days: 0 }, { code: 'ok', name: 'xx', features: { inconnue: true } }]) assert.strictEqual(st(() => C.validatePack(b)), 400, JSON.stringify(b));
  });
  await T('pack : modification partielle (seuls les champs fournis), vide refusée ; duplication avec nouveau code', () => {
    assert.deepStrictEqual(C.validatePack({ price_monthly: 20 }, { partial: true }), { price_monthly: 20 });
    assert.strictEqual(st(() => C.validatePack({}, { partial: true })), 400);
    const d = C.duplicatePack({ name: 'Premium', modules: ['a'], quotas: { users: 9 }, price_monthly: 5, features: {} }, { code: 'premium-bis' });
    assert.strictEqual(d.name, 'Premium (copie)'); assert.strictEqual(d.code, 'premium-bis'); assert.deepStrictEqual(d.quotas, { users: 9 });
    assert.strictEqual(st(() => C.duplicatePack({ name: 'P' }, { code: '!' })), 400);
  });
  await T('annonce : valide ; titre trop court, ciblage invalide, fin avant début refusés', () => {
    const v = C.validateAnnouncement({ title: 'Maintenance', body: 'Samedi 22h', severity: 'important', tenant_ids: [1, 1, 2] }); assert.deepStrictEqual(v.tenant_ids, [1, 2]);
    for (const b of [{ title: 'x', body: 'abc' }, { title: 'abc', body: 'abc', tenant_ids: ['a'] }, { title: 'abc', body: 'abc', severity: 'folle' }, { title: 'abc', body: 'abc', starts_at: '2026-12-02', ends_at: '2026-12-01' }, { title: 'abc', body: 'abc', starts_at: 'hier' }]) assert.strictEqual(st(() => C.validateAnnouncement(b)), 400, JSON.stringify(b));
  });
  await T('assistance : transitions contrôlées (clos final → 409), priorité validée, mise à jour vide refusée', () => {
    assert.strictEqual(C.validateSupportRequest({ subject: 'Connexion', body: 'Impossible' }).priority, 'normale');
    assert.deepStrictEqual(C.validateSupportUpdate({ status: 'en_cours' }, { status: 'ouvert' }), { status: 'en_cours' });
    assert.strictEqual(st(() => C.validateSupportUpdate({ status: 'ouvert' }, { status: 'clos' })), 409);
    assert.strictEqual(st(() => C.validateSupportUpdate({ status: 'zzz' }, { status: 'ouvert' })), 400);
    assert.strictEqual(st(() => C.validateSupportUpdate({}, { status: 'ouvert' })), 400);
  });
  await T('incidents : gravité validée, transitions ouvert → en_cours → résolu, retour interdit depuis ouvert vers ouvert inchangé', () => {
    assert.strictEqual(C.validateIncident({ title: 'Panne', severity: 'critique' }).severity, 'critique');
    assert.strictEqual(st(() => C.validateIncident({ title: 'Panne', severity: 'x' })), 400);
    assert.deepStrictEqual(C.validateIncidentUpdate({ status: 'resolu' }, { status: 'en_cours' }), { status: 'resolu' });
    assert.strictEqual(st(() => C.validateIncidentUpdate({ status: 'ouvert' }, { status: 'resolu' })), 409);
  });
  await T('accès support : motif ≥ 10 caractères, durée 5 à 120 min (défaut 30), portée lecture ou diagnostic', () => {
    assert.deepStrictEqual(C.validateSupportAccess({ reason: 'Ticket 42 : erreur de bulletin' }), { reason: 'Ticket 42 : erreur de bulletin', scope: 'lecture', minutes: 30 });
    for (const b of [{}, { reason: 'court' }, { reason: 'motif suffisamment long', minutes: 3 }, { reason: 'motif suffisamment long', minutes: 121 }, { reason: 'motif suffisamment long', scope: 'ecriture' }]) assert.strictEqual(st(() => C.validateSupportAccess(b)), 400, JSON.stringify(b));
  });
  await T('audit : filtres paramétrés (aucune valeur dans le SQL), caractères LIKE échappés, limite 1-500', () => {
    const q = C.auditQuery({ actor: "x'; DROP TABLE a;--", action: '50%_', limit: '20', before_id: '9', from: '2026-01-01' });
    assert.ok(!/DROP|50%/.test(q.sql), q.sql); assert.ok(/LIMIT 20$/.test(q.sql)); assert.strictEqual(q.values[0], "x'; DROP TABLE a;--"); assert.ok(q.values.includes('%50\\%\\_%'));
    assert.strictEqual(C.auditQuery({}).sql, 'SELECT * FROM platform_audit ORDER BY id DESC LIMIT 100');
    for (const b of [{ limit: 0 }, { limit: 501 }, { limit: 'x' }, { before_id: -2 }, { from: 'nimporte' }]) assert.strictEqual(st(() => C.auditQuery(b)), 400, JSON.stringify(b));
  });
  await T('licence : AC-1 inchangé (transitions existantes, expiré = limité, suspendu/résilié/préparation = bloqués, résilié final)', () => {
    assert.ok(L.canTransition('preparation', 'actif') && L.canTransition('actif', 'suspendu') && L.canTransition('suspendu', 'actif') && !L.canTransition('resilie', 'actif') && !L.canTransition('suspendu', 'expire'));
    const now = new Date('2026-12-01T00:00:00Z'), past = '2026-11-01T00:00:00Z', fut = '2027-01-01T00:00:00Z';
    assert.strictEqual(L.accessLevel({ status: 'actif', expires_at: fut }, now), 'complet'); assert.strictEqual(L.accessLevel({ status: 'actif', expires_at: past }, now), 'limite');
    for (const s of ['preparation', 'suspendu', 'resilie']) assert.strictEqual(L.accessLevel({ status: s }, now), 'bloque', s);
  });
  await T('licence : nouveaux statuts essai et attente_renouvellement (accès complet jusqu\'à l\'échéance, puis expiré)', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    assert.ok(L.canTransition('preparation', 'essai') && L.canTransition('essai', 'actif') && L.canTransition('actif', 'attente_renouvellement') && L.canTransition('attente_renouvellement', 'actif') && !L.canTransition('resilie', 'essai') && !L.canTransition('suspendu', 'essai'));
    assert.strictEqual(L.accessLevel({ status: 'essai', expires_at: '2026-12-15T00:00:00Z' }, now), 'complet');
    assert.strictEqual(L.effectiveStatus({ status: 'essai', expires_at: '2026-11-15T00:00:00Z' }, now), 'expire');
    assert.strictEqual(L.accessLevel({ status: 'attente_renouvellement', expires_at: '2026-12-10T00:00:00Z' }, now), 'complet');
    assert.strictEqual(L.accessLevel({ status: 'attente_renouvellement', expires_at: '2026-11-30T00:00:00Z' }, now), 'limite');
  });
  console.log(`\n${ok} réussis, ${ko} échoué(s)`); process.exit(ko ? 1 : 0);
})();
