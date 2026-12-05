// Routeur Express 4 acceptant des gestionnaires `async` : une promesse rejetée est transmise à next(err)
// (donc au gestionnaire d'erreurs commun). Remplace `require('express').Router()` dans les routes converties pour PostgreSQL.
const express = require('express');
const wrap = (f) => (typeof f !== 'function' || f.length >= 4 || f.handle ? f : (req, res, next) => {
  try { const p = f(req, res, next); if (p && typeof p.catch === 'function') p.catch(next); } catch (e) { next(e); }
});
const deep = (a) => (Array.isArray(a) ? a.map(deep) : wrap(a));
module.exports = () => {
  const r = express.Router();
  for (const m of ['get', 'post', 'put', 'patch', 'delete', 'all', 'use']) { const o = r[m].bind(r); r[m] = (...a) => o(...a.map(deep)); }
  return r;
};
module.exports.wrap = wrap;
