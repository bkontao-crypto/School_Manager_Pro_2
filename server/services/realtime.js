// Concentrateur temps réel : connexions par (établissement, utilisateur), présence en ligne, tickets de connexion à usage unique.
const crypto = require('crypto');
class Hub {
  constructor() { this.map = new Map(); }
  key(slug, uid) { return slug + ':' + uid; }
  add(conn) { const k = this.key(conn.ctx.slug, conn.ctx.userId); let s = this.map.get(k); if (!s) this.map.set(k, s = new Set()); s.add(conn); return s.size === 1; } // true = vient de passer en ligne
  remove(conn) { const k = this.key(conn.ctx.slug, conn.ctx.userId), s = this.map.get(k); if (!s) return false; s.delete(conn); if (!s.size) { this.map.delete(k); return true; } return false; } // true = vient de passer hors ligne
  isOnline(slug, uid) { return this.map.has(this.key(slug, uid)); }
  send(slug, uid, evt) { let n = 0; for (const c of this.map.get(this.key(slug, uid)) || []) { c.send(evt); n++; } return n; }
  sendMany(slug, uids, evt) { let n = 0; for (const u of new Set(uids)) n += this.send(slug, u, evt); return n; }
  closeAll() { for (const set of this.map.values()) for (const c of [...set]) c.close(1001); }
  onlineIds(slug, ids) { return ids.filter((u) => this.isOnline(slug, u)); }
}
exports.Hub = Hub;
exports.hub = new Hub();
// Tickets : obtenus via l'API authentifiée (donc dans le bon établissement), valables 30 s, utilisables une seule fois.
const tickets = new Map(), TTL = 30000;
exports.issueTicket = (ctx) => { const t = crypto.randomBytes(24).toString('base64url'); tickets.set(t, { ctx, exp: Date.now() + TTL }); const sweep = [...tickets].filter(([, v]) => v.exp < Date.now()); for (const [k] of sweep) tickets.delete(k); return t; };
exports.consumeTicket = (t) => { const v = tickets.get(t); tickets.delete(t); return v && v.exp >= Date.now() ? v.ctx : null; };
// Exécute fn dans la base de l'établissement (multi-établissements) ou la base locale.
exports.within = async (slug, fn) => {
  const db = require('../../database/pg');
  if (process.env.MULTI_TENANT === '1') { const tdb = (await (await require('./platform-instance').get()).tenantAccess(slug)).db; return db.runWith(tdb, fn); }
  return fn();
};
