const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can,canAccessStudent}=require('../middleware/auth'),{deny,canSeeClass,validDate}=require('../services/access'),alerting=require('../services/attendance-alerting');
const STAT=['présent','absent','retard','absence justifiée'];
const today=()=>new Date().toISOString().slice(0,10);
const summary=rows=>{const t=rows.length,c=s=>rows.filter(x=>x.status===s).length;return{total:t,present:c('présent'),absent:c('absent'),justified:c('absence justifiée'),late:c('retard'),absences:c('absent')+c('absence justifiée'),rate:t?Math.round(1000*(c('présent')+c('retard'))/t)/10:null};};
r.get('/class/:id',can('attendance.read'),async(req,res)=>{const cid=+req.params.id,date=req.query.date||today();if(!await canSeeClass(req.user,cid))throw deny();if(!validDate(date,{future:true}))throw bad('Date invalide (AAAA-MM-JJ)');
 res.json({date,students:await db.all("SELECT s.id,s.matricule,s.last_name,s.first_name,a.status,a.time,a.reason FROM enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN attendance a ON a.student_id=s.id AND a.date=? WHERE e.class_id=? AND e.active=1 ORDER BY s.last_name,s.first_name",date,cid)});});
r.put('/class/:id',can('attendance.write'),async(req,res)=>{const cid=+req.params.id,{date,entries}=req.body||{};if(!await canSeeClass(req.user,cid))throw deny();
 if(!validDate(date))throw bad('Date invalide ou dans le futur');if(!Array.isArray(entries))throw bad('Liste de présences requise');
 const enrolled=await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1',cid),inClass=new Set(enrolled.map(x=>x.student_id)),errs=[];
 for(const e of entries){if(!inClass.has(+e.student_id))errs.push(`Élève ${e.student_id} hors de cette classe`);else if(!STAT.includes(e.status))errs.push(`Statut invalide pour l'élève ${e.student_id}`);else if(e.status==='absence justifiée'&&!e.reason?.trim())errs.push(`Motif requis pour l'absence justifiée (élève ${e.student_id})`);else if(e.time&&!/^\d{2}:\d{2}$/.test(e.time))errs.push('Heure invalide (HH:MM)');}
 if(errs.length)throw bad(errs.slice(0,5).join(' ; '));let changed=0,created=0;
 await db.tx(async t=>{for(const e of entries){const old=await t.get('SELECT * FROM attendance WHERE student_id=? AND date=? FOR UPDATE',e.student_id,date);
  if(old&&old.status===e.status&&(old.reason??null)===(e.reason??null)&&(old.time??null)===(e.time??null))continue;
  await t.run("INSERT INTO attendance(student_id,class_id,date,time,status,reason,user_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(student_id,date) DO UPDATE SET status=excluded.status,time=excluded.time,reason=excluded.reason,class_id=excluded.class_id,user_id=excluded.user_id",e.student_id,cid,date,e.time??null,e.status,e.reason??null,req.user.id);
  changed++;await audit(t,req,old?'modification de présence':'saisie de présence','attendance',+e.student_id,old?{date,status:old.status}:null,{date,status:e.status});
  created+=await alerting.raise(t,e.student_id,date);}});
 const sent=created?await alerting.dispatch(db):0;res.json({ok:true,changed,alerts_created:created,alerts_sent:sent});});
r.get('/student/:id',can('attendance.read'),async(req,res)=>{const sid=+req.params.id;if(!await canAccessStudent(req.user,sid))throw deny();const p=[sid];let w='WHERE student_id=?';
 if(req.query.from){if(!validDate(req.query.from,{future:true}))throw bad('Date « from » invalide');w+=' AND date>=?';p.push(req.query.from);}if(req.query.to){if(!validDate(req.query.to,{future:true}))throw bad('Date « to » invalide');w+=' AND date<=?';p.push(req.query.to);}
 const rows=await db.all(`SELECT date,time,status,reason FROM attendance ${w} ORDER BY date DESC`,...p);res.json({summary:summary(rows),rows:rows.filter(x=>x.status!=='présent').slice(0,100)});});
r.get('/class/:id/summary',can('attendance.read'),async(req,res)=>{const cid=+req.params.id;if(!await canSeeClass(req.user,cid))throw deny();
 const rows=await db.all("SELECT s.id,s.last_name,s.first_name,a.status FROM enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN attendance a ON a.student_id=s.id WHERE e.class_id=? AND e.active=1 ORDER BY s.last_name,s.first_name",cid);
 const by=new Map();rows.forEach(x=>{if(!by.has(x.id))by.set(x.id,{id:x.id,last_name:x.last_name,first_name:x.first_name,recs:[]});if(x.status)by.get(x.id).recs.push({status:x.status});});
 res.json([...by.values()].map(s=>({id:s.id,last_name:s.last_name,first_name:s.first_name,...summary(s.recs)})));});
module.exports=r;
