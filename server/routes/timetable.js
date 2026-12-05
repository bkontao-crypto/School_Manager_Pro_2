const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can,scopeOf}=require('../middleware/auth'),tt=require('../services/timetable');
const CUR="(SELECT id FROM school_years WHERE is_current=1)",HM=/^([01]\d|2[0-3]):[0-5]\d$/;
const LOCK=t=>t.run("SELECT pg_advisory_xact_lock(hashtext('timetable'))");
const chkTimes=(s,e)=>{if(!HM.test(s||'')||!HM.test(e||''))throw bad('Heures invalides (format HH:MM)');if(s>=e)throw bad("L'heure de fin doit suivre l'heure de début");};
const chkDay=d=>{if(!Number.isInteger(+d)||+d<1||+d>7)throw bad('Jour invalide (1 = lundi … 7 = dimanche)');};
const SEL=`SELECT e.*,c.name AS class,s.name AS subject,s.code AS subject_code,t.last_name||' '||t.first_name AS teacher FROM timetable_entries e JOIN classes c ON c.id=e.class_id JOIN subjects s ON s.id=e.subject_id JOIN teachers t ON t.id=e.teacher_id`;
const conflict=(res,conflicts)=>res.status(409).json({error:'Conflit d\'emploi du temps : '+conflicts.map(c=>c.message||c.type).join(' ; '),conflicts});
// ---- grille horaire
r.get('/slots',can('timetable.read'),async(req,res)=>res.json(await db.all('SELECT * FROM time_slots ORDER BY start_time')));
r.put('/slots',can('timetable.update'),async(req,res)=>{const L=req.body?.slots;if(!Array.isArray(L)||!L.length||L.length>20)throw bad('Fournissez 1 à 20 créneaux');
 const S=L.map(x=>({label:String(x.label||'').trim(),start_time:x.start_time,end_time:x.end_time,is_break:x.is_break?1:0}));
 for(const x of S){if(!x.label)throw bad('Libellé de créneau requis');chkTimes(x.start_time,x.end_time);}
 for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++)if(S[i].start_time<S[j].end_time&&S[j].start_time<S[i].end_time)throw bad(`Les créneaux « ${S[i].label} » et « ${S[j].label} » se chevauchent`);
 await db.tx(async t=>{await LOCK(t);await t.run('DELETE FROM time_slots');for(const x of S)await t.run('INSERT INTO time_slots(label,start_time,end_time,is_break) VALUES(?,?,?,?)',x.label,x.start_time,x.end_time,x.is_break);await audit(t,req,'remplacement grille','time_slots',0,null,{slots:S.length});});
 res.json({ok:true,slots:S.length});});
// ---- indisponibilités des enseignants
r.get('/availability/:teacherId',can('timetable.read'),async(req,res)=>res.json(await db.all('SELECT * FROM teacher_unavailability WHERE teacher_id=? ORDER BY day,start_time',req.params.teacherId)));
r.put('/availability/:teacherId',can('timetable.update'),async(req,res)=>{const tid=+req.params.teacherId;if(!await db.get('SELECT 1 AS x FROM teachers WHERE id=? AND archived=0',tid))throw bad('Enseignant introuvable ou archivé');
 const L=req.body?.unavailability;if(!Array.isArray(L)||L.length>60)throw bad('Liste d\'indisponibilités invalide (60 maximum)');
 for(const u of L){chkDay(u.day);chkTimes(u.start_time,u.end_time);}
 await db.tx(async t=>{await LOCK(t);await t.run('DELETE FROM teacher_unavailability WHERE teacher_id=?',tid);for(const u of L)await t.run('INSERT INTO teacher_unavailability(teacher_id,day,start_time,end_time,reason) VALUES(?,?,?,?,?)',tid,+u.day,u.start_time,u.end_time,u.reason??null);await audit(t,req,'indisponibilités','teachers',tid,null,{count:L.length});});
 const ents=await db.all(`SELECT * FROM timetable_entries WHERE teacher_id=? AND school_year_id=${CUR}`,tid);
 const warnings=tt.findConflicts(ents,L.map(u=>({...u,teacher_id:tid,day:+u.day}))).filter(c=>c.type==='indisponibilité');
 res.json({ok:true,count:L.length,warnings:warnings.map(w=>({entry_id:w.a,day:w.day}))});});
// ---- emploi du temps
r.get('/entries',can('timetable.read'),async(req,res)=>{const w=[`e.school_year_id=${req.query.year_id?'?':CUR}`],p=req.query.year_id?[+req.query.year_id]:[];
 for(const k of ['class_id','teacher_id','day'])if(req.query[k]!==undefined){w.push(`e.${k}=?`);p.push(+req.query[k]);}
 if(scopeOf(req.user)==='teacher'){w.push('(e.teacher_id=? OR e.class_id IN (SELECT id FROM classes WHERE main_teacher_id=?))');p.push(req.user.teacher_id??-1,req.user.teacher_id??-1);}
 else if(scopeOf(req.user)!=='all')w.push('1=0');
 res.json(await db.all(`${SEL} WHERE ${w.join(' AND ')} ORDER BY e.day,e.start_time,c.name`,...p));});
const body=async(b,t)=>{chkDay(b.day);chkTimes(b.start_time,b.end_time);
 const c=await t.get('SELECT * FROM classes WHERE id=? AND archived=0',b.class_id);if(!c)throw bad('Classe introuvable ou archivée');
 if(!await t.get('SELECT 1 AS x FROM subjects WHERE id=? AND status=\'actif\'',b.subject_id))throw bad('Matière introuvable ou inactive');
 if(!await t.get('SELECT 1 AS x FROM teachers WHERE id=? AND archived=0',b.teacher_id))throw bad('Enseignant introuvable ou archivé');
 if(!await t.get('SELECT 1 AS x FROM class_subjects WHERE class_id=? AND subject_id=? AND teacher_id=?',b.class_id,b.subject_id,b.teacher_id))throw bad('Cet enseignant n\'est pas affecté à cette matière dans cette classe');
 return{class:c,entry:{class_id:+b.class_id,subject_id:+b.subject_id,teacher_id:+b.teacher_id,day:+b.day,start_time:b.start_time,end_time:b.end_time,room:b.room?.trim()||c.room||null}};};
const check=async(t,entry,year,selfId)=>{const ex=await t.all('SELECT * FROM timetable_entries WHERE school_year_id=? AND day=?',year,entry.day);
 const un=await t.all('SELECT * FROM teacher_unavailability WHERE teacher_id=?',entry.teacher_id);return tt.conflictsFor({...entry,id:selfId},ex,un);};
r.post('/entries',can('timetable.create'),async(req,res)=>{const out=await db.tx(async t=>{await LOCK(t);const{class:c,entry}=await body(req.body||{},t);const cf=await check(t,entry,c.school_year_id);if(cf.length)return{cf};
 const id=await t.insert("INSERT INTO timetable_entries(school_year_id,class_id,subject_id,teacher_id,day,start_time,end_time,room) VALUES(?,?,?,?,?,?,?,?)",c.school_year_id,entry.class_id,entry.subject_id,entry.teacher_id,entry.day,entry.start_time,entry.end_time,entry.room);
 await audit(t,req,'création','timetable_entries',id,null,entry);return{id};});
 if(out.cf)return conflict(res,out.cf);res.status(201).json({id:out.id});});
r.put('/entries/:id',can('timetable.update'),async(req,res)=>{const out=await db.tx(async t=>{await LOCK(t);const o=await t.get('SELECT * FROM timetable_entries WHERE id=?',req.params.id);if(!o)throw bad('Séance introuvable');
 if(o.status==='validé'&&!req.user.perms.has('timetable.validate'))throw Object.assign(new Error('Emploi du temps validé : modification réservée aux validateurs'),{status:403});
 const{class:c,entry}=await body({...o,...(req.body||{})},t);const cf=await check(t,entry,c.school_year_id,o.id);if(cf.length)return{cf};
 await t.run("UPDATE timetable_entries SET class_id=?,subject_id=?,teacher_id=?,day=?,start_time=?,end_time=?,room=?,source='manuel' WHERE id=?",entry.class_id,entry.subject_id,entry.teacher_id,entry.day,entry.start_time,entry.end_time,entry.room,o.id);
 await audit(t,req,'modification','timetable_entries',o.id,o,entry);return{};});
 if(out.cf)return conflict(res,out.cf);res.json({ok:true});});
r.delete('/entries/:id',can('timetable.delete'),async(req,res)=>{const o=await db.get('SELECT * FROM timetable_entries WHERE id=?',req.params.id);if(!o)throw bad('Séance introuvable');
 if(o.status==='validé'&&!req.user.perms.has('timetable.validate'))throw Object.assign(new Error('Emploi du temps validé : suppression réservée aux validateurs'),{status:403});
 await db.tx(async t=>{await t.run('DELETE FROM timetable_entries WHERE id=?',o.id);await audit(t,req,'suppression','timetable_entries',o.id,o,null);});res.json({ok:true});});
r.get('/conflicts',can('timetable.read'),async(req,res)=>{const y=req.query.year_id?+req.query.year_id:(await db.get(`SELECT ${CUR} AS id`)).id;
 const ents=await db.all('SELECT * FROM timetable_entries WHERE school_year_id=?',y),un=await db.all('SELECT * FROM teacher_unavailability');
 const cf=tt.findConflicts(ents,un);res.json({count:cf.length,conflicts:cf});});
// ---- génération automatique (simulation avec dry_run=1)
r.post('/generate',can('timetable.create'),async(req,res)=>{const b=req.body||{},dry=!!(+b.dry_run||b.dry_run===true),days=Array.isArray(b.days)&&b.days.length?b.days.map(Number):[1,2,3,4,5];days.forEach(chkDay);
 const out=await db.tx(async t=>{await LOCK(t);const yr=await t.get(`SELECT ${CUR} AS id`);if(!yr.id)throw bad('Aucune année scolaire en cours');
  const grid=(await t.all('SELECT * FROM time_slots WHERE is_break=0 ORDER BY start_time')).map(s=>({start_time:s.start_time,end_time:s.end_time}));if(!grid.length)throw bad('Définissez d\'abord la grille horaire (créneaux)');
  const dur=grid.map(s=>tt.toMin(s.end_time)-tt.toMin(s.start_time)).sort((x,y)=>x-y),slotMin=dur[Math.floor(dur.length/2)];
  let classes=await t.all('SELECT id,room FROM classes WHERE school_year_id=? AND archived=0',yr.id);
  if(Array.isArray(b.class_ids)&&b.class_ids.length){const ids=new Set(b.class_ids.map(Number));classes=classes.filter(c=>ids.has(c.id));if(classes.length!==ids.size)throw bad('Classe introuvable, archivée ou hors année en cours');}
  if(!classes.length)throw bad('Aucune classe à traiter');
  const target=new Set(classes.map(c=>c.id)),rows=await t.all("SELECT cs.class_id,cs.subject_id,cs.teacher_id,COALESCE(cs.weekly_hours,s.weekly_hours) AS hours,s.name AS subject,c.name AS class FROM class_subjects cs JOIN subjects s ON s.id=cs.subject_id JOIN classes c ON c.id=cs.class_id JOIN teachers t ON t.id=cs.teacher_id WHERE c.school_year_id=? AND c.archived=0 AND t.archived=0 AND s.status='actif'",yr.id);
  const requirements=[],skipped=[];for(const x of rows){if(!target.has(x.class_id))continue;const n=tt.sessionsFor(+x.hours,slotMin);if(n>0)requirements.push({class_id:x.class_id,subject_id:x.subject_id,teacher_id:x.teacher_id,sessions:n,label:`${x.class} — ${x.subject}`});else skipped.push({class_id:x.class_id,subject_id:x.subject_id,reason:'volume horaire hebdomadaire non renseigné'});}
  if(!requirements.length)throw bad('Aucun besoin à planifier : renseignez le volume horaire hebdomadaire des matières ou des affectations');
  const all=await t.all('SELECT * FROM timetable_entries WHERE school_year_id=?',yr.id),replaceable=e=>target.has(e.class_id)&&e.source==='généré'&&e.status==='brouillon';
  const fixed=all.filter(e=>!replaceable(e)),un=await t.all('SELECT * FROM teacher_unavailability');
  const classRoom={};for(const c of classes)if(c.room)classRoom[c.id]=c.room;
  const teacherMax={};for(const x of await t.all('SELECT id,weekly_hours_max FROM teachers WHERE weekly_hours_max IS NOT NULL'))teacherMax[x.id]=tt.sessionsFor(x.weekly_hours_max,slotMin)||0;
  const g=tt.generate({requirements,grid,days,fixed,unavailability:un,classRoom,teacherMax,maxPerDay:+b.max_per_day>0?+b.max_per_day:2,attempts:Math.min(200,+b.attempts||30),seed:+b.seed||1});
  const unplaced=g.unplaced.map(u=>({...u,label:requirements.find(q=>q.class_id===u.class_id&&q.subject_id===u.subject_id&&q.teacher_id===u.teacher_id)?.label}));
  if(!dry){const removed=all.filter(replaceable);for(const e of removed)await t.run('DELETE FROM timetable_entries WHERE id=?',e.id);
   for(const e of g.entries)await t.run("INSERT INTO timetable_entries(school_year_id,class_id,subject_id,teacher_id,day,start_time,end_time,room,source) VALUES(?,?,?,?,?,?,?,?,'généré')",yr.id,e.class_id,e.subject_id,e.teacher_id,e.day,e.start_time,e.end_time,e.room??null);
   await audit(t,req,'génération','timetable_entries',0,{remplacées:removed.length},{placées:g.entries.length,non_placées:unplaced.length});}
  return{dry_run:dry,placed:g.entries.length,unplaced,skipped,attempts:g.attempts,...(dry?{entries:g.entries}:{})};});
 res.json(out);});
// ---- validation : impossible tant qu'un conflit subsiste
r.post('/validate',can('timetable.validate'),async(req,res)=>{const out=await db.tx(async t=>{await LOCK(t);const yr=await t.get(`SELECT ${CUR} AS id`);
  const ents=await t.all('SELECT * FROM timetable_entries WHERE school_year_id=?',yr.id),cf=tt.findConflicts(ents,await t.all('SELECT * FROM teacher_unavailability'));if(cf.length)return{cf};
  const ids=Array.isArray(req.body?.class_ids)&&req.body.class_ids.length?req.body.class_ids.map(Number):null;
  const n=(await t.run(`UPDATE timetable_entries SET status='validé' WHERE school_year_id=? AND status='brouillon'${ids?` AND class_id IN (${ids.map(()=>'?').join(',')})`:''}`,yr.id,...(ids||[]))).changes;
  await audit(t,req,'validation','timetable_entries',0,null,{validées:n});return{n};});
 if(out.cf)return conflict(res,out.cf.map(c=>({...c,message:`conflit ${c.type} (séances ${c.a}${c.b?' et '+c.b:''})`})));res.json({ok:true,validated:out.n});});
module.exports=r;
