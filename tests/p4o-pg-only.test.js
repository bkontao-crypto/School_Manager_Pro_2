// Garde-fous statiques : aucune dépendance ni voie d’exécution SQLite ne doit subsister en production.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const pkg=require('../package.json');
const forbidden=['database/db.js','database/init.js','database/migrate.js','database/schema.sql','database/seed.js','server/services/backup.js','server/services/bulletin.js','server/services/reports.js','server/services/results.js'];
for(const f of forbidden)assert.equal(fs.existsSync(path.join(root,f)),false,`Ancien fichier de base détecté : ${f}`);
assert.equal(Object.hasOwn(pkg.dependencies,'better-sqlite3'),false,'Le pilote SQLite ne doit pas être une dépendance de production');
for(const f of ['server/index.js','server/routes/payments.js','server/routes/reports.js','server/routes/bulletins.js','server/services/receipt.js','server/services/results.pg.js','server/services/reports.pg.js','server/services/bulletin.pg.js']){
 const s=fs.readFileSync(path.join(root,f),'utf8');
 assert.doesNotMatch(s,/better-sqlite3|database\/db(?:\.js)?|require\(['"]\.\/backup['"]\)/,`Dépendance SQLite résiduelle dans ${f}`);
}
console.log('  OK  voies de production SQLite supprimées');
console.log('  OK  dépendance better-sqlite3 absente');
console.log('  OK  routes et services principaux liés à PostgreSQL uniquement');
console.log('\n3 contrôles P4o réussis');
