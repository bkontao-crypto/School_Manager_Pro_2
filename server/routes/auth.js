// Authentification PostgreSQL (lot P4m) : toutes les opérations DB sont asynchrones.
const r = require('../services/router')(), db = require('../../database/pg'), audit = require('../services/audit'), { bad } = require('../middleware/errors');
const { verifyPassword, signToken, hashPassword } = require('../services/auth');
const { authenticate } = require('../middleware/auth');
const fails = new Map();

r.post('/login', async (req, res) => {
  const { username, password, tenant } = req.body || {};
  if (!username || !password) throw bad('Identifiants requis');
  if (process.env.MULTI_TENANT === '1') {            // multi-client : jeton opaque lié au client, verrouillage et licence côté plateforme
    if (!tenant) throw bad('Client requis');
    const s = await (await require('../services/platform-instance').get()).tenantLogin(tenant, username, password, req.ip);
    return db.runWith(s.db, async () => {
      const u = await db.get('SELECT id,username,full_name FROM users WHERE id=?', s.userId);
      await audit(db, { user: u, ip: req.ip }, 'connexion', 'auth', u.id);
      res.json({ token: s.token, expires_in: s.expires_in, user: u });
    });
  }
  const k = req.ip + '|' + String(username).toLowerCase(), f = fails.get(k);
  if (f && f.n >= 5 && Date.now() < f.until) return res.status(429).json({ error: 'Trop de tentatives, réessayez dans 15 minutes' });
  const u = await db.get('SELECT * FROM users WHERE lower(username)=lower(?) AND active=1', username);
  if (!u || !verifyPassword(password, u.password_hash)) {
    const n = (f?.n || 0) + 1; fails.set(k, { n, until: Date.now() + 15 * 60000 });
    await audit(db, { ip: req.ip }, 'connexion échouée', 'auth', null, null, { username });
    return res.status(401).json({ error: 'Identifiants invalides' });
  }
  fails.delete(k);
  await audit(db, { user: u, ip: req.ip }, 'connexion', 'auth', u.id);
  res.json({ token: signToken({ uid: u.id }), user: { id: u.id, username: u.username, full_name: u.full_name } });
});

r.post('/logout', authenticate, async (req, res) => {
  if (req.tenant) await (await require('../services/platform-instance').get()).tenantLogout(req.tenant.token);
  await audit(db, req, 'déconnexion', 'auth', req.user.id);
  res.json({ ok: true });
});

r.get('/me', authenticate, (req, res) => {
  const { id, username, full_name, role, parent_id, teacher_id, perms } = req.user;
  res.json({ id, username, full_name, role, parent_id, teacher_id, perms: [...perms] });
});

r.put('/password', authenticate, async (req, res) => {
  const { current, password } = req.body || {};
  const u = await db.get('SELECT * FROM users WHERE id=?', req.user.id);
  if (!u) throw bad('Utilisateur introuvable');
  if (!verifyPassword(String(current || ''), u.password_hash)) {
    await audit(db, req, 'changement de mot de passe refusé', 'users', u.id);
    throw bad('Mot de passe actuel incorrect');
  }
  if (typeof password !== 'string' || password.length < 8) throw bad('Nouveau mot de passe : 8 caractères minimum');
  if (password === current) throw bad("Le nouveau mot de passe doit être différent de l'actuel");
  if (password.toLowerCase() === u.username.toLowerCase()) throw bad("Le mot de passe ne doit pas être l'identifiant");
  await db.tx(async t => {
    await t.run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(password), u.id);
    await audit(t, req, 'changement de mot de passe', 'users', u.id);
  });
  res.json({ ok: true });
});
module.exports = r;
