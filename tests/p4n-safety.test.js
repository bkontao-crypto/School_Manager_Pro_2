// P4n static regression checks; no database server or npm dependencies required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const index = fs.readFileSync(require('node:path').join(__dirname, '../server/index.js'), 'utf8');
const backups = fs.readFileSync(require('node:path').join(__dirname, '../server/routes/backups.js'), 'utf8');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  OK  ' + name); }
test('server index uses the PostgreSQL layer', () => {
  assert.match(index, /db=require\('\.\.\/database\/pg'\)/);
  assert.doesNotMatch(index, /require\('\.\.\/database\/db'\)/);
});
test('health endpoint calls the asynchronous PostgreSQL health check', () => {
  assert.match(index, /app\.get\('\/api\/health',async\(q,s\)=>\{const ok=await db\.health\(\)/);
  assert.match(index, /database:'postgresql'/);
});
test('shutdown awaits PostgreSQL pool close', () => {
  assert.match(index, /srv\.close\(async\(\)=>\{try\{await db\.close\(\)/);
});
test('PostgreSQL server does not start a legacy backup scheduler', () => {
  assert.doesNotMatch(index, /services\/backup'\)\.startScheduler/);
});
test('backup endpoints use PostgreSQL-native backup service, with authorization and audit', () => {
  assert.doesNotMatch(backups, /better-sqlite3|database\/db|services\/backup\.js/);
  assert.match(backups, /services\/backup\.pg/);
  assert.match(backups, /can\('backup\.manage'\)/);
  assert.match(backups, /pg_dump|backups\.create/);
  assert.match(backups, /backups\.restore/);
});
console.log(`\n${passed} vérifications P4n réussies`);
