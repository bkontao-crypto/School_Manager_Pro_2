// Contexte client (multi-client, MULTI_TENANT=1) : le jeton opaque désigne le client ; la base du client est fixée pour toute la requête
// et la licence est contrôlée à chaque appel (AC-1) : bloquée -> 403 ; expirée -> lecture seule (GET/HEAD).
const pg = require('../../database/pg');
exports.MULTI = () => process.env.MULTI_TENANT === '1';
exports.tenantContext = (getPlatform) => async (req, res, next) => {
  try {
    if (!exports.MULTI()) return next();
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const pf = await getPlatform(), s = await pf.tenantSession(token);
    if (!s) return next();                                   // pas de session : authenticate répondra 401 ; /login gère son propre cas
    if (s.level === 'bloque') return res.status(403).json({ error: 'Licence non active : accès bloqué', code: 'licence_bloquee' });
    if (s.level === 'limite' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !(req.method === 'POST' && req.path === '/auth/logout'))
      return res.status(403).json({ error: 'Licence expirée : accès en lecture seule', code: 'licence_expiree' });
    req.tenant = { slug: s.slug, userId: s.userId, level: s.level, token, features: s.features, quotas: s.quotas || {} };
    pg.runWith(s.db, next);
  } catch (e) { next(e); }
};
