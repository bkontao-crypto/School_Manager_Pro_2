// Phase 13 : stock (mouvements, inventaires, seuils), équipements et maintenance, véhicules et transport scolaire.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_log_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3900 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Logistique', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkUser = async (u, role) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, u, r.id); return login(u); };
    const ECO = await mkUser('eco13', 'econome'), TRP = await mkUser('trp13', 'responsable_transport'), CAN = await mkUser('can13', 'responsable_cantine'), CPT = await mkUser('cpt13', 'comptable');
    const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), [s1, s2, s3] = (await db.all('SELECT id FROM students ORDER BY id LIMIT 3')).map((x) => x.id);
    const stockNotifs = async () => (await db.get("SELECT COUNT(*) n FROM notifications WHERE title='Stock bas'")).n, qty = async (id) => (await db.get('SELECT quantity FROM stock_items WHERE id=?', id)).quantity;
    let it, it2;
    await T('stock : création d\'articles, validations, doublons, droits par profil', async () => {
      const r = await mk('POST', '/api/stock/items', { code: 'cah-96', name: 'Cahier 96 pages', unit: 'pièce', category: 'Fournitures', min_threshold: 20, unit_cost: 250 }, ECO); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); it = r.body.id;
      it2 = (await mk('POST', '/api/stock/items', { code: 'CRAIE', name: 'Craie blanche', unit: 'boîte', min_threshold: 2 }, ECO)).body.id; assert.strictEqual((await db.get('SELECT code FROM stock_items WHERE id=?', it)).code, 'CAH-96', 'code en majuscules');
      assert.strictEqual((await mk('POST', '/api/stock/items', { code: 'CAH-96', name: 'Doublon' }, ECO)).status, 400); assert.strictEqual((await mk('POST', '/api/stock/items', { code: 'x', name: 'Court' }, ECO)).status, 400); assert.strictEqual((await mk('POST', '/api/stock/items', { code: 'NEG-1', name: 'Négatif', min_threshold: -1 }, ECO)).status, 400);
      assert.strictEqual((await mk('GET', '/api/stock/items', null, CPT)).status, 403, 'comptable sans accès stock'); assert.strictEqual((await mk('GET', '/api/stock/items', null, CAN)).status, 200, 'cantine en lecture'); assert.strictEqual((await mk('POST', '/api/stock/items', { code: 'CAN-1', name: 'Interdit' }, CAN)).status, 403);
    });
    await T('stock : mouvements, motif obligatoire, jamais de stock négatif, historique', async () => {
      assert.strictEqual((await mk('POST', `/api/stock/items/${it}/movements`, { type: 'entrée', quantity: 100, reference: 'BL-001' }, ECO)).status, 201); assert.strictEqual(await qty(it), 100);
      assert.strictEqual((await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 10 }, ECO)).status, 400, 'motif requis'); const s = await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 30, reason: 'Distribution classe 6e' }, ECO); assert.strictEqual(s.body.after, 70);
      const over = await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 71, reason: 'Trop' }, ECO); assert.strictEqual(over.status, 400); assert.match(over.body.error, /insuffisant/); assert.strictEqual(await qty(it), 70, 'stock inchangé après refus');
      assert.strictEqual((await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 0, reason: 'zéro' }, ECO)).status, 400); assert.strictEqual((await mk('POST', `/api/stock/items/${it}/movements`, { type: 'entrée', quantity: 5 }, CAN)).status, 403);
      const h = (await mk('GET', `/api/stock/items/${it}/movements`, null, ECO)).body; assert.deepStrictEqual(h.map((m) => m.quantity_after), [70, 100]); assert.strictEqual(h[1].reference, 'BL-001');
      assert.strictEqual((await mk('POST', `/api/stock/items/${it}/movements`, { type: 'ajustement', delta: -2, reason: 'Casse constatée' }, ECO)).body.after, 68);
    });
    await T('stock : alerte de seuil une seule fois au franchissement', async () => {
      const n0 = await stockNotifs(); const a = await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 50, reason: 'Gros retrait' }, ECO); assert.strictEqual(a.body.after, 18); assert.strictEqual(a.body.low, true); assert.strictEqual(await stockNotifs(), n0 + 1);
      await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 3, reason: 'Encore' }, ECO); assert.strictEqual(await stockNotifs(), n0 + 1, 'pas de nouvelle alerte tant que le stock reste bas');
      const al = (await mk('GET', '/api/stock/alerts', null, ECO)).body; assert.ok(al.some((x) => x.id === it)); assert.strictEqual((await mk('GET', '/api/stock/items?low=1', null, ECO)).body.every((x) => x.low), true);
      await mk('POST', `/api/stock/items/${it}/movements`, { type: 'entrée', quantity: 85 }, ECO); await mk('POST', `/api/stock/items/${it}/movements`, { type: 'sortie', quantity: 85, reason: 'Retour sous le seuil' }, ECO); assert.strictEqual(await stockNotifs(), n0 + 2, 'nouvelle alerte après remontée puis nouveau franchissement');
    });
    await T('stock : sorties simultanées — le stock ne devient jamais négatif', async () => {
      await mk('POST', `/api/stock/items/${it2}/movements`, { type: 'entrée', quantity: 100 }, ECO);
      const rs = await Promise.all([1, 2, 3, 4, 5].map(() => mk('POST', `/api/stock/items/${it2}/movements`, { type: 'sortie', quantity: 30, reason: 'Course' }, ECO))); const okN = rs.filter((x) => x.status === 201).length;
      assert.strictEqual(okN, 3); assert.strictEqual(rs.filter((x) => x.status === 400).length, 2); assert.strictEqual(await qty(it2), 10);
    });
    await T('inventaire : un seul en cours, comptage, clôture refusée si incomplet, écarts régularisés en mouvements', async () => {
      const inv = await mk('POST', '/api/stock/inventories', {}, ECO); assert.strictEqual(inv.status, 201, JSON.stringify(inv.body)); assert.strictEqual((await mk('POST', '/api/stock/inventories', {}, ECO)).status, 400, 'déjà en cours');
      const d = (await mk('GET', `/api/stock/inventories/${inv.body.id}`, null, ECO)).body; assert.ok(d.lines.length >= 2); const cur = await qty(it);
      assert.strictEqual((await mk('PUT', `/api/stock/inventories/${inv.body.id}/lines`, { counts: [{ item_id: it, counted: cur - 4 }] }, ECO)).status, 200); assert.strictEqual((await mk('PUT', `/api/stock/inventories/${inv.body.id}/lines`, { counts: [{ item_id: it, counted: -1 }] }, ECO)).status, 400); assert.strictEqual((await mk('PUT', `/api/stock/inventories/${inv.body.id}/lines`, { counts: [{ item_id: 999999, counted: 1 }] }, ECO)).status, 400);
      assert.strictEqual((await mk('POST', `/api/stock/inventories/${inv.body.id}/close`, {}, ECO)).status, 400, 'articles non comptés'); assert.strictEqual((await mk('POST', `/api/stock/inventories/${inv.body.id}/close`, { skip_uncounted: true }, CAN)).status, 403);
      const c = await mk('POST', `/api/stock/inventories/${inv.body.id}/close`, { skip_uncounted: true }, ECO); assert.strictEqual(c.status, 200, JSON.stringify(c.body)); assert.strictEqual(c.body.adjustments.length, 1); assert.strictEqual(c.body.adjustments[0].delta, -4); assert.strictEqual(await qty(it), cur - 4);
      assert.ok(await db.get("SELECT 1 x FROM stock_movements WHERE inventory_id=? AND type='ajustement' AND delta=-4", inv.body.id)); assert.strictEqual((await mk('PUT', `/api/stock/inventories/${inv.body.id}/lines`, { counts: [{ item_id: it, counted: 1 }] }, ECO)).status, 400, 'clôturé'); assert.strictEqual((await mk('POST', `/api/stock/inventories/${inv.body.id}/close`, {}, ECO)).status, 400);
    });
    await T('stock : valorisation, désactivation seulement à stock nul', async () => {
      const v = (await mk('GET', '/api/stock/valuation', null, ECO)).body; assert.ok(v.total >= 0 && Array.isArray(v.by_category)); assert.strictEqual((await mk('DELETE', `/api/stock/items/${it}`, null, ECO)).status, 400, 'stock non nul');
      const z = (await mk('POST', '/api/stock/items', { code: 'ZERO-1', name: 'Vide' }, ECO)).body.id; assert.strictEqual((await mk('DELETE', `/api/stock/items/${z}`, null, ECO)).status, 200); assert.strictEqual((await mk('POST', `/api/stock/items/${z}/movements`, { type: 'entrée', quantity: 1 }, ECO)).status, 400, 'article désactivé');
    });
    let eq;
    await T('équipement : fiche, validations, échéance de maintenance préventive', async () => {
      const r = await mk('POST', '/api/equipment', { code: 'vp-01', name: 'Vidéoprojecteur salle 3', category: 'Audiovisuel', location: 'Salle 3', acquired_on: day(-400), purchase_cost: 350000, maintenance_interval_days: 30, last_maintenance_on: day(-60) }, ECO); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); eq = r.body.id;
      assert.strictEqual((await mk('POST', '/api/equipment', { code: 'VP-01', name: 'Doublon' }, ECO)).status, 400); assert.strictEqual((await mk('POST', '/api/equipment', { code: 'FUT-1', name: 'Futur', acquired_on: day(5) }, ECO)).status, 400); assert.strictEqual((await mk('POST', '/api/equipment', { code: 'INT-1', name: 'Périodicité', maintenance_interval_days: 0 }, ECO)).status, 400);
      const due = (await mk('GET', '/api/equipment/maintenance-due', null, ECO)).body; assert.strictEqual(due.find((e) => e.id === eq).due_status, 'en retard'); assert.strictEqual((await mk('GET', '/api/equipment', null, CPT)).status, 403);
    });
    await T('maintenance : panne -> ordre correctif, démarrage, un seul ordre en cours, clôture avec compte rendu, remise en service', async () => {
      const b = await mk('POST', `/api/equipment/${eq}/report-breakdown`, { description: 'Lampe grillée' }, ECO); assert.strictEqual(b.status, 201, JSON.stringify(b.body)); assert.strictEqual((await db.get('SELECT status FROM equipment WHERE id=?', eq)).status, 'en panne');
      assert.strictEqual((await mk('POST', `/api/equipment/${eq}/report-breakdown`, { description: 'Doublon' }, ECO)).status, 400, 'panne déjà en traitement'); const o2 = (await mk('POST', '/api/equipment/orders', { equipment_id: eq, type: 'préventive', description: 'Nettoyage filtre' }, ECO)).body.id;
      assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/complete`, { resolution: 'Trop tôt' }, ECO)).status, 400, 'pas de clôture sans démarrage'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/start`, { performed_by: 'Technicien X' }, ECO)).status, 200); assert.strictEqual((await db.get('SELECT status FROM equipment WHERE id=?', eq)).status, 'en maintenance');
      assert.strictEqual((await mk('POST', `/api/equipment/orders/${o2}/start`, {}, ECO)).status, 400, 'un autre ordre est en cours'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/complete`, { cost: 45000 }, ECO)).status, 400, 'compte rendu requis'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/complete`, { resolution: 'Lampe remplacée', cost: -1 }, ECO)).status, 400);
      assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/complete`, { resolution: 'Lampe remplacée', cost: 45000 }, TRP)).status, 403, 'responsable transport : pas de mise à jour'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/complete`, { resolution: 'Lampe remplacée', cost: 45000 }, ECO)).status, 200);
      const e = await db.get('SELECT status,last_maintenance_on FROM equipment WHERE id=?', eq); assert.strictEqual(e.status, 'en service'); assert.strictEqual(e.last_maintenance_on, day(0)); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/start`, {}, ECO)).status, 400, 'ordre terminé'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${o2}/cancel`, { reason: 'Reporté' }, ECO)).status, 200);
      assert.strictEqual((await mk('GET', '/api/equipment/maintenance-due', null, ECO)).body.some((x) => x.id === eq), false, 'maintenance à jour');
    });
    await T('maintenance : annulation d\'une fausse alerte remet en service ; réforme bloquée tant qu\'un ordre est ouvert', async () => {
      const b = await mk('POST', `/api/equipment/${eq}/report-breakdown`, { description: 'Ne s\'allume plus' }, TRP); assert.strictEqual(b.status, 201, 'le responsable transport peut signaler (maintenance RC)');
      assert.strictEqual((await mk('POST', `/api/equipment/${eq}/retire`, { reason: 'Obsolète' }, ECO)).status, 400, 'ordre ouvert'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/cancel`, {}, ECO)).status, 400, 'motif requis'); assert.strictEqual((await mk('POST', `/api/equipment/orders/${b.body.order_id}/cancel`, { reason: 'Câble débranché' }, ECO)).status, 200);
      assert.strictEqual((await db.get('SELECT status FROM equipment WHERE id=?', eq)).status, 'en service'); assert.strictEqual((await mk('POST', `/api/equipment/${eq}/retire`, { reason: 'Obsolète, remplacé' }, ECO)).status, 200); assert.strictEqual((await mk('PUT', `/api/equipment/${eq}`, { name: 'x' }, ECO)).status, 400, 'réformé'); assert.strictEqual((await mk('POST', '/api/equipment/orders', { equipment_id: eq, type: 'préventive', description: 'Impossible' }, ECO)).status, 400);
    });
    let veh, drv, rt, stA, stB;
    await T('transport : véhicules, chauffeurs, validations et doublons', async () => {
      veh = (await mk('POST', '/api/transport/vehicles', { plate: 'bk 1234 ml', label: 'Minibus Toyota', capacity: 2, insurance_expiry: day(200), inspection_expiry: day(200) }, TRP)).body.id; assert.ok(veh); assert.strictEqual((await db.get('SELECT plate FROM vehicles WHERE id=?', veh)).plate, 'BK 1234 ML');
      assert.strictEqual((await mk('POST', '/api/transport/vehicles', { plate: 'BK 1234 ML', label: 'Doublon', capacity: 10 }, TRP)).status, 400); assert.strictEqual((await mk('POST', '/api/transport/vehicles', { plate: 'AB 1', label: 'Zéro place', capacity: 0 }, TRP)).status, 400); assert.strictEqual((await mk('POST', '/api/transport/vehicles', { plate: 'AB 2', label: 'Date', capacity: 5, inspection_expiry: 'demain' }, TRP)).status, 400);
      drv = (await mk('POST', '/api/transport/drivers', { full_name: 'Moussa Traoré', phone: '70000000', license_number: 'perm-001', license_expiry: day(300) }, TRP)).body.id; assert.ok(drv); assert.strictEqual((await mk('POST', '/api/transport/drivers', { full_name: 'Autre', license_number: 'PERM-001' }, TRP)).status, 400); assert.strictEqual((await mk('GET', '/api/transport/vehicles', null, CPT)).status, 403);
    });
    await T('tournées : arrêts, permis expiré / véhicule inapte / conflit d\'horaire refusés', async () => {
      const r = await mk('POST', '/api/transport/routes', { name: 'Ligne Nord matin', vehicle_id: veh, driver_id: drv, departure_time: '06:30', stops: [{ name: 'Marché', pickup_time: '06:40' }, { name: 'Pont', pickup_time: '06:55' }] }, TRP); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); rt = r.body.id;
      [stA, stB] = (await db.all('SELECT id FROM transport_stops WHERE route_id=? ORDER BY position', rt)).map((x) => x.id); assert.strictEqual((await mk('POST', '/api/transport/routes', { name: 'Ligne Nord matin' }, TRP)).status, 400, 'nom en double');
      const old = (await mk('POST', '/api/transport/drivers', { full_name: 'Permis Expiré', license_expiry: day(-3) }, TRP)).body.id; assert.strictEqual((await mk('POST', '/api/transport/routes', { name: 'Ligne Sud', driver_id: old, departure_time: '07:00' }, TRP)).status, 400, 'permis expiré');
      assert.strictEqual((await mk('POST', '/api/transport/routes', { name: 'Ligne Conflit', vehicle_id: veh, departure_time: '06:30' }, TRP)).status, 400, 'même véhicule, même heure'); assert.strictEqual((await mk('POST', '/api/transport/routes', { name: 'Ligne Nord soir', vehicle_id: veh, driver_id: drv, departure_time: '16:30' }, TRP)).status, 201, 'même véhicule, autre heure');
      const bus2 = (await mk('POST', '/api/transport/vehicles', { plate: 'BK 9999 ML', label: 'Bus en panne', capacity: 20 }, TRP)).body.id; await mk('PUT', `/api/transport/vehicles/${bus2}`, { status: 'en maintenance' }, TRP); assert.strictEqual((await mk('POST', '/api/transport/routes', { name: 'Ligne Est', vehicle_id: bus2, departure_time: '07:15' }, TRP)).status, 400, 'véhicule en maintenance');
      assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/stops`, { name: 'Lycée', pickup_time: '07:10' }, TRP)).status, 201); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/stops`, { name: 'Mal', pickup_time: '25:00' }, TRP)).status, 400);
    });
    await T('affectation : capacité du véhicule, un seul transport par élève, libération d\'une place, manifeste', async () => {
      const a1 = await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s1, stop_id: stA }, TRP); assert.strictEqual(a1.status, 201, JSON.stringify(a1.body)); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s2, stop_id: stB }, TRP)).status, 201);
      const full = await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s3, stop_id: stA }, TRP); assert.strictEqual(full.status, 400); assert.match(full.body.error, /complet/); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s1, stop_id: stB }, TRP)).status, 400, 'déjà affecté');
      assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s3, stop_id: 999999 }, TRP)).status, 400, 'arrêt inconnu'); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s3, stop_id: stA }, CAN)).status, 403);
      assert.strictEqual((await mk('PUT', `/api/transport/vehicles/${veh}`, { capacity: 1 }, TRP)).status, 400, 'capacité < élèves affectés'); assert.strictEqual((await mk('DELETE', `/api/transport/routes/${rt}/stops/${stA}`, null, TRP)).status, 400, 'arrêt occupé');
      const m = (await mk('GET', `/api/transport/routes/${rt}/manifest`, null, TRP)).body; assert.strictEqual(m.assigned, 2); assert.strictEqual(m.free, 0); assert.strictEqual(m.stops.find((s) => s.id === stA).students.length, 1);
      assert.strictEqual((await mk('POST', `/api/transport/assignments/${a1.body.id}/end`, {}, TRP)).status, 200); assert.strictEqual((await mk('POST', `/api/transport/assignments/${a1.body.id}/end`, {}, TRP)).status, 400, 'déjà terminée'); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s3, stop_id: stA }, TRP)).status, 201, 'place libérée');
      const race = await Promise.all([s1, s2].map((s) => mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s, stop_id: stB }, TRP))); assert.ok(race.every((x) => x.status === 400), 'véhicule complet : aucune affectation simultanée ne dépasse la capacité'); assert.strictEqual((await db.get('SELECT COUNT(*)::int n FROM transport_assignments WHERE route_id=? AND active=1', rt)).n, 2);
    });
    await T('alertes transport : documents expirés ou bientôt expirés, tournée devenue inapte', async () => {
      await mk('PUT', `/api/transport/vehicles/${veh}`, { inspection_expiry: day(10) }, TRP); const old = (await mk('POST', '/api/transport/drivers', { full_name: 'Permis Bientôt', license_expiry: day(5) }, TRP)).body.id; assert.ok(old);
      const a = (await mk('GET', '/api/transport/alerts', null, TRP)).body; assert.ok(a.some((x) => x.kind === 'véhicule' && x.item === 'Visite technique' && x.status === 'bientôt')); assert.ok(a.some((x) => x.kind === 'chauffeur' && x.label === 'Permis Bientôt' && x.status === 'bientôt'));
      await mk('PUT', `/api/transport/vehicles/${veh}`, { status: 'hors service' }, TRP); assert.strictEqual((await mk('GET', '/api/transport/alerts', null, TRP)).body.some((x) => x.kind === 'tournée' && x.label === 'Ligne Nord matin'), true); assert.strictEqual((await mk('POST', `/api/transport/routes/${rt}/assign`, { student_id: s1, stop_id: stA }, TRP)).status, 400, 'véhicule hors service');
    });
    await T('isolation : un autre établissement ne voit ni stock, ni équipements, ni transport', async () => {
      const B = await login('admin', PW, SL2); for (const u of ['/api/stock/items', '/api/equipment', '/api/transport/vehicles', '/api/transport/routes']) assert.strictEqual((await mk('GET', u, null, B)).body.length, 0, u);
      assert.strictEqual((await pf.tenantDb(t2.schema).get('SELECT COUNT(*) n FROM stock_movements')).n, 0);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();


