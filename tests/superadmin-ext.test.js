// Phase 5 (Superadmin) : routes et service étendus via le harnais (sans Express ni PostgreSQL). Les requêtes SQL sont ENREGISTRÉES et vérifiées,
// mais jamais exécutées sur PostgreSQL : ce test ne prouve pas le SQL réel (voir statut « Développé »).
const assert = require('assert'), H = require('./helpers/route-harness'), { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const rows = (r) => ({ rows: r, rowCount: r.length });
const mk = (answers, { auth = true } = {}) => {
  const log = [], answer = async (text, values) => {
    log.push([text, values]); if (/^(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/.test(text)) return { rows: [], rowCount: 0 };
    for (const [re, fn] of answers) if (re.test(text)) { const r = typeof fn === 'function' ? fn(text, values) : fn; if (r instanceof Error) throw r; return r; }
    return { rows: [], rowCount: 0 };
  }, client = { query: answer, release() {} };
  const mkdb = () => createDb({ pool: { query: answer, connect: async () => client, end: async () => {} } }), pf = createPlatform({ platformDb: mkdb(), tenantDbFactory: mkdb });
  const wrapped = Object.assign(Object.create(pf), { authenticate: async () => (auth ? { id: 1, email: 'boss@x.ml', full_name: 'Boss' } : null) });
  return { log, router: require('../server/routes/superadmin').build(async () => wrapped) };
};
const call = (r, m, u, o) => H.call(r.router, m, u, o), has = (log, re) => log.some((l) => re.test(l[0])), find = (log, re) => log.find((l) => re.test(l[0]));
const PACK = { id: 3, code: 'premium', name: 'Premium', description: null, modules: ['a'], quotas: { users: 9 }, price_monthly: 5, duration_days: null, features: {}, active: 1 };
const LIC = (o = {}) => ({ id: 8, tenant_id: 4, status: 'preparation', timezone: 'Africa/Bamako', quotas: {}, features: {}, expires_at: null, ...o });
(async () => {
  await T('sans session : toutes les nouvelles routes répondent 401 et aucune requête métier n\'est émise', async () => {
    const r = mk([], { auth: false });
    for (const [m, u] of [['get', '/stats'], ['patch', '/packs/1'], ['post', '/packs/1/duplicate'], ['post', '/packs/1/archive'], ['post', '/tenants/1/trial'], ['post', '/tenants/1/quotas'], ['get', '/tenants/1/usage'], ['post', '/tenants/1/support-access'], ['get', '/announcements'], ['post', '/support-requests'], ['patch', '/incidents/1'], ['get', '/audit']]) assert.strictEqual((await call(r, m, u)).status, 401, m + ' ' + u);
    assert.ok(!has(r.log, /FROM (packs|licences|platform_)/));
  });
  await T('pack : modification partielle (UPDATE limité aux champs fournis, audit), 404, 400, code déjà pris 409 ; licences non touchées', async () => {
    let r = mk([[/SELECT \* FROM packs WHERE id=/, rows([PACK])]]);
    const ok1 = await call(r, 'patch', '/packs/3', { body: { price_monthly: 12, quotas: { students: 300 } } }); assert.strictEqual(ok1.status, 200);
    const u = find(r.log, /^UPDATE packs SET/); assert.ok(/quotas=\$1::jsonb,price_monthly=\$2 WHERE id=\$3/.test(u[0]), u[0]); assert.deepStrictEqual(u[1], ['{"students":300}', 12, 3]);
    assert.ok(has(r.log, /INSERT INTO platform_audit/)); assert.ok(!has(r.log, /UPDATE licences/));
    assert.strictEqual((await call(mk([]), 'patch', '/packs/9', { body: { price_monthly: 1 } })).status, 404);
    assert.strictEqual((await call(mk([[/SELECT \* FROM packs/, rows([PACK])]]), 'patch', '/packs/3', { body: { quotas: { pirate: 1 } } })).status, 400);
    assert.strictEqual((await call(mk([[/SELECT \* FROM packs/, rows([PACK])]]), 'patch', '/packs/3', { body: {} })).status, 400);
    r = mk([[/SELECT \* FROM packs/, rows([PACK])], [/^UPDATE packs SET/, H.pgError('23505')]]); assert.strictEqual((await call(r, 'patch', '/packs/3', { body: { code: 'essentiel' } })).status, 409);
  });
  await T('pack : duplication (copie des modules, quotas, tarif) ; code en double 409 ; archivage et réactivation ; création validée (400 si code invalide)', async () => {
    let r = mk([[/SELECT \* FROM packs WHERE id=/, rows([PACK])], [/INSERT INTO packs/, rows([{ id: 11 }])]]);
    const d = await call(r, 'post', '/packs/3/duplicate', { body: { code: 'premium-2' } }); assert.strictEqual(d.status, 201); assert.strictEqual(d.body.id, 11);
    const ins = find(r.log, /INSERT INTO packs/); assert.strictEqual(ins[1][0], 'premium-2'); assert.strictEqual(ins[1][1], 'Premium (copie)'); assert.strictEqual(ins[1][4], '{"users":9}');
    assert.strictEqual((await call(mk([[/SELECT \* FROM packs/, rows([PACK])], [/INSERT INTO packs/, H.pgError('23505')]]), 'post', '/packs/3/duplicate', { body: { code: 'premium' } })).status, 409);
    r = mk([[/SELECT \* FROM packs/, rows([PACK])]]); assert.strictEqual((await call(r, 'post', '/packs/3/archive', { body: {} })).status, 200); assert.deepStrictEqual(find(r.log, /^UPDATE packs SET active/)[1], [0, 3]);
    r = mk([[/SELECT \* FROM packs/, rows([PACK])]]); await call(r, 'post', '/packs/3/archive', { body: { archived: false } }); assert.deepStrictEqual(find(r.log, /^UPDATE packs SET active/)[1], [1, 3]);
    assert.strictEqual((await call(mk([]), 'post', '/packs', { body: { code: 'Mauvais code', name: 'x' } })).status, 400);
    r = mk([[/INSERT INTO packs/, rows([{ id: 5 }])]]); assert.strictEqual((await call(r, 'post', '/packs', { body: { code: 'decouverte', name: 'Découverte', quotas: { students: 100 } } })).status, 201);
  });
  await T('essai : préparation → essai avec échéance et événement ; depuis un statut interdit 409 ; durée invalide 400 ; licence inconnue 404', async () => {
    let r = mk([[/FROM licences l JOIN tenants t/, rows([LIC()])]]); const x = await call(r, 'post', '/tenants/4/trial', { body: { days: 14 } }); assert.strictEqual(x.status, 200); assert.ok(x.body.expires_at);
    assert.strictEqual(find(r.log, /^UPDATE licences SET status/)[1][0], 'essai'); assert.ok(has(r.log, /INSERT INTO licence_events/));
    assert.strictEqual((await call(mk([[/FROM licences l JOIN tenants t/, rows([LIC({ status: 'resilie' })])]]), 'post', '/tenants/4/trial', { body: { days: 14 } })).status, 409);
    assert.strictEqual((await call(mk([]), 'post', '/tenants/4/trial', { body: { days: 0 } })).status, 400);
    assert.strictEqual((await call(mk([]), 'post', '/tenants/4/trial', { body: { days: 14 } })).status, 404);
  });
  await T('quotas : enregistrés dans la licence avec historique ; fusion avec l\'existant ; refusés si inconnus ou licence résiliée', async () => {
    let r = mk([[/SELECT \* FROM licences WHERE tenant_id=/, rows([LIC({ quotas: { users: 5 } })])]]); const x = await call(r, 'post', '/tenants/4/quotas', { body: { quotas: { students: 200 } } });
    assert.strictEqual(x.status, 200); assert.deepStrictEqual(x.body.quotas, { users: 5, students: 200 }); assert.ok(has(r.log, /UPDATE licences SET quotas/) && has(r.log, /quotas modifiés|INSERT INTO licence_events/));
    assert.strictEqual((await call(mk([[/FROM licences WHERE tenant_id/, rows([LIC()])]]), 'post', '/tenants/4/quotas', { body: { quotas: { chevaux: 1 } } })).status, 400);
    assert.strictEqual((await call(mk([[/FROM licences WHERE tenant_id/, rows([LIC({ status: 'resilie' })])]]), 'post', '/tenants/4/quotas', { body: { quotas: { users: 1 } } })).status, 409);
  });
  await T('usage : consommation lue dans le schéma du client et comparée aux quotas (élèves à 90 % → « proche »)', async () => {
    const r = mk([[/FROM tenants t JOIN licences l/, rows([{ schema_name: 'smp_x', quotas: { students: 10, users: 100 } }])], [/SELECT \(SELECT COUNT/, rows([{ users: 3, students: 9, classes: 2 }])]]);
    const x = await call(r, 'get', '/tenants/4/usage'); assert.strictEqual(x.status, 200); const q = Object.fromEntries(x.body.quotas.map((k) => [k.key, k]));
    assert.strictEqual(q.students.state, 'proche'); assert.strictEqual(q.users.state, 'ok'); assert.strictEqual(q.classes.state, 'illimite'); assert.strictEqual(x.body.usage.students, 9);
    assert.strictEqual((await call(mk([]), 'get', '/tenants/4/usage')).status, 404);
  });
  await T('annonces : publication (ciblage et gravité, audit), liste des actives, archivage, 404, 400', async () => {
    let r = mk([[/INSERT INTO platform_announcements/, rows([{ id: 2 }])]]); const x = await call(r, 'post', '/announcements', { body: { title: 'Maintenance', body: 'Samedi 22h', severity: 'important', tenant_ids: [4] } });
    assert.strictEqual(x.status, 201); assert.strictEqual(x.body.id, 2); assert.ok(has(r.log, /INSERT INTO platform_audit/));
    r = mk([[/FROM platform_announcements/, rows([{ id: 2 }])]]); await call(r, 'get', '/announcements', { query: { active: '1' } }); assert.ok(/archived=0 AND starts_at<=now\(\)/.test(find(r.log, /FROM platform_announcements/)[0]));
    r = mk([[/UPDATE platform_announcements SET archived/, { rows: [], rowCount: 1 }]]); assert.strictEqual((await call(r, 'post', '/announcements/2/archive')).status, 200);
    assert.strictEqual((await call(mk([]), 'post', '/announcements/9/archive')).status, 404);
    assert.strictEqual((await call(mk([]), 'post', '/announcements', { body: { title: 'x', body: 'y' } })).status, 400);
  });
  await T('assistance : création, liste filtrée, changement de statut tracé, clôture horodatée, retour depuis « clos » refusé 409, 404', async () => {
    let r = mk([[/INSERT INTO platform_support_requests/, rows([{ id: 6 }])]]); assert.strictEqual((await call(r, 'post', '/support-requests', { body: { tenant_id: 4, subject: 'Connexion impossible', body: 'Erreur 403', priority: 'haute' } })).status, 201);
    r = mk([[/FROM platform_support_requests/, rows([])]]); await call(r, 'get', '/support-requests', { query: { status: 'ouvert' } }); assert.deepStrictEqual(find(r.log, /FROM platform_support_requests/)[1], ['ouvert']);
    r = mk([[/SELECT \* FROM platform_support_requests WHERE id=/, rows([{ id: 6, status: 'resolu' }])]]); assert.strictEqual((await call(r, 'patch', '/support-requests/6', { body: { status: 'clos' } })).status, 200); assert.ok(/closed_at=now\(\)/.test(find(r.log, /^UPDATE platform_support_requests/)[0]));
    r = mk([[/SELECT \* FROM platform_support_requests WHERE id=/, rows([{ id: 6, status: 'clos' }])]]); assert.strictEqual((await call(r, 'patch', '/support-requests/6', { body: { status: 'en_cours' } })).status, 409);
    assert.strictEqual((await call(mk([]), 'patch', '/support-requests/6', { body: { status: 'clos' } })).status, 404);
  });
  await T('incidents : déclaration, résolution horodatée, transition interdite 409, gravité invalide 400', async () => {
    let r = mk([[/INSERT INTO platform_incidents/, rows([{ id: 1 }])]]); assert.strictEqual((await call(r, 'post', '/incidents', { body: { title: 'Panne base', severity: 'critique' } })).status, 201);
    r = mk([[/SELECT \* FROM platform_incidents WHERE id=/, rows([{ id: 1, status: 'en_cours' }])]]); assert.strictEqual((await call(r, 'patch', '/incidents/1', { body: { status: 'resolu' } })).status, 200); assert.ok(/resolved_at=now\(\)/.test(find(r.log, /^UPDATE platform_incidents/)[0]));
    r = mk([[/SELECT \* FROM platform_incidents WHERE id=/, rows([{ id: 1, status: 'resolu' }])]]); assert.strictEqual((await call(r, 'patch', '/incidents/1', { body: { status: 'ouvert' } })).status, 409);
    assert.strictEqual((await call(mk([]), 'post', '/incidents', { body: { title: 'Panne', severity: 'grave' } })).status, 400);
  });
  await T('accès support : motif obligatoire, durée limitée, inscrit au journal avec le motif ; client inconnu 404 ; motif court 400', async () => {
    const r = mk([[/SELECT id,slug FROM tenants WHERE id=/, rows([{ id: 4, slug: 'ecole1' }])], [/INSERT INTO platform_support_access/, rows([{ id: 9, expires_at: '2026-12-01T10:30:00Z' }])]]);
    const x = await call(r, 'post', '/tenants/4/support-access', { body: { reason: 'Ticket 42 : bulletin erroné', minutes: 20 } }); assert.strictEqual(x.status, 201); assert.strictEqual(x.body.id, 9);
    const a = find(r.log, /INSERT INTO platform_audit/); assert.ok(a[1].includes('accès support autorisé') && a[1].includes('ecole1')); assert.ok(JSON.stringify(a[1]).includes('Ticket 42'));
    assert.strictEqual((await call(mk([]), 'post', '/tenants/4/support-access', { body: { reason: 'Ticket 42 : bulletin erroné' } })).status, 404);
    assert.strictEqual((await call(mk([[/FROM tenants/, rows([{ id: 4, slug: 'e' }])]]), 'post', '/tenants/4/support-access', { body: { reason: 'court' } })).status, 400);
  });
  await T('statistiques, historique de licence, journal d\'audit filtré (valeurs en paramètres, jamais dans le SQL)', async () => {
    let r = mk([[/FROM licences GROUP BY/, rows([{ status: 'actif', n: 3 }])], [/FROM packs WHERE active=1/, rows([{ n: 6 }])]]); const s = await call(r, 'get', '/stats'); assert.strictEqual(s.status, 200); assert.strictEqual(s.body.packs_actifs, 6); assert.strictEqual(s.body.licences[0].n, 3);
    r = mk([[/FROM licence_events e/, rows([{ id: 1 }])]]); assert.strictEqual((await call(r, 'get', '/tenants/4/history')).status, 200); assert.deepStrictEqual(find(r.log, /FROM licence_events e/)[1], [4]);
    r = mk([[/FROM platform_audit/, rows([])]]); assert.strictEqual((await call(r, 'get', '/audit', { query: { actor: "a'; --", action: 'pack', limit: '50' } })).status, 200);
    const q = find(r.log, /FROM platform_audit/); assert.ok(!/a'; --/.test(q[0]) && /actor=\$1 AND action ILIKE \$2/.test(q[0])); assert.strictEqual(q[1][0], "a'; --");
    assert.strictEqual((await call(mk([]), 'get', '/audit', { query: { limit: '9999' } })).status, 400);
  });
  await T('statut de licence : « attente_renouvellement » accepté par /status ; statut inconnu refusé', async () => {
    const r = mk([[/SELECT \* FROM licences WHERE tenant_id=/, rows([LIC({ status: 'actif', expires_at: '2099-01-01T00:00:00Z' })])]]);
    assert.strictEqual((await call(r, 'post', '/tenants/4/status', { body: { status: 'attente_renouvellement', reason: 'échéance proche' } })).status, 200);
    assert.strictEqual((await call(mk([]), 'post', '/tenants/4/status', { body: { status: 'essai' } })).status, 400);
  });
  console.log(`\n${ok} réussis, ${ko} échoué(s)`); process.exit(ko ? 1 : 0);
})();
