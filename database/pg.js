// Couche d'accès PostgreSQL 18 (Phase 0 bis, étape P2).
// Couche d’accès asynchrone unique à PostgreSQL 18. Toutes les méthodes renvoient des promesses.
//
//   const db = require('../../database/pg');
//   const s  = await db.get('SELECT * FROM students WHERE id=?', id);        // une ligne ou undefined
//   const l  = await db.all('SELECT * FROM students WHERE status=?', 'actif'); // tableau de lignes
//   const r  = await db.run('UPDATE students SET status=? WHERE id=?', 'archivé', id); // { changes, rows }
//   const id = await db.insert('INSERT INTO parents(last_name,first_name) VALUES(?,?)', 'A', 'B'); // remplace lastInsertRowid
//   await db.tx(async t => { await t.run(...); await t.insert(...); });        // transaction (BEGIN / COMMIT / ROLLBACK)
//
// Conventions de paramètres utilisées par les requêtes de l’application :
//  - paramètres `?` (séquentiels) et `?N` (numérotés, réutilisables) convertis en $1, $2… ; les paramètres numérotés peuvent être réutilisés ;
//  - paramètres passés à la suite (`get(sql, a, b)`) ou en un seul tableau (`get(sql, [a, b])`) ;
//    pour lier UN tableau à `= ANY(?)`, l'envelopper : `get(sql, [[1, 2, 3]])` ;
//  - `undefined` est lié comme NULL, les booléens comme 0/1 (les indicateurs du schéma sont des INTEGER) ;
//  - COUNT / SUM (bigint) et AVG (numeric) sont renvoyés en nombres, pas en chaînes.
// Différences à connaître : voir docs/PORTAGE_POSTGRESQL.md, section « Guide de conversion ».

const SCHEMA_RE = /^[a-z_][a-z0-9_]{0,62}$/;

// ---- conversion ? / ?N -> $N, en ignorant littéraux, identifiants, commentaires et blocs $$ … $$
function convert(sql) {
  const len = sql.length;
  let out = '', i = 0, max = 0;
  const skipQuoted = (q) => { let j = i + 1; while (j < len) { if (sql[j] === q) { if (sql[j + 1] === q) { j += 2; continue; } break; } j++; } out += sql.slice(i, j + 1); i = j + 1; };
  while (i < len) {
    const c = sql[i], d = sql[i + 1];
    if (c === "'" || c === '"') { skipQuoted(c); continue; }
    if (c === '-' && d === '-') { let j = sql.indexOf('\n', i); if (j < 0) j = len; out += sql.slice(i, j); i = j; continue; }
    if (c === '/' && d === '*') { let j = sql.indexOf('*/', i + 2); j = j < 0 ? len : j + 2; out += sql.slice(i, j); i = j; continue; }
    if (c === '$') {
      const m = /^\$([A-Za-z_]\w*)?\$/.exec(sql.slice(i, i + 80));
      if (m) { const end = sql.indexOf(m[0], i + m[0].length); const j = end < 0 ? len : end + m[0].length; out += sql.slice(i, j); i = j; continue; }
    }
    if (c === '?') {
      let j = i + 1; while (j < len && sql[j] >= '0' && sql[j] <= '9') j++;
      let idx;
      if (j > i + 1) { idx = +sql.slice(i + 1, j); if (idx < 1) throw new Error('Paramètre ?0 invalide (la numérotation commence à ?1)'); }
      else idx = max + 1;
      if (idx > max) max = idx;
      out += '$' + idx; i = j; continue;
    }
    out += c; i++;
  }
  return { text: out, count: max };
}

const cache = new Map();
const convertCached = (sql) => { let r = cache.get(sql); if (!r) { r = convert(sql); if (cache.size > 2000) cache.clear(); cache.set(sql, r); } return r; };

const args = (a) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a);
const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

// Violation d'intégrité PostgreSQL (unicité, clé étrangère, NOT NULL, CHECK).
const isConstraint = (e) => /^23\d{3}/.test(String(e && e.code));

// ---- exécuteur : même interface sur le pool et dans une transaction
function executor(query) {
  const exec1 = async (sql, a) => {
    const { text, count } = convertCached(sql);
    const values = args(a).map(norm);
    if (values.length !== count) throw new Error(`Requête à ${count} paramètre(s), ${values.length} fourni(s) : ${sql.replace(/\s+/g, ' ').slice(0, 100)}`);
    return query(text, values);
  };
  return {
    get: async (sql, ...a) => (await exec1(sql, a)).rows[0],
    all: async (sql, ...a) => (await exec1(sql, a)).rows,
    run: async (sql, ...a) => { const r = await exec1(sql, a); return { changes: r.rowCount || 0, rows: r.rows }; },
    // INSERT -> identifiant créé (équivalent de lastInsertRowid). La table doit avoir une colonne « id ».
    insert: async (sql, ...a) => { const s = /\breturning\b/i.test(sql) ? sql : sql.replace(/[;\s]*$/, ' RETURNING id'); const r = await exec1(s, a); return r.rows[0] ? r.rows[0].id : undefined; },
    // Script SQL sans paramètre, plusieurs instructions possibles (protocole simple).
    exec: async (sql) => { await query(sql); },
  };
}

function createDb({ pool, schema = process.env.PGSCHEMA || 'public', poolMax = +process.env.PG_POOL_MAX || 10 } = {}) {
  if (!SCHEMA_RE.test(schema)) throw new Error(`Nom de schéma invalide : « ${schema} » (minuscules, chiffres et _ ; 63 caractères au plus)`);
  if (!pool) {
    const pg = require('pg');
    const types = { getTypeParser: (oid, fmt) => (oid === 20 ? Number : oid === 1700 ? parseFloat : pg.types.getTypeParser(oid, fmt)) };
    // UTC et schéma isolé par client via search_path.
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || undefined, max: poolMax, types, options: `-c search_path=${schema} -c timezone=UTC` });
    pool.on('error', (e) => console.error('Erreur sur une connexion PostgreSQL inactive :', e.message));
  }
  const base = executor((text, values) => pool.query(text, values));

  const makeTx = (client, depth) => {
    const t = executor((text, values) => client.query(text, values));
    t.tx = async (fn) => { // transaction imbriquée = point de sauvegarde
      const sp = `smp_sp_${depth + 1}`;
      await client.query(`SAVEPOINT ${sp}`);
      try { const r = await fn(makeTx(client, depth + 1)); await client.query(`RELEASE SAVEPOINT ${sp}`); return r; }
      catch (e) { await client.query(`ROLLBACK TO SAVEPOINT ${sp}`); await client.query(`RELEASE SAVEPOINT ${sp}`); throw e; }
    };
    return t;
  };

  const db = {
    ...base,
    schema,
    // Transaction : fn reçoit un exécuteur lié à UNE connexion. Tout ce qui doit être atomique (y compris l'audit) passe par lui.
    tx: async (fn) => {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query('BEGIN');
        const r = await fn(makeTx(client, 0));
        await client.query('COMMIT');
        return r;
      } catch (e) {
        try { await client.query('ROLLBACK'); } catch { broken = true; }
        throw e;
      } finally { client.release(broken ? true : undefined); }
    },
    // Verrou consultatif (une seule exécution à la fois, ex. migrations) ; libéré même en cas d'erreur.
    withLock: async (name, fn) => {
      const client = await pool.connect(); const key = `smp:${schema}:${name}`;
      try { await client.query('SELECT pg_advisory_lock(hashtext($1))', [key]); return await fn(); }
      finally { try { await client.query('SELECT pg_advisory_unlock(hashtext($1))', [key]); client.release(); } catch { client.release(true); } }
    },
    ensureSchema: async () => { if (schema !== 'public') await base.exec(`CREATE SCHEMA IF NOT EXISTS "${schema}"`); },
    // Après une insertion avec identifiants explicites (restauration, import) : recale les séquences sur MAX(id).
    resyncSequences: async () => {
      const tables = await base.all("SELECT table_name FROM information_schema.columns WHERE table_schema=current_schema() AND column_name='id' AND is_identity='YES' ORDER BY table_name");
      for (const { table_name: t } of tables)
        await base.exec(`SELECT setval(pg_get_serial_sequence(format('%I.%I',current_schema(),'${t}'),'id'),COALESCE((SELECT MAX(id) FROM "${t}"),1),(SELECT MAX(id) IS NOT NULL FROM "${t}"))`);
      return tables.length;
    },
    health: async () => { try { await base.get('SELECT 1 AS ok'); return true; } catch { return false; } },
    close: () => pool.end(),
  };
  return db;
}

// ---- instance par défaut, créée à la première utilisation (DATABASE_URL ou variables PG*, PGSCHEMA)
let inst;
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();
// Client courant d'une requête (multi-client) : les routes gardent `require('database/pg')`, la base effective vient du contexte.
const instance = () => als.getStore() || inst || (inst = (require('../server/config'), createDb()));
const lazy = {};
for (const m of ['get', 'all', 'run', 'insert', 'exec', 'tx', 'withLock', 'ensureSchema', 'resyncSequences', 'health', 'close'])
  lazy[m] = (...a) => instance()[m](...a);
// Remplace l'instance par défaut (tests ; plus tard, base du client courant).
lazy.use = (d) => { inst = d; };
lazy.runWith = (d, fn) => als.run(d, fn);
Object.defineProperty(lazy, 'schema', { get: () => instance().schema });

module.exports = Object.assign(lazy, { createDb, convert, isConstraint });
