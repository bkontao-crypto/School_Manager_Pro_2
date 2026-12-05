// API Superadmin (Phase 5) : montée AVANT l'authentification des clients ; sa propre authentification (jetons opaques de la plateforme).
const Router = require('../services/router'), { bad } = require('../middleware/errors'), C = require('../services/platform-calc');
const build = (getPlatform) => {
  const r = Router();
  const auth = async (req, res, next) => {
    const pf = await getPlatform(), u = await pf.authenticate((req.headers.authorization || '').replace(/^Bearer /, ''));
    if (!u) return res.status(401).json({ error: 'Authentification requise' });
    req.pf = pf; req.sa = u; next();
  };
  const int = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw bad('Identifiant invalide'); return n; };
  const days = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 3660) throw bad('Durée en jours invalide (1 à 3660)'); return n; };

  r.post('/login', async (req, res) => {
    const { email, password } = req.body || {}; if (!email || !password) throw bad('Identifiants requis');
    res.json(await (await getPlatform()).login(email, password, req.ip));
  });
  r.post('/logout', auth, async (req, res) => { await req.pf.logout((req.headers.authorization || '').replace(/^Bearer /, '')); res.json({ ok: true }); });
  r.get('/me', auth, (req, res) => res.json({ id: req.sa.id, email: req.sa.email, full_name: req.sa.full_name }));

  r.get('/tenants', auth, async (req, res) => res.json(await req.pf.db.all('SELECT t.id,t.slug,t.name,t.timezone,l.status,l.expires_at,l.pack_id,l.features FROM tenants t JOIN licences l ON l.tenant_id=t.id ORDER BY t.id')));
  r.post('/tenants', auth, async (req, res) => {
    const { slug, name, features } = req.body || {}; if (!slug || !name) throw bad('slug et name requis');
    const t = await req.pf.createTenant({ slug, name, actor: req.sa.email, features }); // features : ex. { messaging_video: true, messaging_video_max_mb: 50 }
    res.status(201).json({ id: t.id, slug: t.slug, admin_username: 'admin', admin_password_provisoire: t.adminPassword, features: require('../services/features').resolve(features) }); // affiché une seule fois
  });
  r.post('/tenants/:id/activate', auth, async (req, res) => res.json({ expires_at: await req.pf.activate(int(req.params.id), days(req.body?.days), { actor: req.sa.email }) }));
  r.post('/tenants/:id/renew', auth, async (req, res) => res.json({ expires_at: await req.pf.renew(int(req.params.id), days(req.body?.days), { actor: req.sa.email, continuous: !!req.body?.continuous }) }));
  r.post('/tenants/:id/status', auth, async (req, res) => {
    const to = req.body?.status; if (!['suspendu', 'resilie', 'actif', 'attente_renouvellement'].includes(to)) throw bad('Statut invalide');
    await req.pf.setStatus(int(req.params.id), to, { actor: req.sa.email, reason: req.body?.reason }); res.json({ ok: true });
  });
  r.post('/tenants/:id/pack', auth, async (req, res) => { await req.pf.assignPack(int(req.params.id), int(req.body?.pack_id), req.sa.email); res.json({ ok: true }); });
  r.post('/tenants/:id/features', auth, async (req, res) => res.json({ features: await req.pf.setFeatures(int(req.params.id), req.body?.features, { actor: req.sa.email }) }));
  r.get('/packs', auth, async (req, res) => res.json(await req.pf.db.all('SELECT * FROM packs ORDER BY id')));
  r.post('/packs', auth, async (req, res) => { const v = C.validatePack(req.body || {}); res.status(201).json({ id: await req.pf.createPack(v) }); });
  r.get('/audit', auth, async (req, res) => res.json(await req.pf.auditSearch(req.query || {})));

  // ---- v0.69 : packs, essai, quotas, usage, historique, annonces, assistance, incidents, accès support, statistiques ----
  r.patch('/packs/:id', auth, async (req, res) => res.json(await req.pf.updatePack(int(req.params.id), req.body || {}, req.sa.email)));
  r.post('/packs/:id/duplicate', auth, async (req, res) => res.status(201).json({ id: await req.pf.duplicatePack(int(req.params.id), req.body || {}, req.sa.email) }));
  r.post('/packs/:id/archive', auth, async (req, res) => { await req.pf.archivePack(int(req.params.id), req.body?.archived !== false, req.sa.email); res.json({ ok: true }); });
  r.post('/tenants/:id/trial', auth, async (req, res) => res.json({ expires_at: await req.pf.startTrial(int(req.params.id), days(req.body?.days), { actor: req.sa.email }) }));
  r.post('/tenants/:id/quotas', auth, async (req, res) => res.json({ quotas: await req.pf.setQuotas(int(req.params.id), req.body?.quotas, { actor: req.sa.email }) }));
  r.get('/tenants/:id/usage', auth, async (req, res) => res.json(await req.pf.usage(int(req.params.id))));
  r.get('/tenants/:id/history', auth, async (req, res) => res.json(await req.pf.licenceHistory(int(req.params.id))));
  r.post('/tenants/:id/support-access', auth, async (req, res) => res.status(201).json(await req.pf.grantSupportAccess(int(req.params.id), req.body || {}, req.sa.email)));
  r.get('/stats', auth, async (req, res) => res.json(await req.pf.stats()));
  r.get('/announcements', auth, async (req, res) => res.json(await req.pf.listAnnouncements({ active: req.query?.active === '1' })));
  r.post('/announcements', auth, async (req, res) => res.status(201).json({ id: await req.pf.createAnnouncement(req.body || {}, req.sa.email) }));
  r.post('/announcements/:id/archive', auth, async (req, res) => { await req.pf.archiveAnnouncement(int(req.params.id), req.sa.email); res.json({ ok: true }); });
  r.get('/support-requests', auth, async (req, res) => res.json(await req.pf.listSupportRequests({ status: req.query?.status })));
  r.post('/support-requests', auth, async (req, res) => res.status(201).json({ id: await req.pf.createSupportRequest(req.body || {}, req.sa.email) }));
  r.patch('/support-requests/:id', auth, async (req, res) => { await req.pf.updateSupportRequest(int(req.params.id), req.body || {}, req.sa.email); res.json({ ok: true }); });
  r.get('/incidents', auth, async (req, res) => res.json(await req.pf.listIncidents({ status: req.query?.status })));
  r.post('/incidents', auth, async (req, res) => res.status(201).json({ id: await req.pf.createIncident(req.body || {}, req.sa.email) }));
  r.patch('/incidents/:id', auth, async (req, res) => { await req.pf.updateIncident(int(req.params.id), req.body || {}, req.sa.email); res.json({ ok: true }); });
  return r;
};
module.exports = build(() => require('../services/platform-instance').get());
module.exports.build = build; // injection d'une plateforme de test
