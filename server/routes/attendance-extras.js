const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can,canAccessStudent,scopeOf}=require('../middleware/auth'),{deny,canSeeClass,validDate}=require('../services/access'),al=require('../services/attendance-alerts'),alerting=require('../services/attendance-alerting');
const STAT=['présent','absent','retard','absence justifiée'],HM=/^([01]\d|2[0-3]):[0-5]\d$/,today=()=>new Date().toISOString().slice(0,10);
const staff=u=>{if(scopeOf(u)!=='all')throw deny();};
const dow=d=>{const w=new Date(d+'T00:00:00Z').getUTCDay();return w===0?7:w;};
// L'enseignant ne fait l'appel que de ses propres matières (ou de sa classe s'il est titulaire)
const mayCall=async(u,cid,sid)=>{if(scopeOf(u)==='all')return true;if(scopeOf(u)!=='teacher')return false;
 return !!(await db.get('SELECT 1 AS x FROM classes WHERE id=? AND main_teacher_id=? UNION SELECT 1 AS x FROM class_subjects WHERE class_id=? AND subject_id=? AND teacher_id=?',cid,u.teacher_id??-1,cid,sid,u.teacher_id??-1));};
// ---- appel par séance (classe / matière / créneau)
r.get('/session',can('attendance.read'),async(req,res)=>{const cid=+req.query.class_id,sid=+req.query.subject_id,date=req.query.date||today(),st=req.query.start_time;
 if(!await canSeeClass(req.user,cid))throw deny();if(!validDate(date,{future:true}))throw bad('Date invalide (AAAA-MM-JJ)');if(!HM.test(st||''))throw bad('Heure de début invalide (HH:MM)');
 const entry=await db.get('SELECT e.id,e.end_time,e.room FROM timetable_entries e WHERE e.class_id=? AND e.subject_id=? AND e.day=? AND e.start_time=? LIMIT 1',cid,sid,dow(date),st);
 res.json({date,start_time:st,timetable_entry:entry||null,students:await db.all('SELECT s.id,s.matricule,s.last_name,s.first_name,a.status,a.minutes_late,a.reason FROM enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN session_attendance a ON a.student_id=s.id AND a.date=? AND a.start_time=? AND a.class_id=e.class_id WHERE e.class_id=? AND e.active=1 ORDER BY s.last_name,s.first_name',date,st,cid)});});
r.put('/session',can('attendance.write'),async(req,res)=>{const{class_id:cid,subject_id:sid,date,start_time:st,entries}=req.body||{};
 const c=await db.get('SELECT id FROM classes WHERE id=? AND archived=0',cid);if(!c)throw bad('Classe introuvable ou archivée');
 if(!await db.get('SELECT 1 AS x FROM class_subjects WHERE class_id=? AND subject_id=?',cid,sid))throw bad("Cette matière n'est pas enseignée dans cette classe");
 if(!await mayCall(req.user,cid,sid))throw deny();if(!validDate(date))throw bad('Date invalide ou dans le futur');if(!HM.test(st||''))throw bad('Heure de début invalide (HH:MM)');if(!Array.isArray(entries)||!entries.length)throw bad('Liste de présences requise');
 const inClass=new Set((await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1',cid)).map(x=>x.student_id)),errs=[];
 for(const e of entries){if(!inClass.has(+e.student_id))errs.push(`Élève ${e.student_id} hors de cette classe`);else if(!STAT.includes(e.status))errs.push(`Statut invalide (élève ${e.student_id})`);
  else if(e.status==='absence justifiée'&&!e.reason?.trim())errs.push(`Motif requis (élève ${e.student_id})`);else if(e.status==='retard'&&e.minutes_late!=null&&e.minutes_late!==''&&!(Number.isInteger(+e.minutes_late)&&+e.minutes_late>0))errs.push(`Minutes de retard invalides (élève ${e.student_id})`);}
 if(errs.length)throw bad(errs.slice(0,5).join(' ; '));
 const entry=await db.get('SELECT id,end_time FROM timetable_entries WHERE class_id=? AND subject_id=? AND day=? AND start_time=? LIMIT 1',cid,sid,dow(date),st);
 const created=[];let changed=0;
 await db.tx(async t=>{for(const e of entries){const old=await t.get('SELECT * FROM session_attendance WHERE student_id=? AND date=? AND start_time=? FOR UPDATE',e.student_id,date,st);
   if(old&&old.status===e.status&&(old.reason??null)===(e.reason??null)&&(old.minutes_late??null)===(e.minutes_late===''?null:e.minutes_late??null))continue;
   await t.run('INSERT INTO session_attendance(student_id,class_id,subject_id,timetable_entry_id,date,start_time,end_time,status,minutes_late,reason,user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(student_id,date,start_time) DO UPDATE SET class_id=excluded.class_id,subject_id=excluded.subject_id,timetable_entry_id=excluded.timetable_entry_id,end_time=excluded.end_time,status=excluded.status,minutes_late=excluded.minutes_late,reason=excluded.reason,user_id=excluded.user_id',
    e.student_id,cid,sid,entry?.id??null,date,st,entry?.end_time??null,e.status,e.status==='retard'&&e.minutes_late!==''?e.minutes_late??null:null,e.reason??null,req.user.id);
   changed++;await audit(t,req,old?'modification appel séance':'appel séance','session_attendance',+e.student_id,old?{date,start_time:st,status:old.status}:null,{date,start_time:st,status:e.status,subject_id:sid});
   // consolidation : absent à toutes les séances du jour => absence journalière (une saisie journalière existante n'est jamais écrasée)
   const day=(await t.all('SELECT status FROM session_attendance WHERE student_id=? AND date=?',e.student_id,date)).map(x=>x.status);
   if(al.dayStatusFromSessions(day))await t.run("INSERT INTO attendance(student_id,class_id,date,status,user_id) VALUES(?,?,?,'absent',?) ON CONFLICT(student_id,date) DO NOTHING",e.student_id,cid,date,req.user.id);
   created.push(...Array(await alerting.raise(t,e.student_id,date)).fill(e.student_id));}});
 const sent=await dispatch();res.json({ok:true,changed,alerts_created:created.length,alerts_sent:sent});});
// ---- alertes : envoi des alertes en attente ou en échec, état conservé
const dispatch=()=>alerting.dispatch(db);
r.get('/alerts',can('attendance.read'),async(req,res)=>{staff(req.user);const w=[],p=[];if(req.query.status){w.push('a.status=?');p.push(req.query.status);}if(req.query.student_id){w.push('a.student_id=?');p.push(+req.query.student_id);}
 res.json(await db.all(`SELECT a.*,s.last_name,s.first_name,s.matricule FROM attendance_alerts a JOIN students s ON s.id=a.student_id ${w.length?'WHERE '+w.join(' AND '):''} ORDER BY a.id DESC LIMIT 200`,...p));});
r.post('/alerts/dispatch',can('attendance.write'),async(req,res)=>{staff(req.user);res.json({ok:true,sent:await dispatch()});});
// ---- justificatifs d'absence et validation
r.get('/justifications',can('justifications.read'),async(req,res)=>{const w=[],p=[];
 if(req.query.student_id){if(!await canAccessStudent(req.user,+req.query.student_id))throw deny();w.push('j.student_id=?');p.push(+req.query.student_id);}else staff(req.user);
 if(req.query.status){w.push('j.status=?');p.push(req.query.status);}
 res.json(await db.all(`SELECT j.*,s.last_name,s.first_name,s.matricule FROM absence_justifications j JOIN students s ON s.id=j.student_id ${w.length?'WHERE '+w.join(' AND '):''} ORDER BY j.id DESC LIMIT 200`,...p));});
r.post('/justifications',can('justifications.create'),async(req,res)=>{const b=req.body||{};const sid=+b.student_id;if(!await canAccessStudent(req.user,sid))throw deny();
 if(!await db.get('SELECT 1 AS x FROM students WHERE id=?',sid))throw bad('Élève introuvable');if(!validDate(b.from_date,{future:true})||!validDate(b.to_date,{future:true}))throw bad('Dates invalides (AAAA-MM-JJ)');
 if(b.from_date>b.to_date)throw bad('La date de fin précède la date de début');if(Date.parse(b.to_date)-Date.parse(b.from_date)>60*864e5)throw bad('Période trop longue (60 jours maximum)');if(!b.reason?.trim())throw bad('Motif requis');
 const id=await db.tx(async t=>{await t.run("SELECT pg_advisory_xact_lock(hashtext('justifications'))");
  const ex=await t.all("SELECT * FROM absence_justifications WHERE student_id=? AND status IN('en attente','validé')",sid);if(ex.some(x=>al.rangesOverlap(x,b)))throw bad('Un justificatif en attente ou validé couvre déjà tout ou partie de cette période');
  const i=await t.insert('INSERT INTO absence_justifications(student_id,from_date,to_date,reason,document_ref,submitted_by) VALUES(?,?,?,?,?,?)',sid,b.from_date,b.to_date,b.reason.trim(),b.document_ref??null,req.user.id);await audit(t,req,'dépôt justificatif','absence_justifications',i,null,{student_id:sid,from:b.from_date,to:b.to_date});return i;});
 res.status(201).json({id});});
r.post('/justifications/:id/decision',can('justifications.validate'),async(req,res)=>{const{decision,note}=req.body||{};if(!['validé','refusé'].includes(decision))throw bad('Décision invalide (validé ou refusé)');if(decision==='refusé'&&!note?.trim())throw bad('Motif du refus requis');
 const out=await db.tx(async t=>{const j=await t.get('SELECT * FROM absence_justifications WHERE id=? FOR UPDATE',req.params.id);if(!j)throw bad('Justificatif introuvable');if(j.status!=='en attente')throw bad('Justificatif déjà traité');
  if(j.submitted_by===req.user.id)throw bad('Le déposant ne peut pas valider son propre justificatif');
  let days=0,sess=0;
  if(decision==='validé'){days=(await t.run("UPDATE attendance SET status='absence justifiée',reason=? WHERE student_id=? AND date BETWEEN ? AND ? AND status='absent'",j.reason,j.student_id,j.from_date,j.to_date)).changes;
   sess=(await t.run("UPDATE session_attendance SET status='absence justifiée',reason=? WHERE student_id=? AND date BETWEEN ? AND ? AND status='absent'",j.reason,j.student_id,j.from_date,j.to_date)).changes;}
  await t.run("UPDATE absence_justifications SET status=?,decided_by=?,decided_at=to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),decision_note=? WHERE id=?",decision,req.user.id,note??null,j.id);
  await audit(t,req,'décision justificatif','absence_justifications',j.id,{status:j.status},{status:decision,jours:days,séances:sess});return{days,sess};});
 res.json({ok:true,days_updated:out.days,sessions_updated:out.sess});});
module.exports=r;
