// Création (sans doublon) et envoi des alertes d'assiduité. `x` = `db` ou l'exécuteur `t` d'une transaction.
const al=require('./attendance-alerts'),{notifyRoles}=require('./notify');
// Évalue les règles pour un élève à une date ; (élève, règle, période) unique : la même situation ne crée jamais deux alertes.
exports.raise=async(x,studentId,date)=>{const recs=await x.all('SELECT date,status FROM attendance WHERE student_id=? AND date<=? AND date>=?',studentId,date,al.addDays(date,-29));let n=0;
 for(const a of al.evaluate(recs,date)){const ins=await x.run('INSERT INTO attendance_alerts(student_id,rule,period_key,count,message) VALUES(?,?,?,?,?) ON CONFLICT(student_id,rule,period_key) DO NOTHING',studentId,a.rule,a.period_key,a.count,a.message);if(ins.changes)n++;}return n;};
// Envoie les alertes « en attente » ou « échec » ; l'état d'envoi, le nombre d'essais et la dernière erreur sont conservés.
exports.dispatch=async(db)=>{let n=0;for(const a of await db.all("SELECT a.*,s.last_name,s.first_name FROM attendance_alerts a JOIN students s ON s.id=a.student_id WHERE a.status IN('en attente','échec') ORDER BY a.id LIMIT 200")){
 try{await notifyRoles(db,['directeur','surveillant_general','administrateur'],'Alerte assiduité',`${a.last_name} ${a.first_name} : ${a.message}`);await db.run("UPDATE attendance_alerts SET status='envoyée',sent_at=to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),attempts=attempts+1,last_error=NULL WHERE id=?",a.id);n++;}
 catch(e){await db.run("UPDATE attendance_alerts SET status='échec',attempts=attempts+1,last_error=? WHERE id=?",String(e.message||e).slice(0,300),a.id);}}return n;};
