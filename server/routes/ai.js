const r = require('../services/router')(), { can } = require('../middleware/auth'), ai = require('../services/ai-assistant'), features = require('../services/features');

// Vérifie que la fonctionnalité est accordée au contrat (ou mode single).
async function requireAi(req, res, next) {
  const f = features.resolve(req.tenant?.features || (process.env.MULTI_TENANT !== '1' ? features.single() : {}));
  if (!f.ai_assistant) return res.status(403).json({ error: 'Assistant IA non inclus dans le contrat' });
  next();
}

r.get('/insights', can('dashboard.read'), requireAi, async (req, res) => {
  // Réutilise le dernier calcul si disponible, sinon recalcule minimalement.
  res.json(await ai.generateInsights({ direction: null, stats: {}, user: req.user }));
});

r.post('/suggest', can('dashboard.read'), requireAi, async (req, res) => {
  const { query } = req.body || {};
  res.json(await ai.suggest(query, { user: req.user }));
});

r.put('/alerts-enabled', can('users.manage'), async (req, res) => {
  const enabled = req.body?.enabled === true || req.body?.enabled === '1' || req.body?.enabled === 1;
  await require('../../database/pg').run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'alerts_intelligent_enabled', enabled ? '1' : '0');
  res.json({ enabled });
});

module.exports = r;
