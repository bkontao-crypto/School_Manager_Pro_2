// Vérification publique d'une carte scolaire (sans authentification) : réponse minimale, identique pour carte invalide/inconnue.
const r = require('../services/router')(), db = require('../../database/pg'), cards = require('../services/cards');
const NO = (res) => res.status(404).json({ valid: false });
r.get('/student/:slug/:matricule/:sig', async (req, res) => {
  const { slug, matricule, sig } = req.params; if (!/^[A-Za-z0-9._-]{1,40}$/.test(matricule) || !/^[A-Za-z0-9._-]{1,40}$/.test(slug) || !/^[A-Za-z0-9_-]{22}$/.test(sig)) return NO(res);
  let tdb = null;
  if (process.env.MULTI_TENANT === '1') { try { tdb = (await (await require('../services/platform-instance').get()).tenantAccess(slug)).db; } catch { return NO(res); } }
  const within = (fn) => (tdb ? db.runWith(tdb, fn) : fn());
  return within(async () => {
    if (!await cards.check(db, matricule, sig)) return NO(res);
    const s = await db.get('SELECT id,last_name,first_name,status FROM students WHERE matricule=?', matricule); if (!s) return NO(res);
    const e = await db.get('SELECT c.name AS class,y.label AS year FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN school_years y ON y.id=e.school_year_id WHERE e.student_id=? AND e.active=1 ORDER BY e.id DESC LIMIT 1', s.id);
    res.json({ valid: true, school: (await db.get("SELECT value FROM settings WHERE key='school_name'"))?.value || '', first_name: s.first_name, last_name_initial: s.last_name.slice(0, 1).toUpperCase() + '.', class: e?.class || null, year: e?.year || null, status: s.status });
  });
});
// Vérification publique d'un bulletin : le code du QR retrouve les valeurs figées à l'édition ; aucune note détaillée n'est divulguée.
r.get('/bulletin/:slug/:code', async (req, res) => {
  const { slug, code } = req.params; if (!/^[A-Za-z0-9._-]{1,40}$/.test(slug) || !/^[A-Za-z0-9_-]{16}$/.test(code)) return NO(res);
  let tdb = null;
  if (process.env.MULTI_TENANT === '1') { try { tdb = (await (await require('../services/platform-instance').get()).tenantAccess(slug)).db; } catch { return NO(res); } }
  const within = (fn) => (tdb ? db.runWith(tdb, fn) : fn());
  return within(async () => {
    const i = await db.get('SELECT * FROM bulletin_issues WHERE code=?', code); if (!i) return NO(res);
    const s = await db.get('SELECT first_name,last_name FROM students WHERE id=?', i.student_id), c = await db.get('SELECT c.name,y.label AS year,y.period_mode FROM classes c JOIN school_years y ON y.id=c.school_year_id WHERE c.id=?', i.class_id); if (!s || !c) return NO(res);
    const newer = await db.get('SELECT 1 AS x FROM bulletin_issues WHERE student_id=? AND class_id=? AND period=? AND id>? AND (average IS DISTINCT FROM ? OR rank IS DISTINCT FROM ?)', i.student_id, i.class_id, i.period, i.id, i.average, i.rank);
    res.json({ valid: true, school: (await db.get("SELECT value FROM settings WHERE key='school_name'"))?.value || '', first_name: s.first_name, last_name_initial: s.last_name.slice(0, 1).toUpperCase() + '.', class: c.name, year: c.year, period: i.period === 0 ? 'Année scolaire' : (c.period_mode === 'semestre' ? 'Semestre ' : 'Trimestre ') + i.period, average: i.average, rank: i.rank, ranked: i.ranked, issued_at: i.issued_at, superseded: !!newer });
  });
});
module.exports = r;
