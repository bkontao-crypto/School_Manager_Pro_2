// Assistant de configuration guidée (Phase 7). Réservé aux profils ayant « settings.manage ».
const r = require('../services/router')(), db = require('../../database/pg'), audit = require('../services/audit'), { can } = require('../middleware/auth'), S = require('../services/setup');
r.use(can('settings.manage'));
r.get('/', async (req, res) => res.json(await S.list(db)));
r.get('/:code', async (req, res) => res.json({ code: req.params.code, data: await S.data(db, req.params.code) }));
r.put('/:code', async (req, res) => {
  const result = await S.apply(db, req.params.code, req.body, req.user.id);
  await audit(db, req, 'configuration', 'setup', null, null, { step: req.params.code });
  res.json({ ok: true, result });
});
r.post('/:code/skip', async (req, res) => { await S.skip(db, req.params.code, req.user.id); await audit(db, req, 'étape ignorée', 'setup', null, null, { step: req.params.code }); res.json({ ok: true }); });
r.post('/complete', async (req, res) => { const out = await S.complete(db, req.user.id); await audit(db, req, 'configuration terminée', 'setup'); res.json(out); });
module.exports = r;
