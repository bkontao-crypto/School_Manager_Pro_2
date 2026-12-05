// Harnais pour tester les routes converties SANS Express ni PostgreSQL : un faux module « express » enregistre les routes,
// un faux pool répond aux requêtes ; les gestionnaires, les middlewares réels (can, erreurs, audit, routeur asynchrone) sont exécutés pour de vrai.
const Module = require('module'), path = require('path');
const stub = { raw() { return (req, res, next) => next(); }, Router() {
  const routes = [], r = { routes };
  for (const m of ['get', 'post', 'put', 'patch', 'delete', 'all', 'use']) r[m] = (...a) => { const p = typeof a[0] === 'string' ? a.shift() : '/'; routes.push({ m, p, h: a.flat(Infinity) }); return r; };
  return r;
} };
const orig = Module._load;
Module._load = function (req, ...a) { return req === 'express' ? stub : orig.call(this, req, ...a); };

const pg = require('../../database/pg'), { createDb } = pg, errors = require('../../server/middleware/errors');
const ALL = new Proxy(new Set(), { get: (t, k) => (k === 'has' ? () => true : t[k]) });

// answers : [[regex, (text, values) => résultat | Error]] consultées dans l'ordre ; log : requêtes reçues
exports.setup = (answers) => {
  const log = [];
  const answer = async (text, values) => {
    log.push([text, values]);
    if (/^(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/.test(text)) return { rows: [], rowCount: 0 };
    for (const [re, fn] of answers) if (re.test(text)) { const r = typeof fn === 'function' ? fn(text, values) : fn; if (r instanceof Error) throw r; return r; }
    return { rows: [], rowCount: 0 };
  };
  const client = { query: answer, release() {} };
  pg.use(createDb({ pool: { query: answer, connect: async () => client, end: async () => {} } }));
  return log;
};
exports.pgError = (code, message = 'erreur simulée') => Object.assign(new Error(message), { code });

// Exécute la route (méthode, url relative au routeur) ; renvoie { status, body }
exports.call = (router, method, url, { body, query = {}, user = { id: 1, role: 'administrateur', perms: ALL } } = {}) => new Promise((resolve) => {
  const [pathname] = url.split('?'); let route, params = {};
  for (const r of router.routes) {
    if (r.m !== method && r.m !== 'all') continue;
    const names = [], re = new RegExp('^' + r.p.replace(/:(\w+)/g, (_, n) => (names.push(n), '([^/]+)')) + '/?$'), m = re.exec(pathname);
    if (m) { route = r; names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); break; }
  }
  if (!route) return resolve({ status: 404, body: { error: 'Route introuvable' } });
  const req = { method: method.toUpperCase(), params, query, body, user, ip: '127.0.0.1', headers: {} };
  const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { resolve({ status: this.statusCode, body: b }); return this; }, setHeader() {}, send(b) { resolve({ status: this.statusCode, body: b }); } };
  const fail = (e) => errors.handler(e, req, { status(c) { return { json: (b) => resolve({ status: c, body: b }) }; } }, () => {});
  let i = 0; const next = (e) => { if (e) return fail(e); const h = route.h[i++]; if (!h) return resolve({ status: 404, body: { error: 'fin de chaîne' } }); try { h(req, res, next); } catch (x) { fail(x); } };
  next();
});
exports.restore = () => { Module._load = orig; };
