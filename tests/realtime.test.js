// Phase 14 : WebSocket (trames, poignée de main, ping/pong, limites), présence et règles de messagerie. Sans base : serveur HTTP local + client WebSocket de Node.
const assert = require('assert'), http = require('http'), crypto = require('crypto'), net = require('net'), ws = require('../server/services/ws'), { Hub, issueTicket, consumeTicket } = require('../server/services/realtime'), M = require('../server/services/messaging-calc');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const masked = (opcode, payload, fin = true) => { const p = Buffer.from(payload), m = crypto.randomBytes(4), n = p.length; let h; if (n < 126) h = Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | n]); else if (n < 65536) { h = Buffer.alloc(4); h[0] = (fin ? 0x80 : 0) | opcode; h[1] = 0x80 | 126; h.writeUInt16BE(n, 2); } else { h = Buffer.alloc(10); h[0] = (fin ? 0x80 : 0) | opcode; h[1] = 0x80 | 127; h.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([h, m, Buffer.from(p.map((b, i) => b ^ m[i & 3]))]); };
(async () => {
  await T('accept : valeur de référence de la RFC 6455', () => assert.strictEqual(ws.accept('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo='));
  await T('encode : longueurs courte, moyenne et longue', () => { assert.strictEqual(ws.encode(1, 'abc').length, 5); assert.strictEqual(ws.encode(1, 'x'.repeat(200)).length, 204); assert.strictEqual(ws.encode(1, 'x'.repeat(70000)).length, 70010); assert.strictEqual(ws.encode(1, 'abc')[0], 0x81); });
  await T('decode : trame masquée, plusieurs trames, trame incomplète conservée', () => {
    const a = masked(1, 'bonjour'), b = masked(1, 'é'.repeat(100)), d = ws.decode(Buffer.concat([a, b, b.slice(0, 5)])); assert.strictEqual(d.frames.length, 2); assert.strictEqual(d.frames[0].payload.toString(), 'bonjour'); assert.strictEqual(d.frames[1].payload.toString(), 'é'.repeat(100)); assert.strictEqual(d.rest.length, 5);
    const big = ws.decode(masked(1, 'x'.repeat(60000))); assert.strictEqual(big.frames[0].payload.length, 60000);
  });
  await T('decode : trame non masquée, bits réservés, trop grande, contrôle fragmenté -> codes de fermeture', () => {
    assert.strictEqual(ws.decode(ws.encode(1, 'x')).error, 1002, 'client non masqué'); const rsv = masked(1, 'x'); rsv[0] |= 0x40; assert.strictEqual(ws.decode(rsv).error, 1002);
    const huge = Buffer.alloc(14); huge[0] = 0x81; huge[1] = 0x80 | 127; huge.writeBigUInt64BE(BigInt(10 ** 9), 2); assert.strictEqual(ws.decode(huge).error, 1009); assert.strictEqual(ws.decode(masked(9, 'p', false)).error, 1002);
  });
  await T('hub : présence — passage en ligne / hors ligne seulement à la première et à la dernière connexion, envoi ciblé', () => {
    const h = new Hub(), got = [], c = (u, tag) => ({ ctx: { slug: 's', userId: u }, send: (e) => got.push([tag, e.type]) }), a1 = c(1, 'a1'), a2 = c(1, 'a2'), b1 = c(2, 'b1');
    assert.strictEqual(h.add(a1), true); assert.strictEqual(h.add(a2), false); assert.strictEqual(h.add(b1), true); assert.ok(h.isOnline('s', 1)); assert.ok(!h.isOnline('other', 1), 'autre établissement');
    assert.strictEqual(h.send('s', 1, { type: 'x' }), 2); assert.strictEqual(h.sendMany('s', [1, 1, 2, 3], { type: 'y' }), 3, 'pas de doublon par utilisateur'); assert.deepStrictEqual(h.onlineIds('s', [1, 2, 3]), [1, 2]);
    assert.strictEqual(h.remove(a1), false); assert.strictEqual(h.remove(a2), true); assert.ok(!h.isOnline('s', 1));
  });
  await T('tickets : usage unique et expiration', () => { const t = issueTicket({ userId: 1, slug: 's' }); assert.deepStrictEqual(consumeTicket(t), { userId: 1, slug: 's' }); assert.strictEqual(consumeTicket(t), null); assert.strictEqual(consumeTicket('inconnu'), null); });
  await T('messagerie : clé directe symétrique, validations, coches envoyé / délivré / lu', () => {
    assert.strictEqual(M.directKey(5, 2), '2:5'); assert.strictEqual(M.directKey(2, 5), '2:5'); assert.throws(() => M.directKey(3, 3)); assert.throws(() => M.directKey(0, 3));
    assert.strictEqual(M.cleanBody('  salut \r\n '), 'salut'); assert.throws(() => M.cleanBody('   ')); assert.throws(() => M.cleanBody('x'.repeat(4001))); assert.strictEqual(M.cleanBody('x'.repeat(4000)).length, 4000);
    assert.deepStrictEqual(M.messageStatus([{ delivered_at: null, read_at: null }]).status, 'envoyé'); assert.strictEqual(M.messageStatus([{ delivered_at: 'x' }, { delivered_at: null }]).status, 'envoyé', 'groupe : un destinataire n\'a pas reçu');
    assert.strictEqual(M.messageStatus([{ delivered_at: 'x' }, { read_at: 'y' }]).status, 'délivré'); const lu = M.messageStatus([{ read_at: 'y' }, { read_at: 'z' }]); assert.deepStrictEqual([lu.status, lu.read, lu.total], ['lu', 2, 2]);
  });
  await T('messagerie : un parent ne peut écrire qu\'au personnel, un élève n\'écrit pas', () => { assert.ok(M.canChat('parent', 'enseignant')); assert.ok(!M.canChat('parent', 'parent')); assert.ok(!M.canChat('parent', 'eleve')); assert.ok(M.canChat('enseignant', 'parent')); assert.ok(!M.canChat('eleve', 'enseignant')); });
  await T('centre de notifications : tâches urgentes d\'abord, comptes nuls ignorés, badge plafonné', () => {
    const c = M.buildCenter({ tasks: [{ key: 'a', label: 'A', count: 2 }, { key: 'b', label: 'B', count: 0 }, { key: 'u', label: 'U', count: 1, level: 'urgent' }], messages: [{ key: 'm', label: 'Msg', count: 5 }], notifications: [{ key: 'n1', label: 'N' }] });
    assert.deepStrictEqual(c.items.map((i) => i.key), ['u', 'a', 'm', 'n1']); assert.strictEqual(c.total, 9); assert.strictEqual(c.badge, '9'); assert.strictEqual(M.buildCenter({ messages: [{ key: 'x', label: 'x', count: 150 }] }).badge, '99+');
  });
  // ---- serveur réel
  const log = []; const server = http.createServer((q, s) => s.end('ok')), hub = new Hub();
  ws.attach(server, { path: '/ws', pingMs: 200, authenticate: async (t) => consumeTicket(t), onOpen: (c) => { hub.add(c); c.send({ type: 'ready', user_id: c.ctx.userId }); }, onMessage: (c, o) => { if (o.type === 'echo') c.send({ type: 'echo', text: o.text }); }, onClose: (c) => { hub.remove(c); log.push('closed:' + c.ctx.userId); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const open = (ticket) => new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws?ticket=${ticket}`); const inbox = []; w.onmessage = (e) => inbox.push(JSON.parse(e.data)); w.onopen = () => res({ w, inbox }); w.onerror = () => rej(new Error('refusé')); });
  const wait = async (cond, ms = 2000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) throw new Error('délai dépassé'); await new Promise((r) => setTimeout(r, 10)); } };
  const rawUpgrade = (path, headers) => new Promise((res) => { const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\n${headers}\r\n`)); let d = ''; s.on('data', (x) => { d += x; res(d.split('\r\n')[0]); s.destroy(); }); s.on('close', () => res(d.split('\r\n')[0] || 'fermé')); });
  try {
    await T('WebSocket réel : ticket valide -> connexion, événement « ready », écho, présence', async () => {
      const { w, inbox } = await open(issueTicket({ userId: 7, slug: 's' })); await wait(() => inbox.some((m) => m.type === 'ready' && m.user_id === 7)); assert.ok(hub.isOnline('s', 7)); w.send(JSON.stringify({ type: 'echo', text: 'é ça va ?' })); await wait(() => inbox.some((m) => m.type === 'echo')); assert.strictEqual(inbox.find((m) => m.type === 'echo').text, 'é ça va ?');
      w.close(); await wait(() => !hub.isOnline('s', 7)); assert.ok(log.includes('closed:7'));
    });
    await T('WebSocket réel : ticket inconnu, ticket réutilisé, chemin inconnu refusés', async () => {
      await assert.rejects(open('faux')); const t = issueTicket({ userId: 8, slug: 's' }), a = await open(t); await assert.rejects(open(t), 'ticket à usage unique'); a.w.close();
      assert.match(await rawUpgrade('/autre', 'Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n'), /fermé|^$/); assert.match(await rawUpgrade('/ws?ticket=x', 'Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\n'), /400/);
    });
    await T('WebSocket réel : messages JSON invalides signalés sans couper ; deux connexions du même utilisateur reçoivent les envois', async () => {
      const a = await open(issueTicket({ userId: 9, slug: 's' })), b = await open(issueTicket({ userId: 9, slug: 's' })); await wait(() => hub.map.get('s:9')?.size === 2); a.w.send('pas du json'); await wait(() => a.inbox.some((m) => m.type === 'error'));
      hub.send('s', 9, { type: 'message', n: 1 }); await wait(() => a.inbox.some((m) => m.type === 'message') && b.inbox.some((m) => m.type === 'message')); a.w.close(); await wait(() => hub.isOnline('s', 9) && hub.map.get('s:9').size === 1); b.w.close(); await wait(() => !hub.isOnline('s', 9));
    });
    await T('WebSocket réel : ping serveur / pong automatique garde la connexion ; trame trop grande refermée (1009)', async () => {
      const { w, inbox } = await open(issueTicket({ userId: 10, slug: 's' })); await new Promise((r) => setTimeout(r, 700)); assert.ok(hub.isOnline('s', 10), 'toujours en ligne après plusieurs pings');
      const codes = []; w.onclose = (e) => codes.push(e.code); w.send('x'.repeat(70000)); await wait(() => codes.length, 3000); assert.strictEqual(codes[0], 1009); await wait(() => !hub.isOnline('s', 10));
    });
    await T('WebSocket réel : limite de débit (plus de 30 messages en 10 s) -> fermeture 1008', async () => {
      const { w } = await open(issueTicket({ userId: 11, slug: 's' })); const codes = []; w.onclose = (e) => codes.push(e.code); for (let i = 0; i < 40; i++) w.send(JSON.stringify({ type: 'echo', text: String(i) })); await wait(() => codes.length, 3000); assert.strictEqual(codes[0], 1008);
    });
  } finally { server.closeAllConnections?.(); server.close(); }
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
