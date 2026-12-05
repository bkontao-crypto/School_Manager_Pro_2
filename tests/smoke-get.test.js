// Fumée : toutes les routes GET sans paramètre, sur le vrai serveur + PostgreSQL, avec un client « démonstration » (seed). Aucune ne doit renvoyer 5xx.
// Les routes à identifiant (/:id) sont découvertes à partir des listes (premier élément).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_smk_' + R, SL = 'sm' + R, PORT = 3800 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT;
const routes = require('../docs/cartographie-routes.json'), list = (Array.isArray(routes) ? routes : routes.routes).filter((r) => r.method === 'GET' && !/:/.test(r.path) && !['/api/health', '/api/backups'].includes(r.path));
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Démo', adminPassword: 'Mdp-Demo-12345' }); await pf.activate(t.id, 30);
  await seed(pf.tenantDb(t.schema), { log: () => {} });
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  let bad = 0, n = 0;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const lg = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tenant: SL, username: 'admin', password: 'Mdp-Demo-12345' }) })).json();
    const H = { authorization: 'Bearer ' + lg.token }, get = async (p) => { const r = await fetch(base + p, { headers: H }); n++; const ct = r.headers.get('content-type') || ''; let b = null; if (ct.includes('json')) b = await r.json().catch(() => null); if (r.status >= 500) { bad++; console.log('  KO  ' + r.status + ' GET ' + p); } return { status: r.status, body: b }; };
    for (const r of list) await get(r.path);
    // routes à identifiant : premier élément des listes
    const first = async (p) => { const b = (await get(p)).body; const a = Array.isArray(b) ? b : b && (b.items || b.data || b.rows); return a && a[0] && a[0].id; };
    const sid = await first('/api/students'), cid = await first('/api/classes'), tid = await first('/api/teachers'), pid = await first('/api/parents');
    for (const p of [sid && `/api/students/${sid}`, sid && `/api/students/${sid}/finance`, cid && `/api/classes/${cid}`, tid && `/api/teachers/${tid}`, pid && `/api/parents/${pid}`, cid && `/api/attendance/class/${cid}`, cid && `/api/bulletins/class/${cid}?period=1`, sid && `/api/bulletins/student/${sid}?period=1`]) if (p) await get(p);
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (bad) console.log('--- journal serveur ---\n' + log.slice(-2500));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${n} requêtes GET, ${bad} erreur(s) 5xx`); process.exit(bad ? 1 : 0);
})();
