// Phase 14 : messagerie (conversations, groupes, coches, présence, WebSocket réel) et centre de notifications unifié.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_msg_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 4000 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Messagerie', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkUser = async (u, role) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); const id = await db.insert('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, 'Nom ' + u, r.id); return { id, tok: await login(u) }; };
    const U1 = await mkUser('msg_ens1', 'enseignant'), U2 = await mkUser('msg_sec', 'secrétaire'), U3 = await mkUser('msg_ens2', 'enseignant'), P1 = await mkUser('msg_par1', 'parent'), P2 = await mkUser('msg_par2', 'parent');
    const wsBase = base.replace('http', 'ws'), wait = async (cond, ms = 3000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) throw new Error('délai dépassé'); await new Promise((r) => setTimeout(r, 15)); } };
    const sockets = []; const openWs = async (u) => { const t = (await mk('POST', '/api/messaging/ws-ticket', {}, u.tok)).body.ticket, inbox = []; const w = new WebSocket(`${wsBase}/ws?ticket=${t}`); w.onmessage = (e) => inbox.push(JSON.parse(e.data)); await new Promise((res, rej) => { w.onopen = res; w.onerror = () => rej(new Error('WS refusé')); }); sockets.push(w); await wait(() => inbox.some((m) => m.type === 'ready')); return { w, inbox, send: (o) => w.send(JSON.stringify(o)) }; };
    const has = (inbox, type, f = () => true) => inbox.some((m) => m.type === type && f(m)), statusOf = async (tok, cid, mid) => (await mk('GET', `/api/messaging/conversations/${cid}/messages`, null, tok)).body.messages.find((m) => m.id === mid);
    let cid;
    await T('annuaire : sans soi-même ; un parent ne voit que le personnel', async () => {
      const d1 = (await mk('GET', '/api/messaging/users', null, U1.tok)).body; assert.ok(d1.some((u) => u.id === U2.id) && !d1.some((u) => u.id === U1.id)); assert.ok(d1.some((u) => u.id === P1.id), 'le personnel peut écrire aux parents');
      const dp = (await mk('GET', '/api/messaging/users', null, P1.tok)).body; assert.ok(dp.some((u) => u.id === U1.id)); assert.ok(!dp.some((u) => u.id === P2.id), 'un parent ne voit pas les autres parents'); assert.strictEqual((await mk('GET', '/api/messaging/users?q=msg_sec', null, U1.tok)).body.length, 1);
    });
    await T('conversation directe : idempotente et symétrique, destinataire inconnu / interdit refusé, pas de groupe pour un parent', async () => {
      const c = await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: U2.id }, U1.tok); assert.strictEqual(c.status, 201, JSON.stringify(c.body)); assert.strictEqual(c.body.created, true); cid = c.body.id;
      const again = await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: U1.id }, U2.tok); assert.strictEqual(again.body.id, cid); assert.strictEqual(again.body.created, false);
      assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: 999999 }, U1.tok)).status, 400); assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: U1.id }, U1.tok)).status, 400, 'soi-même');
      assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: P2.id }, P1.tok)).status, 403, 'parent -> parent'); assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'group', title: 'Parents', user_ids: [U1.id] }, P1.tok)).status, 403);
      assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'salon' }, U1.tok)).status, 400);
    });
    let m1;
    await T('messages : validation, accès réservé aux membres, coches « envoyé » puis « délivré » à la connexion du destinataire', async () => {
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: '   ' }, U1.tok)).status, 400); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: 'x'.repeat(4001) }, U1.tok)).status, 400); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: 'Intrus' }, U3.tok)).status, 403);
      assert.strictEqual((await mk('GET', `/api/messaging/conversations/${cid}/messages`, null, U3.tok)).status, 403); const a = await openWs(U1);
      const r = await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: 'Bonjour, réunion à 15 h ?' }, U1.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); m1 = r.body.message.id; assert.strictEqual(r.body.online, 0);
      assert.strictEqual((await statusOf(U1.tok, cid, m1)).status, 'envoyé'); assert.strictEqual((await mk('GET', '/api/messaging/conversations', null, U2.tok)).body[0].unread, 1);
      const b = await openWs(U2); await wait(() => has(a.inbox, 'receipt', (m) => m.state === 'delivered' && m.message_ids.includes(m1))); assert.strictEqual((await statusOf(U1.tok, cid, m1)).status, 'délivré');
      assert.ok(has(a.inbox, 'presence', (m) => m.user_id === U2.id && m.online === true), 'présence en ligne signalée à l\'interlocuteur');
    });
    await T('temps réel : message poussé immédiatement, saisie en cours, lecture par WebSocket -> coche « lu » poussée', async () => {
      const a = await openWs(U1), b = await openWs(U2); const r = await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: 'Je confirme.' }, U1.tok); const m2 = r.body.message.id; assert.strictEqual(r.body.online, 1);
      await wait(() => has(b.inbox, 'message', (m) => m.message.id === m2 && m.message.body === 'Je confirme.')); await wait(() => has(a.inbox, 'receipt', (m) => m.state === 'delivered' && m.message_ids.includes(m2))); assert.strictEqual((await statusOf(U1.tok, cid, m2)).status, 'délivré');
      a.send({ type: 'typing', conversation_id: cid }); await wait(() => has(b.inbox, 'typing', (m) => m.user_id === U1.id));
      b.send({ type: 'read', conversation_id: cid }); await wait(() => has(a.inbox, 'receipt', (m) => m.state === 'read' && m.message_ids.includes(m2))); assert.strictEqual((await statusOf(U1.tok, cid, m2)).status, 'lu'); assert.strictEqual((await statusOf(U1.tok, cid, m1)).status, 'lu');
      assert.strictEqual((await mk('GET', '/api/messaging/conversations', null, U2.tok)).body[0].unread, 0); b.send({ type: 'read', conversation_id: 999999 }); await wait(() => has(b.inbox, 'error')); b.send({ type: 'hack' }); await wait(() => b.inbox.filter((m) => m.type === 'error').length >= 2);
    });
    await T('lecture par l\'API : coche « lu » poussée à l\'expéditeur, curseur up_to respecté', async () => {
      const a = await openWs(U1); const ids = []; for (const t of ['un', 'deux', 'trois']) ids.push((await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: t }, U1.tok)).body.message.id);
      const r = await mk('POST', `/api/messaging/conversations/${cid}/read`, { up_to: ids[1] }, U2.tok); assert.strictEqual(r.body.read, 2); assert.strictEqual((await statusOf(U1.tok, cid, ids[1])).status, 'lu'); assert.notStrictEqual((await statusOf(U1.tok, cid, ids[2])).status, 'lu');
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cid}/read`, {}, U3.tok)).status, 403); await mk('POST', `/api/messaging/conversations/${cid}/read`, {}, U2.tok); assert.strictEqual((await statusOf(U1.tok, cid, ids[2])).status, 'lu'); assert.ok(a);
      const page = (await mk('GET', `/api/messaging/conversations/${cid}/messages?limit=2`, null, U1.tok)).body; assert.strictEqual(page.messages.length, 2); assert.strictEqual(page.has_more, true); const older = (await mk('GET', `/api/messaging/conversations/${cid}/messages?limit=100&before=${page.messages[0].id}`, null, U1.tok)).body; assert.ok(older.messages.every((m) => m.id < page.messages[0].id));
    });
    await T('présence : hors ligne avec dernière connexion, limitée aux interlocuteurs', async () => {
      const a = await openWs(U1), b = await openWs(U2); b.w.close(); await wait(() => has(a.inbox, 'presence', (m) => m.user_id === U2.id && m.online === false)); const off = a.inbox.filter((m) => m.type === 'presence' && m.user_id === U2.id && m.online === false).pop(); assert.ok(off.last_seen_at);
      const pr = (await mk('GET', `/api/messaging/presence?user_ids=${U2.id},${U3.id}`, null, U1.tok)).body; assert.ok(pr[U2.id] && typeof pr[U2.id].online === 'boolean'); assert.ok(!(U3.id in pr), 'pas de présence pour un inconnu'); assert.strictEqual((await mk('GET', '/api/messaging/presence?user_ids=abc', null, U1.tok)).status, 400);
    });
    let gid, gm;
    await T('groupe : création, coches agrégées (envoyé / délivré / lu seulement quand tous), droits d\'administrateur', async () => {
      const g = await mk('POST', '/api/messaging/conversations', { type: 'group', title: 'Équipe pédagogique', user_ids: [U2.id, U3.id] }, U1.tok); assert.strictEqual(g.status, 201, JSON.stringify(g.body)); gid = g.body.id; assert.strictEqual((await mk('POST', '/api/messaging/conversations', { type: 'group', title: 'x', user_ids: [U2.id] }, U1.tok)).status, 400, 'titre trop court');
      const a = await openWs(U1), b = await openWs(U2); gm = (await mk('POST', `/api/messaging/conversations/${gid}/messages`, { body: 'Bienvenue dans le groupe' }, U1.tok)).body.message.id; await wait(() => has(a.inbox, 'receipt', (m) => m.user_id === U2.id && m.state === 'delivered'));
      let s = await statusOf(U1.tok, gid, gm); assert.deepStrictEqual([s.status, s.delivered, s.total], ['envoyé', 1, 2], 'U3 hors ligne'); const c = await openWs(U3); await wait(() => has(a.inbox, 'receipt', (m) => m.user_id === U3.id)); s = await statusOf(U1.tok, gid, gm); assert.strictEqual(s.status, 'délivré');
      await mk('POST', `/api/messaging/conversations/${gid}/read`, {}, U2.tok); s = await statusOf(U1.tok, gid, gm); assert.strictEqual(s.status, 'délivré', 'un seul lecteur sur deux'); assert.strictEqual(s.read, 1); await mk('POST', `/api/messaging/conversations/${gid}/read`, {}, U3.tok); assert.strictEqual((await statusOf(U1.tok, gid, gm)).status, 'lu'); assert.ok(c);
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${gid}/members`, { user_ids: [U1.id] }, U2.tok)).status, 403, 'membre non administrateur'); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cid}/members`, { user_ids: [U3.id] }, U1.tok)).status, 400, 'conversation directe');
    });
    await T('groupe : ajout, départ, promotion automatique d\'un administrateur, plus d\'accès après départ', async () => {
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${gid}/members`, { user_ids: [P1.id] }, U1.tok)).status, 200, 'le personnel peut ajouter un parent'); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${gid}/members`, { user_ids: [999999] }, U1.tok)).status, 400);
      assert.strictEqual((await mk('DELETE', `/api/messaging/conversations/${gid}/members/${U3.id}`, null, U2.tok)).status, 403, 'ne retire pas un autre sans être admin'); assert.strictEqual((await mk('DELETE', `/api/messaging/conversations/${gid}/members/${U2.id}`, null, U2.tok)).status, 200, 'départ volontaire');
      assert.strictEqual((await mk('GET', `/api/messaging/conversations/${gid}/messages`, null, U2.tok)).status, 403); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${gid}/messages`, { body: 'Encore là ?' }, U2.tok)).status, 403);
      assert.strictEqual((await mk('DELETE', `/api/messaging/conversations/${gid}/members/${U1.id}`, null, U1.tok)).status, 200); assert.ok(await db.get("SELECT 1 x FROM conversation_members WHERE conversation_id=? AND role='admin' AND left_at IS NULL", gid), 'un administrateur est promu');
      assert.strictEqual((await mk('DELETE', `/api/messaging/conversations/${cid}/members/${U2.id}`, null, U1.tok)).status, 400, 'pas de départ d\'une conversation directe');
    });
    await T('WebSocket : ticket obligatoire, à usage unique, droits de messagerie requis ; isolation entre établissements', async () => {
      await assert.rejects(new Promise((res, rej) => { const w = new WebSocket(`${wsBase}/ws?ticket=faux`); w.onopen = res; w.onerror = () => rej(new Error('refusé')); }));
      const t = (await mk('POST', '/api/messaging/ws-ticket', {}, U1.tok)).body.ticket; const ok1 = await new Promise((res) => { const w = new WebSocket(`${wsBase}/ws?ticket=${t}`); w.onopen = () => { sockets.push(w); res(true); }; w.onerror = () => res(false); }); assert.ok(ok1); const ok2 = await new Promise((res) => { const w = new WebSocket(`${wsBase}/ws?ticket=${t}`); w.onopen = () => res(true); w.onerror = () => res(false); }); assert.strictEqual(ok2, false, 'ticket rejoué');
      assert.strictEqual((await call('POST', '/api/messaging/ws-ticket', {})).status, 401);
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/messaging/conversations', null, B)).body.length, 0); assert.strictEqual((await mk('GET', `/api/messaging/conversations/${cid}/messages`, null, B)).status, 403);
      assert.strictEqual((await pf.tenantDb(t2.schema).get('SELECT COUNT(*) n FROM messages')).n, 0);
    });
    await T('centre de notifications : lu par utilisateur, tâches selon les droits, messages non lus, badge cohérent', async () => {
      const { notifyRoles } = require('../server/services/notify'); await notifyRoles(db, ['secrétaire'], 'Rappel de rentrée', 'Corps'); const sec2 = await mkUser('msg_sec2', 'secrétaire');
      const n1 = (await mk('GET', '/api/notifications', null, U2.tok)).body, n2 = (await mk('GET', '/api/notifications', null, sec2.tok)).body; assert.ok(n1.unread >= 1 && n2.unread >= 1);
      const one = n1.rows.find((x) => x.title === 'Rappel de rentrée'); assert.strictEqual((await mk('PUT', `/api/notifications/${one.id}/read`, {}, U2.tok)).status, 200); assert.strictEqual((await mk('GET', '/api/notifications', null, U2.tok)).body.unread, n1.unread - 1); assert.strictEqual((await mk('GET', '/api/notifications', null, sec2.tok)).body.unread, n2.unread, 'l\'autre utilisateur du rôle garde la notification non lue');
      assert.strictEqual((await mk('PUT', '/api/notifications/999999/read', {}, U2.tok)).status, 400); assert.strictEqual((await mk('PUT', '/api/notifications/abc/read', {}, U2.tok)).status, 400);
      await mk('POST', `/api/messaging/conversations/${cid}/messages`, { body: 'Pour le centre' }, U1.tok); const c = (await mk('GET', '/api/notifications/center', null, U2.tok)).body; assert.ok(c.items.some((i) => i.kind === 'message' && i.count >= 1)); assert.strictEqual(c.total, c.items.reduce((a, i) => a + i.count, 0)); assert.ok(!c.items.some((i) => i.kind === 'tâche' && ['cancel_requests', 'stock_low'].includes(i.key)), 'secrétaire : pas de tâches de direction');
      await db.run("INSERT INTO payment_cancel_requests(payment_id,amount,reason,requested_by) SELECT id,amount,'test',NULL FROM payments LIMIT 1"); const ca = (await mk('GET', '/api/notifications/center', null, A)).body; assert.ok(Array.isArray(ca.items) && ca.badge !== undefined);
      await mk('PUT', '/api/notifications/read-all', {}, U2.tok); assert.strictEqual((await mk('GET', '/api/notifications', null, U2.tok)).body.unread, 0);
    });
  } finally {
    for (const w of sockets) try { w.close(); } catch {}
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();


