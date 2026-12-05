'use strict';
// Sauvegardes natives PostgreSQL : aucun shell, aucun chemin fourni par le client.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const ROOT = path.resolve(process.env.PG_BACKUP_DIR || path.join(__dirname, '../../backups/postgresql'));
const NAME_RE = /^school-manager-\d{8}T\d{6}Z-[a-f0-9]{12}\.dump$/;
const MAX_BYTES = Math.max(1, Number(process.env.PG_BACKUP_MAX_MB || 2048)) * 1024 * 1024;
const TIMEOUT_MS = Math.max(10000, Number(process.env.PG_BACKUP_TIMEOUT_MS || 15 * 60 * 1000));
function ensureDir() { fs.mkdirSync(ROOT, { recursive: true, mode: 0o700 }); try { fs.chmodSync(ROOT, 0o700); } catch {} }
function pgEnv() {
  const env = { ...process.env, PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT || '10' };
  // Ne jamais passer DATABASE_URL en argument de processus (visible dans certains outils système) :
  // convertir ses champs en variables PG standard, dont le mot de passe reste dans l'environnement enfant.
  if (process.env.DATABASE_URL) {
    const u = new URL(process.env.DATABASE_URL);
    env.PGHOST = decodeURIComponent(u.hostname);
    if (u.port) env.PGPORT = u.port;
    if (u.username) env.PGUSER = decodeURIComponent(u.username);
    if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
    if (u.pathname.length > 1) env.PGDATABASE = decodeURIComponent(u.pathname.slice(1));
    if (u.searchParams.has('sslmode')) env.PGSSLMODE = u.searchParams.get('sslmode');
  }
  return env;
}
function connectionArgs() {
  const env = pgEnv(); const a = [];
  for (const [key, flag] of [['PGHOST','--host'],['PGPORT','--port'],['PGUSER','--username'],['PGDATABASE','--dbname']]) if (env[key]) a.push(flag, env[key]);
  if (!env.PGDATABASE) throw new Error('PGDATABASE ou DATABASE_URL doit être configuré');
  return a;
}
function run(bin, args, { timeout = TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env: pgEnv(), shell: false, windowsHide: true, stdio: ['ignore','ignore','pipe'] });
    let stderr = '', settled = false;
    const finish = (err) => { if (settled) return; settled = true; clearTimeout(timer); err ? reject(err) : resolve(); };
    child.stderr.on('data', b => { if (stderr.length < 12000) stderr += b.toString(); });
    child.on('error', e => finish(new Error(`Impossible de lancer ${bin} : ${e.message}`)));
    child.on('close', code => code === 0 ? finish() : finish(new Error(`${bin} a échoué (${code})${stderr.trim() ? ` : ${stderr.trim().slice(-3000)}` : ''}`)));
    const timer = setTimeout(() => { child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 3000).unref(); finish(new Error(`${bin} dépassé le délai autorisé`)); }, timeout);
    timer.unref();
  });
}
function safePath(name) { if (typeof name !== 'string' || !NAME_RE.test(name)) return null; const p = path.resolve(ROOT, name); return p.startsWith(ROOT + path.sep) ? p : null; }
function list() {
  ensureDir();
  return fs.readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isFile() && NAME_RE.test(d.name)).map(d => {
    const p = path.join(ROOT, d.name), s = fs.statSync(p);
    return { id: d.name, size: s.size, created_at: s.mtime.toISOString() };
  }).sort((a,b) => b.created_at.localeCompare(a.created_at));
}
async function create() {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const name = `school-manager-${stamp}-${crypto.randomBytes(6).toString('hex')}.dump`;
  const dest = safePath(name); const tmp = `${dest}.partial`;
  try {
    await run(process.env.PG_DUMP_BIN || 'pg_dump', [...connectionArgs(), '--format=custom', '--no-owner', '--no-privileges', '--file', tmp]);
    const st = fs.statSync(tmp);
    if (st.size < 32) throw new Error('Le fichier produit est trop petit pour être une sauvegarde valide');
    if (st.size > MAX_BYTES) throw new Error(`Sauvegarde trop volumineuse (limite ${Math.floor(MAX_BYTES / 1024 / 1024)} Mo)`);
    fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, dest);
    return { id: name, size: st.size, created_at: fs.statSync(dest).mtime.toISOString() };
  } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch {} throw e; }
}
function get(name) { const p = safePath(name); if (!p || !fs.existsSync(p) || !fs.statSync(p).isFile()) return null; return p; }
async function restore(name, confirmedDatabase) {
  if (process.env.PG_BACKUP_RESTORE_ENABLED !== 'true') throw Object.assign(new Error('La restauration est désactivée. Définir PG_BACKUP_RESTORE_ENABLED=true après validation de la procédure.'), { status: 403 });
  const expected = process.env.PGDATABASE || (process.env.DATABASE_URL ? (() => { try { return new URL(process.env.DATABASE_URL).pathname.replace(/^\//, ''); } catch { return ''; } })() : '');
  if (!expected || confirmedDatabase !== expected) throw Object.assign(new Error('Confirmation invalide : fournir le nom exact de la base cible.'), { status: 400 });
  const p = get(name); if (!p) throw Object.assign(new Error('Sauvegarde introuvable'), { status: 404 });
  // Vérifie le format avant toute opération destructive.
  await run(process.env.PG_RESTORE_BIN || 'pg_restore', ['--list', p]);
  await run(process.env.PG_RESTORE_BIN || 'pg_restore', [...connectionArgs(), '--clean', '--if-exists', '--no-owner', '--no-privileges', '--exit-on-error', p], { timeout: TIMEOUT_MS * 2 });
  return { ok: true, database: expected };
}
module.exports = { list, create, get, restore, NAME_RE };
