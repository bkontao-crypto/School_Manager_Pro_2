'use strict';

// Charger les variables du fichier .env
require('../server/config');

// Vérification pré-déploiement : PostgreSQL 18 et utilitaires de sauvegarde compatibles.
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');

function toolVersion(bin) {
  const r = spawnSync(bin, ['--version'], { encoding: 'utf8', shell: false, timeout: 5000, windowsHide: true });
  if (r.error || r.status !== 0) throw new Error(`${bin} indisponible (${r.error?.message || r.stderr || `code ${r.status}`})`);
  const output = `${r.stdout || ''} ${r.stderr || ''}`.trim();
  const m = output.match(/(?:PostgreSQL|pg_dump|pg_restore)[^\d]*(\d+)(?:\.\d+)?/i);
  if (!m) throw new Error(`Version non reconnue pour ${bin}: ${output}`);
  return { output, major: Number(m[1]) };
}

(async () => {
  if (!process.env.DATABASE_URL && !process.env.PGHOST && !process.env.PGDATABASE) {
    throw new Error('Configurez DATABASE_URL ou PGHOST/PGDATABASE/PGUSER/PGPASSWORD avant le contrôle.');
  }
  const pg = require('pg');
  const client = new pg.Client(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {
    host: process.env.PGHOST || 'localhost', port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER, password: process.env.PGPASSWORD, database: process.env.PGDATABASE,
    ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
    const { server_version: version } = (await client.query('SHOW server_version')).rows[0];
    const serverMajor = Number(String(version).split('.')[0]);
    console.log(`OK PostgreSQL accessible : ${version}`);
    assert.equal(serverMajor, 18, `PostgreSQL 18 requis, serveur détecté : ${version}`);
    for (const [envKey, fallback] of [['PG_DUMP_BIN', 'pg_dump'], ['PG_RESTORE_BIN', 'pg_restore']]) {
      const bin = process.env[envKey] || fallback;
      const v = toolVersion(bin);
      assert.ok(v.major >= serverMajor, `${bin} ${v.major} trop ancien pour PostgreSQL ${serverMajor}; installez un client de version ${serverMajor} ou supérieure.`);
      console.log(`OK ${bin} : ${v.output}`);
    }
    console.log('PRÉ-VÉRIFICATION RÉUSSIE. Cela ne remplace pas un test de sauvegarde puis de restauration sur une base isolée.');
  } finally { await client.end().catch(() => {}); }
})().catch(e => { console.error(`PRÉ-VÉRIFICATION ÉCHOUÉE : ${e.message}`); process.exitCode = 1; });
