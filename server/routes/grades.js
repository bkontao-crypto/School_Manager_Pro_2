const {scopeOf}=require('../services/access');
const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can,canAccessStudent}=require('../middleware/auth'),{classResults,studentResults,nPeriods}=require('../services/results.pg');
const TYPES=['devoir','interrogation','composition','examen','contrôle continu','oral','pratique'];
const deny=()=>Object.assign(new Error('Accès refusé'),{status:403});
const G=require('../services/grading'),NOW="to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')";
const locked=async(cid,p)=>!!(await db.get('SELECT 1 AS x FROM grade_period_locks WHERE class_id=? AND period=?',cid,p));
// Notes modifiables seulement tant que l'évaluation est « ouverte » et que la période de la classe n'est pas verrouillée
const editable=async a=>{if(a.status!=='ouverte')throw bad(`Évaluation ${a.status} : notes verrouillées. Demandez la réouverture à un valideur.`);if(await locked(a.class_id,a.period))throw bad('Période verrouillée pour cette classe');};
// Valideur : accès complet, ou professeur principal de la classe
const mayValidate=async(u,cid)=>scopeOf(u)==='all'||(scopeOf(u)==='teacher'&&!!(await db.get('SELECT 1 AS x FROM classes WHERE id=? AND main_teacher_id=?',cid,u.teacher_id??-1)));
const canTeach=async(u,c,s)=>scopeOf(u)!=='teacher'||!!(await db.get('SELECT 1 FROM class_subjects WHERE class_id=? AND subject_id=? AND teacher_id=?',c,s,u.teacher_id??-1));
const canSeeClass=async(u,c)=>['parent','none','self'].includes(scopeOf(u))?false:scopeOf(u)!=='teacher'||!!(await db.get('SELECT 1 FROM classes WHERE id=? AND main_teacher_id=? UNION SELECT 1 FROM class_subjects WHERE class_id=? AND teacher_id=?',c,u.teacher_id??-1,c,u.teacher_id??-1));
r.get('/assessments',can('grades.read'),async(req,res)=>{const cid=+req.query.class_id;if(!cid)throw bad('class_id requis');if(!await canSeeClass(req.user,cid))throw deny();
 const p=[cid];let w='WHERE a.class_id=?';if(req.query.subject_id){w+=' AND a.subject_id=?';p.push(+req.query.subject_id);}if(req.query.period){w+=' AND a.period=?';p.push(+req.query.period);}
 if(scopeOf(req.user)==='teacher'){w+=' AND a.subject_id IN (SELECT subject_id FROM class_subjects WHERE class_id=a.class_id AND teacher_id=?)';p.push(req.user.teacher_id??-1);}
 res.json(await db.all(`SELECT a.*,sb.name AS subject,(SELECT COUNT(*) FROM grades g WHERE g.assessment_id=a.id) AS grades_count FROM assessments a JOIN subjects sb ON sb.id=a.subject_id ${w} ORDER BY a.period,a.date DESC,a.id DESC`,...p));});
r.post('/assessments',can('grades.write'),async(req,res)=>{const b=req.body||{};const c=await db.get('SELECT * FROM classes WHERE id=? AND archived=0',b.class_id);
 if(!c)throw bad('Classe introuvable');if(!await db.get("SELECT 1 FROM subjects WHERE id=? AND status='actif'",b.subject_id))throw bad('Matière introuvable');
 if(!await canTeach(req.user,c.id,b.subject_id))throw deny();if(!TYPES.includes(b.type))throw bad("Type d'évaluation invalide");
 const n=await nPeriods(c.id);if(!Number.isInteger(+b.period)||+b.period<1||+b.period>n)throw bad(`Période invalide (1 à ${n})`);if(await locked(c.id,+b.period))throw bad('Période verrouillée pour cette classe');
 const scale=b.scale==null||b.scale===''?20:+b.scale,coef=b.coefficient==null||b.coefficient===''?1:+b.coefficient;if(!(scale>0))throw bad('Barème invalide (> 0)');if(!(coef>0))throw bad('Coefficient invalide (> 0)');
 const tid=scopeOf(req.user)==='teacher'?req.user.teacher_id:(b.teacher_id||(await db.get('SELECT teacher_id FROM class_subjects WHERE class_id=? AND subject_id=? LIMIT 1',c.id,b.subject_id))?.teacher_id||null);
 const id=await db.tx(async t=>{const id=await t.insert('INSERT INTO assessments(class_id,subject_id,teacher_id,type,period,date,scale,coefficient,title) VALUES(?,?,?,?,?,?,?,?,?)',c.id,b.subject_id,tid,b.type,+b.period,b.date??null,scale,coef,b.title??null);await audit(t,req,'création','assessments',id,null,{...b,scale,coefficient:coef});return id;});res.status(201).json({id});});
r.get('/assessments/:id',can('grades.read'),async(req,res)=>{const a=await db.get('SELECT a.*,sb.name AS subject,c.name AS class FROM assessments a JOIN subjects sb ON sb.id=a.subject_id JOIN classes c ON c.id=a.class_id WHERE a.id=?',req.params.id);
 if(!a)return res.status(404).json({error:'Évaluation introuvable'});if(!await canTeach(req.user,a.class_id,a.subject_id)||!await canSeeClass(req.user,a.class_id))throw deny();
 a.students=await db.all('SELECT s.id,s.matricule,s.last_name,s.first_name,g.score,g.observation FROM enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN grades g ON g.student_id=s.id AND g.assessment_id=? WHERE e.class_id=? AND e.active=1 ORDER BY s.last_name,s.first_name',a.id,a.class_id);res.json(a);});
r.delete('/assessments/:id',can('grades.write'),async(req,res)=>{const a=await db.get('SELECT * FROM assessments WHERE id=?',req.params.id);if(!a)throw bad('Évaluation introuvable');if(!await canTeach(req.user,a.class_id,a.subject_id))throw deny();await editable(a);
 const n=(await db.get('SELECT COUNT(*) AS n FROM grades WHERE assessment_id=?',a.id)).n;if(n)throw bad(`Impossible de supprimer : ${n} note(s) saisie(s). Videz d'abord les notes.`);
 await db.tx(async t=>{await t.run('DELETE FROM assessments WHERE id=?',a.id);await audit(t,req,'suppression','assessments',a.id,a);});res.json({ok:true});});
r.put('/assessments/:id/grades',can('grades.write'),async(req,res)=>{const a=await db.get('SELECT * FROM assessments WHERE id=?',req.params.id);if(!a)throw bad('Évaluation introuvable');if(!await canTeach(req.user,a.class_id,a.subject_id))throw deny();await editable(a);
 const list=req.body?.grades;if(!Array.isArray(list))throw bad('Liste de notes requise');
 const enrolled=await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1',a.class_id),inClass=new Set(enrolled.map(x=>x.student_id));const errs=[],ops=[];
 for(const g of list){if(!inClass.has(+g.student_id)){errs.push(`Élève ${g.student_id} hors de cette classe`);continue;}if(g.score===''||g.score==null){ops.push({del:true,id:+g.student_id});continue;}const v=Number(g.score);if(!Number.isFinite(v)||v<0){errs.push(`Note invalide pour l'élève ${g.student_id}`);continue;}if(v>a.scale){errs.push(`Note ${v} supérieure au barème (${a.scale}) pour l'élève ${g.student_id}`);continue;}ops.push({id:+g.student_id,v,obs:g.observation??null});}
 if(errs.length)throw bad(errs.slice(0,5).join(' ; '));let changed=0;
 await db.tx(async t=>{for(const o of ops){const old=await t.get('SELECT * FROM grades WHERE assessment_id=? AND student_id=? FOR UPDATE',a.id,o.id);if(o.del){if(old){await t.run('DELETE FROM grades WHERE id=?',old.id);await audit(t,req,'suppression de note','grades',old.id,{student_id:o.id,score:old.score});changed++;}continue;}
 if(old){if(old.score!==o.v||(old.observation??null)!==o.obs){await t.run('UPDATE grades SET score=?,observation=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',o.v,o.obs,old.id);await audit(t,req,'modification de note','grades',old.id,{student_id:o.id,score:old.score},{score:o.v,observation:o.obs});changed++;}}
 else{const id=await t.insert('INSERT INTO grades(assessment_id,student_id,score,observation) VALUES(?,?,?,?)',a.id,o.id,o.v,o.obs);await audit(t,req,'saisie de note','grades',id,null,{student_id:o.id,score:o.v,observation:o.obs});changed++;}}});res.json({ok:true,changed});});
r.get('/class/:id/results',can('grades.read'),async(req,res)=>{const cid=+req.params.id;if(!await canSeeClass(req.user,cid))throw deny();const p=req.query.period&&req.query.period!=='all'?+req.query.period:null;if(p&&(p<1||p>await nPeriods(cid)))throw bad('Période invalide');res.json({period:p,...await classResults(cid,p)});});
r.get('/students/:id/results',can('grades.read'),async(req,res)=>{const sid=+req.params.id;if(!await canAccessStudent(req.user,sid))throw deny();const p=req.query.period?+req.query.period:null;const x=await studentResults(sid,p);res.json(x||{periods:[],subjects:[],grades:[],strong:[],weak:[]});});
// ---- cycle de vie : soumission par l'enseignant, validation, réouverture motivée
const load=async id=>{const a=await db.get('SELECT * FROM assessments WHERE id=?',id);if(!a)throw bad('Évaluation introuvable');return a;};
r.post('/assessments/:id/submit',can('grades.write'),async(req,res)=>{const a=await load(req.params.id);if(!await canTeach(req.user,a.class_id,a.subject_id))throw deny();
 if(a.status!=='ouverte')throw bad('Évaluation déjà soumise ou validée');if(await locked(a.class_id,a.period))throw bad('Période verrouillée pour cette classe');
 if(!(await db.get('SELECT COUNT(*) AS n FROM grades WHERE assessment_id=?',a.id)).n)throw bad('Aucune note saisie : soumission impossible');
 const missing=(await db.get('SELECT COUNT(*) AS n FROM enrollments e WHERE e.class_id=? AND e.active=1 AND NOT EXISTS(SELECT 1 FROM grades g WHERE g.assessment_id=? AND g.student_id=e.student_id)',a.class_id,a.id)).n;
 await db.tx(async t=>{const u=await t.run(`UPDATE assessments SET status='soumise',submitted_by=?,submitted_at=${NOW} WHERE id=? AND status='ouverte'`,req.user.id,a.id);if(!u.changes)throw bad('Évaluation déjà soumise ou validée');await audit(t,req,'soumission','assessments',a.id,{status:'ouverte'},{status:'soumise',élèves_sans_note:missing});});
 res.json({ok:true,missing});});
// Validation : un valideur (droit grades.validate) ou, si la configuration l'autorise, l'enseignant de la matière qui a saisi l'évaluation
r.post('/assessments/:id/validate',async(req,res)=>{const a=await load(req.params.id);
 const byValidator=req.user.perms.has('grades.validate')&&await mayValidate(req.user,a.class_id),bySelf=!byValidator&&req.user.perms.has('grades.write')&&(await require('../services/results.pg').config()).teacher_self_validate&&scopeOf(req.user)==='teacher'&&await canTeach(req.user,a.class_id,a.subject_id);
 if(!byValidator&&!bySelf)throw deny();
 await db.tx(async t=>{const u=await t.run(`UPDATE assessments SET status='validée',validated_by=?,validated_at=${NOW} WHERE id=? AND status='soumise'`,req.user.id,a.id);if(!u.changes)throw bad("Seule une évaluation soumise peut être validée");await audit(t,req,'validation','assessments',a.id,{status:'soumise'},{status:'validée'});});res.json({ok:true});});
r.post('/assessments/:id/reopen',can('grades.validate'),async(req,res)=>{const a=await load(req.params.id);if(!await mayValidate(req.user,a.class_id))throw deny();const reason=String(req.body?.reason??'').trim();if(!reason)throw bad('Motif de réouverture requis');
 if(a.status==='ouverte')throw bad('Évaluation déjà ouverte');if(await locked(a.class_id,a.period))throw bad("Période verrouillée : déverrouillez d'abord la période");
 await db.tx(async t=>{await t.run("UPDATE assessments SET status='ouverte',validated_by=NULL,validated_at=NULL,submitted_by=NULL,submitted_at=NULL,reopen_reason=? WHERE id=?",reason,a.id);await audit(t,req,'réouverture','assessments',a.id,{status:a.status},{status:'ouverte',motif:reason});});res.json({ok:true});});
// ---- verrouillage des périodes d'une classe
r.get('/class/:id/periods',can('grades.read'),async(req,res)=>{const cid=+req.params.id;if(!await canSeeClass(req.user,cid))throw deny();const n=await nPeriods(cid),out=[];
 for(let p=1;p<=n;p++){const c=Object.fromEntries((await db.all('SELECT status,COUNT(*)::int AS n FROM assessments WHERE class_id=? AND period=? GROUP BY status',cid,p)).map(x=>[x.status,x.n]));const l=await db.get('SELECT locked_at FROM grade_period_locks WHERE class_id=? AND period=?',cid,p);
  out.push({period:p,ouverte:c['ouverte']||0,soumise:c['soumise']||0,validée:c['validée']||0,locked:!!l,locked_at:l?.locked_at??null});}res.json(out);});
const per=async req=>{const cid=+req.params.id,p=+req.params.p;if(!await db.get('SELECT 1 AS x FROM classes WHERE id=?',cid))throw bad('Classe introuvable');if(!await mayValidate(req.user,cid))throw deny();const n=await nPeriods(cid);if(!Number.isInteger(p)||p<1||p>n)throw bad(`Période invalide (1 à ${n})`);return{cid,p};};
r.post('/class/:id/periods/:p/lock',can('grades.validate'),async(req,res)=>{const{cid,p}=await per(req);
 const pending=(await db.get("SELECT COUNT(*)::int AS n FROM assessments WHERE class_id=? AND period=? AND status<>'validée'",cid,p)).n;if(pending)throw bad(`Verrouillage impossible : ${pending} évaluation(s) non validée(s) dans cette période`);
 await db.tx(async t=>{const i=await t.run('INSERT INTO grade_period_locks(class_id,period,locked_by) VALUES(?,?,?) ON CONFLICT(class_id,period) DO NOTHING',cid,p,req.user.id);if(!i.changes)throw bad('Période déjà verrouillée');await audit(t,req,'verrouillage période','grade_period_locks',cid,null,{period:p});});res.json({ok:true});});
r.post('/class/:id/periods/:p/unlock',can('grades.validate'),async(req,res)=>{const{cid,p}=await per(req);const reason=String(req.body?.reason??'').trim();if(!reason)throw bad('Motif de déverrouillage requis');
 await db.tx(async t=>{const d=await t.run('DELETE FROM grade_period_locks WHERE class_id=? AND period=?',cid,p);if(!d.changes)throw bad("Période non verrouillée");await audit(t,req,'déverrouillage période','grade_period_locks',cid,{period:p},{motif:reason});});res.json({ok:true});});
// ---- configuration du calcul (moyennes, arrondi, classement, mentions)
r.get('/config',can('grades.read'),async(req,res)=>res.json(await require('../services/results.pg').config()));
r.put('/config',can('grades.validate'),async(req,res)=>{if(scopeOf(req.user)!=='all')throw deny();const C=G.normalize(req.body||{}),old=await require('../services/results.pg').config();
 await db.tx(async t=>{await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','grading.config',JSON.stringify(C));await audit(t,req,'configuration du calcul','settings',0,old,C);});res.json(C);});
module.exports=r;
