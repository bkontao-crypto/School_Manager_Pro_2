// Notification destinée à tous les utilisateurs de ces rôles (PostgreSQL). `x` = `db` ou l'exécuteur `t` d'une transaction.
//   await notifyRoles(t, ['directeur'], 'Titre', 'Corps')
exports.notifyRoles=async(x,roles,title,body)=>{for(const r of roles){const o=await x.get('SELECT id FROM roles WHERE name=?',r);if(o)await x.run('INSERT INTO notifications(role_id,title,body) VALUES(?,?,?)',o.id,title,body??null);}};
