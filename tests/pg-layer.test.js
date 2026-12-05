// Tests de la couche d'accès PostgreSQL (Phase 0 bis, P2). Autonome : un faux pool enregistre les requêtes,
// aucun serveur PostgreSQL ni paquet `pg` n'est nécessaire. Les essais contre un vrai serveur sont dans tests/pg-live.test.js.
const assert = require('assert');
const { createDb, convert, isConstraint } = require('../database/pg');
let ok = 0, ko = 0;
const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + e.message); } };

// faux pool : journalise tout, réponses programmables
function fake({ failOn = null, failRollback = false } = {}) {
  const log = [], released = [];
  const answer = (text, values) => {
    log.push([text, values]);
    if (failOn && failOn.test(text)) throw Object.assign(new Error('échec simulé'), { code: '23505' });
    if (failRollback && /^ROLLBACK$/.test(text)) throw new Error('connexion perdue');
    if (/RETURNING id/.test(text)) return { rows: [{ id: 42 }], rowCount: 1 };
    if (/^UPDATE|^DELETE/.test(text)) return { rows: [], rowCount: 3 };
    return { rows: [{ n: 1 }], rowCount: 1 };
  };
  const client = { query: async (t, v) => answer(t, v), release: (e) => released.push(!!e) };
  return { log, released, pool: { query: async (t, v) => answer(t, v), connect: async () => client, end: async () => log.push(['END']) } };
}

(async () => {
  await T('? séquentiels -> $1, $2…', () => assert.deepStrictEqual(convert('SELECT * FROM t WHERE a=? AND b=? OR c=?'), { text: 'SELECT * FROM t WHERE a=$1 AND b=$2 OR c=$3', count: 3 }));
  await T('?N réutilisables : ?1 … ?1 … ?2', () => assert.deepStrictEqual(convert('WHERE a=?1 OR b=?1 AND c=?2'), { text: 'WHERE a=$1 OR b=$1 AND c=$2', count: 2 }));
  await T('paramètres numérotés puis séquentiels : ?3 suivi de ? devient $4', () => assert.strictEqual(convert('a=?3 AND b=?').text, 'a=$3 AND b=$4'));
  await T('? dans un littéral, un identifiant, un commentaire ou un bloc $$ est ignoré', () => {
    const r = convert(`SELECT 'a?b', "c?d", x -- vrai ?\n, /* ? */ y=? , $$ ? $$ , $f$ ? $f$ , 'it''s ?' FROM t WHERE z=?`);
    assert.strictEqual(r.count, 2); assert.ok(r.text.includes("'a?b'") && r.text.includes('"c?d"') && r.text.includes('$$ ? $$') && r.text.includes("'it''s ?'") && r.text.endsWith('z=$2'));
  });
  await T('?::text -> $1::text (conversion de type explicite)', () => assert.strictEqual(convert("SELECT ?::text").text, 'SELECT $1::text'));
  await T('?0 refusé', () => assert.throws(() => convert('a=?0'), /\?0/));
  await T('schéma invalide refusé / valide accepté', () => { assert.throws(() => createDb({ pool: {}, schema: 'Client; DROP' }), /invalide/); assert.throws(() => createDb({ pool: {}, schema: '1abc' }), /invalide/); createDb({ pool: {}, schema: 'client_042' }); });
  await T('isConstraint reconnaît les codes d’intégrité PostgreSQL uniquement', () => { assert.ok(isConstraint({ code: '23505' }) && isConstraint({ code: '23503' }) && !isConstraint({ code: 'SQLITE_CONSTRAINT_UNIQUE' })); assert.ok(!isConstraint({ code: '42P01' }) && !isConstraint(new Error('x')) && !isConstraint(null)); });

  await T('get / all / run : valeurs, undefined -> null, booléens -> 0/1, tableau unique = liste', async () => {
    const f = fake(), db = createDb({ pool: f.pool });
    assert.deepStrictEqual(await db.get('SELECT 1 n FROM t WHERE a=? AND b=?', 7, undefined), { n: 1 });
    assert.deepStrictEqual(f.log[0], ['SELECT 1 n FROM t WHERE a=$1 AND b=$2', [7, null]]);
    await db.all('SELECT * FROM t WHERE a=? AND b=?', [1, true]); assert.deepStrictEqual(f.log[1][1], [1, 1]);
    await db.all('SELECT * FROM t WHERE id=ANY(?)', [[1, 2, 3]]); assert.deepStrictEqual(f.log[2][1], [[1, 2, 3]]);
    assert.deepStrictEqual(await db.run('UPDATE t SET a=? WHERE id=?', 1, 2), { changes: 3, rows: [] });
  });
  await T('nombre de paramètres incohérent : erreur explicite', async () => {
    const db = createDb({ pool: fake().pool });
    await assert.rejects(() => db.get('SELECT ? , ?', 1), /2 paramètre\(s\), 1 fourni/);
    await assert.rejects(() => db.get('SELECT 1', 5), /0 paramètre\(s\), 1 fourni/);
  });
  await T('insert : ajoute RETURNING id, ne le double pas, renvoie l\'identifiant', async () => {
    const f = fake(), db = createDb({ pool: f.pool });
    assert.strictEqual(await db.insert('INSERT INTO parents(a) VALUES(?);', 'x'), 42);
    assert.strictEqual(f.log[0][0], 'INSERT INTO parents(a) VALUES($1) RETURNING id');
    await db.insert('INSERT INTO parents(a) VALUES(?) returning id', 'x'); assert.strictEqual(f.log[1][0], 'INSERT INTO parents(a) VALUES($1) returning id');
  });
  await T('exec : protocole simple, sans paramètres', async () => { const f = fake(), db = createDb({ pool: f.pool }); await db.exec('CREATE TABLE a(x int); CREATE TABLE b(y int)'); assert.deepStrictEqual(f.log[0], ['CREATE TABLE a(x int); CREATE TABLE b(y int)', undefined]); });

  await T('tx : BEGIN … COMMIT sur une seule connexion, connexion rendue', async () => {
    const f = fake(), db = createDb({ pool: f.pool });
    const r = await db.tx(async (t) => { await t.run('UPDATE a SET x=?', 1); return await t.insert('INSERT INTO b(y) VALUES(?)', 2); });
    assert.strictEqual(r, 42); assert.deepStrictEqual(f.log.map((l) => l[0]), ['BEGIN', 'UPDATE a SET x=$1', 'INSERT INTO b(y) VALUES($1) RETURNING id', 'COMMIT']); assert.deepStrictEqual(f.released, [false]);
  });
  await T('tx : une erreur déclenche ROLLBACK (jamais COMMIT) et est relancée telle quelle', async () => {
    const f = fake({ failOn: /^UPDATE/ }), db = createDb({ pool: f.pool });
    await assert.rejects(() => db.tx(async (t) => { await t.run('UPDATE a SET x=?', 1); }), (e) => e.code === '23505' && isConstraint(e));
    assert.deepStrictEqual(f.log.map((l) => l[0]), ['BEGIN', 'UPDATE a SET x=$1', 'ROLLBACK']); assert.deepStrictEqual(f.released, [false]);
  });
  await T('tx : si ROLLBACK échoue, la connexion est détruite (release(true))', async () => {
    const f = fake({ failRollback: true }), db = createDb({ pool: f.pool });
    await assert.rejects(() => db.tx(async () => { throw new Error('métier'); }), /métier/); assert.deepStrictEqual(f.released, [true]);
  });
  await T('tx imbriquée : SAVEPOINT, l\'échec interne n\'annule pas la transaction englobante', async () => {
    const f = fake(), db = createDb({ pool: f.pool });
    await db.tx(async (t) => { await t.run('UPDATE a SET x=?', 1); await assert.rejects(() => t.tx(async (u) => { await u.run('UPDATE b SET y=?', 2); throw new Error('interne'); }), /interne/); await t.run('UPDATE c SET z=?', 3); });
    assert.deepStrictEqual(f.log.map((l) => l[0]), ['BEGIN', 'UPDATE a SET x=$1', 'SAVEPOINT smp_sp_1', 'UPDATE b SET y=$1', 'ROLLBACK TO SAVEPOINT smp_sp_1', 'RELEASE SAVEPOINT smp_sp_1', 'UPDATE c SET z=$1', 'COMMIT']);
  });
  await T('withLock : verrou pris puis libéré, même si la fonction échoue', async () => {
    const f = fake(), db = createDb({ pool: f.pool, schema: 'client_1' });
    await assert.rejects(() => db.withLock('migrate', async () => { throw new Error('boum'); }), /boum/);
    assert.deepStrictEqual(f.log.map((l) => l[0]), ['SELECT pg_advisory_lock(hashtext($1))', 'SELECT pg_advisory_unlock(hashtext($1))']); assert.strictEqual(f.log[0][1][0], 'smp:client_1:migrate');
  });
  await T('ensureSchema : sans effet sur « public », CREATE SCHEMA pour un client', async () => {
    const a = fake(); await createDb({ pool: a.pool }).ensureSchema(); assert.strictEqual(a.log.length, 0);
    const b = fake(); await createDb({ pool: b.pool, schema: 'client_7' }).ensureSchema(); assert.strictEqual(b.log[0][0], 'CREATE SCHEMA IF NOT EXISTS "client_7"');
  });
  await T('resyncSequences : une requête setval par table à identifiant', async () => {
    const f = fake(), pool = { ...f.pool, query: async (t, v) => { f.log.push([t, v]); return /information_schema/.test(t) ? { rows: [{ table_name: 'students' }, { table_name: 'parents' }], rowCount: 2 } : { rows: [], rowCount: 0 }; } };
    assert.strictEqual(await createDb({ pool }).resyncSequences(), 2); assert.strictEqual(f.log.filter((l) => /setval/.test(l[0])).length, 2); assert.ok(/MAX\(id\) FROM "parents"/.test(f.log[2][0]));
  });
  await T('health : vrai si la base répond, faux sinon', async () => {
    assert.strictEqual(await createDb({ pool: fake().pool }).health(), true);
    assert.strictEqual(await createDb({ pool: { query: async () => { throw new Error('down'); } } }).health(), false);
  });
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();
