// Application des quotas du contrat (art. 5, 6) : refuse la création quand le plafond du client est atteint (409, code quota_atteint).
// Actif seulement en mode multi-client (req.tenant fourni par tenantContext) ; pas de plafond (null/absent) = illimité.
const pg = require('../../database/pg'), C = require('../services/platform-calc');
const SQL = {
  students: "SELECT COUNT(*)::int n FROM students WHERE status NOT IN ('archivé','transféré','abandonné','diplômé')",
  users: 'SELECT COUNT(*)::int n FROM users',
  classes: 'SELECT COUNT(*)::int n FROM classes',
};
exports.enforceQuota = (key) => async (req, res, next) => {
  try {
    const limit = req.tenant?.quotas?.[key]; if (limit === undefined || limit === null) return next();
    const used = (await pg.get(SQL[key])).n, r = C.checkQuota({ [key]: limit }, { [key]: used }, key, 1);
    if (!r.allowed) return res.status(409).json({ error: `Quota du contrat atteint : ${key} (${used}/${limit})`, code: 'quota_atteint' });
    next();
  } catch (e) { next(e); }
};
