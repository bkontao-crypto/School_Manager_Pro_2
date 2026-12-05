// Journal d'audit (PostgreSQL). `x` est l'exécuteur à utiliser : `db` hors transaction, `t` dans une transaction,
// pour que le journal et l'opération métier soient validés (ou annulés) ensemble.   await audit(t, req, 'création', 'students', id, null, body)
module.exports = (x, req, action, mod, id, o, n) => x.run('INSERT INTO audit_logs(user_id,action,module,entity_id,old_value,new_value,ip) VALUES(?,?,?,?,?,?,?)', req.user?.id ?? null, action, mod, id ?? null, o ? JSON.stringify(o) : null, n ? JSON.stringify(n) : null, req.ip);
