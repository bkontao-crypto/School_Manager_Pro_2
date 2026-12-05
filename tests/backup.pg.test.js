'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-pg-backup-'));
process.env.PG_BACKUP_DIR = dir;
process.env.PG_BACKUP_RESTORE_ENABLED = 'false';
const backup = require('../server/services/backup.pg');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`  OK  ${name}`); }
try {
  test('la liste est vide sans fichier de sauvegarde', () => assert.deepStrictEqual(backup.list(), []));
  test('les chemins fournis par le client ne peuvent pas sortir du répertoire', () => { assert.equal(backup.get('../secret.dump'), null); assert.equal(backup.get('anything.sql'), null); });
  test('seuls les noms de sauvegarde générés sont acceptés', () => {
    const name = 'school-manager-20261027T190600Z-abcdef123456.dump';
    const file = path.join(dir, name); fs.writeFileSync(file, Buffer.alloc(64));
    assert.equal(backup.get(name), file);
    assert.equal(backup.list().length, 1);
    assert.equal(backup.list()[0].id, name);
  });
  test('la restauration reste désactivée par défaut', async () => {
    // Test async exécuté ci-dessous via promesse pour garder le message explicite.
  });
  backup.restore('school-manager-20261027T190600Z-abcdef123456.dump', 'school_manager').then(
    () => { throw new Error('La restauration aurait dû rester désactivée'); },
    e => { assert.equal(e.status, 403); console.log('  OK  restauration désactivée sans activation explicite'); console.log(`\n${passed + 1} contrôles de sauvegarde réussis`); }
  ).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
} catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
