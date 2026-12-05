// Accès aux données de la messagerie et diffusion temps réel. `x` = `db` ou l'exécuteur `t` d'une transaction.
const rt = require('./realtime'), M = require('./messaging-calc');
const NOW = "to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')";
exports.NOW = NOW;
exports.isMember = (x, cid, uid) => x.get('SELECT m.role FROM conversation_members m WHERE m.conversation_id=? AND m.user_id=? AND m.left_at IS NULL', cid, uid);
exports.members = (x, cid) => x.all('SELECT m.user_id,m.role,u.full_name FROM conversation_members m JOIN users u ON u.id=m.user_id WHERE m.conversation_id=? AND m.left_at IS NULL ORDER BY m.joined_at,m.user_id', cid);
// Ajoute pièces jointes (avec lien signé d'une heure) et aperçu du message cité. `ctx` = { slug, secret }
const FL = require('./files-calc');
exports.hydrate = async (x, messages, ctx) => {
  if (!messages.length) return messages;
  const ids = messages.map((m) => m.id), att = await x.all(`SELECT id,message_id,kind,original_name,mime,size_bytes FROM message_attachments WHERE message_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ...ids);
  const rids = [...new Set(messages.map((m) => m.reply_to_id).filter(Boolean))], rep = rids.length ? await x.all(`SELECT m.id,m.body,u.full_name AS sender_name,(SELECT kind FROM message_attachments a WHERE a.message_id=m.id ORDER BY a.id LIMIT 1) AS first_kind FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id IN (${rids.map(() => '?').join(',')})`, ...rids) : [];
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return messages.map((m) => ({ ...m, attachments: att.filter((a) => a.message_id === m.id).map((a) => ({ id: a.id, kind: a.kind, name: a.original_name, mime: a.mime, size: Number(a.size_bytes), url: `/api/files/m/${encodeURIComponent(ctx.slug)}/${a.id}?e=${exp}&s=${FL.signLink(ctx.secret, ctx.slug, a.id, exp)}` })),
    reply_to: m.reply_to_id ? (() => { const r = rep.find((q) => q.id === m.reply_to_id); return r ? { id: r.id, sender_name: r.sender_name, body: r.body.slice(0, 120), kind: r.first_kind || null } : null; })() : null }));
};
// Enregistre le message, rattache les pièces jointes téléversées et crée un accusé par destinataire (envoyé = enregistré ; délivré / lu ensuite)
exports.send = async (x, cid, uid, body, { attachmentIds = [], replyTo = null, ctx = null } = {}) => {
  const ids = [...new Set((attachmentIds || []).map(Number))];
  if (ids.length > 10) throw Object.assign(new Error('10 pièces jointes maximum par message'), { status: 400 });
  const text = M.cleanBody(body, { allowEmpty: ids.length > 0 }), others = (await exports.members(x, cid)).map((m) => m.user_id).filter((u) => u !== uid);
  if (ids.length) { const ok = await x.all(`SELECT id FROM message_attachments WHERE id IN (${ids.map(() => '?').join(',')}) AND uploader_id=? AND conversation_id=? AND message_id IS NULL`, ...ids, uid, cid); if (ok.length !== ids.length) throw Object.assign(new Error('Pièce jointe introuvable, déjà envoyée ou appartenant à un autre utilisateur'), { status: 400 }); }
  if (replyTo != null && !await x.get('SELECT 1 AS x FROM messages WHERE id=? AND conversation_id=?', replyTo, cid)) throw Object.assign(new Error('Message cité introuvable dans cette conversation'), { status: 400 });
  const id = await x.insert('INSERT INTO messages(conversation_id,sender_id,body,reply_to_id) VALUES(?,?,?,?)', cid, uid, text, replyTo ?? null);
  if (ids.length) await x.run(`UPDATE message_attachments SET message_id=? WHERE id IN (${ids.map(() => '?').join(',')})`, id, ...ids);
  for (const u of others) await x.run('INSERT INTO message_receipts(message_id,user_id) VALUES(?,?)', id, u);
  await x.run(`UPDATE conversations SET last_message_at=${NOW} WHERE id=?`, cid);
  const message = await x.get('SELECT m.id,m.conversation_id,m.sender_id,u.full_name AS sender_name,m.body,m.reply_to_id,m.created_at FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?', id);
  return { message: ctx ? (await exports.hydrate(x, [message], ctx))[0] : message, recipients: others };
};
// Marque comme délivrés les messages en attente d'un utilisateur ; retourne, par conversation et expéditeur, les messages concernés
exports.markDelivered = async (x, uid) => {
  const rows = await x.all('SELECT r.message_id,m.conversation_id,m.sender_id FROM message_receipts r JOIN messages m ON m.id=r.message_id WHERE r.user_id=? AND r.delivered_at IS NULL AND r.read_at IS NULL ORDER BY r.message_id LIMIT 500', uid);
  if (rows.length) await x.run(`UPDATE message_receipts SET delivered_at=${NOW} WHERE user_id=? AND delivered_at IS NULL AND message_id IN (${rows.map(() => '?').join(',')})`, uid, ...rows.map((r) => r.message_id));
  return rows;
};
exports.markRead = async (x, uid, cid, upTo) => {
  const last = upTo ? +upTo : (await x.get('SELECT COALESCE(MAX(id),0) AS n FROM messages WHERE conversation_id=?', cid)).n;
  const rows = await x.all('SELECT r.message_id,m.sender_id FROM message_receipts r JOIN messages m ON m.id=r.message_id WHERE r.user_id=? AND m.conversation_id=? AND m.id<=? AND r.read_at IS NULL ORDER BY r.message_id LIMIT 1000', uid, cid, last);
  if (rows.length) await x.run(`UPDATE message_receipts SET read_at=${NOW},delivered_at=COALESCE(delivered_at,${NOW}) WHERE user_id=? AND read_at IS NULL AND message_id IN (${rows.map(() => '?').join(',')})`, uid, ...rows.map((r) => r.message_id));
  await x.run('UPDATE conversation_members SET last_read_message_id=GREATEST(last_read_message_id,?) WHERE conversation_id=? AND user_id=?', last, cid, uid);
  return rows;
};
exports.peers = async (x, uid) => (await x.all('SELECT DISTINCT m2.user_id FROM conversation_members m1 JOIN conversation_members m2 ON m2.conversation_id=m1.conversation_id AND m2.user_id<>m1.user_id AND m2.left_at IS NULL WHERE m1.user_id=? AND m1.left_at IS NULL', uid)).map((r) => r.user_id);
exports.touchPresence = (x, uid) => x.run(`INSERT INTO user_presence(user_id,last_seen_at) VALUES(?,${NOW}) ON CONFLICT(user_id) DO UPDATE SET last_seen_at=excluded.last_seen_at`, uid);
// ---- diffusion (après validation de la transaction)
const group = (rows, key) => { const m = new Map(); for (const r of rows) { const k = r[key] + ':' + r.conversation_id; if (!m.has(k)) m.set(k, { to: r[key], conversation_id: r.conversation_id, ids: [] }); m.get(k).ids.push(r.message_id); } return [...m.values()]; };
exports.pushDelivered = (slug, uid, rows) => { for (const g of group(rows, 'sender_id')) rt.hub.send(slug, g.to, { type: 'receipt', conversation_id: g.conversation_id, message_ids: g.ids, user_id: uid, state: 'delivered' }); };
exports.pushRead = (slug, uid, cid, rows) => { const by = new Map(); for (const r of rows) (by.get(r.sender_id) || by.set(r.sender_id, []).get(r.sender_id)).push(r.message_id); for (const [to, ids] of by) rt.hub.send(slug, to, { type: 'receipt', conversation_id: cid, message_ids: ids, user_id: uid, state: 'read' }); };
// Un nouveau message : pousse aux destinataires en ligne, les marque délivrés et prévient l'expéditeur
exports.dispatchMessage = async (db, slug, message, recipients) => {
  rt.hub.sendMany(slug, recipients, { type: 'message', conversation_id: message.conversation_id, message });
  for (const u of rt.hub.onlineIds(slug, recipients)) { const rows = await exports.markDelivered(db, u); exports.pushDelivered(slug, u, rows); }
};
exports.broadcastPresence = async (db, slug, uid, online) => {
  const peers = await exports.peers(db, uid), last = (await db.get('SELECT last_seen_at FROM user_presence WHERE user_id=?', uid))?.last_seen_at ?? null;
  rt.hub.sendMany(slug, peers, { type: 'presence', user_id: uid, online, last_seen_at: last });
};
