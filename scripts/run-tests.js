// Lance TOUS les tests (tests/*.test.js) et distingue honnêtement : réussis, échoués, IGNORÉS (base absente) et non exécutables (module manquant).
// Usage : npm test                    (sans PostgreSQL : les tests de base apparaissent comme « ignorés », jamais comme réussis)
//         DATABASE_URL=postgres://... npm test   |   npm test -- --require-db  (échoue si un test est ignoré)
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'tests'), requireDb = process.argv.includes('--require-db');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js')).sort(), res = { ok: [], ko: [], ignored: [], env: [] };
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8', timeout: 300000, env: process.env }), out = (r.stdout || '') + (r.stderr || '');
  const bucket = /IGNORÉ/.test(out) ? 'ignored' : /Cannot find module/.test(out) && r.status !== 0 ? 'env' : r.status === 0 ? 'ok' : 'ko';
  res[bucket].push(f); console.log(`${{ ok: 'OK     ', ko: 'ÉCHEC  ', ignored: 'IGNORÉ ', env: 'MODULE ' }[bucket]} ${f}`);
}
console.log(`\nRésumé : ${res.ok.length} réussis · ${res.ko.length} échoués · ${res.ignored.length} ignorés (DATABASE_URL absent) · ${res.env.length} non exécutables (module manquant : npm install ?) sur ${files.length}`);
if (res.ignored.length) console.log('ATTENTION : les tests ignorés ne prouvent RIEN. Définissez DATABASE_URL pour les exécuter sur PostgreSQL.');
process.exit(res.ko.length || (requireDb && (res.ignored.length || res.env.length)) ? 1 : 0);
