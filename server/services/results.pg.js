const db=require('../../database/pg'),{memo}=require('./cache');
const r2=x=>x==null?null:Math.round(x*100)/100;
exports.nPeriods=async classId=>(await db.get('SELECT y.period_mode AS m FROM classes c JOIN school_years y ON y.id=c.school_year_id WHERE c.id=?',classId))?.m==='semestre'?2:3;
exports.classResults=(classId,period=null)=>memo('acad',`cr|${classId}|${period}`,()=>computeClass(classId,period));
const G=require('./grading');
// Configuration de calcul de l'établissement (settings.grading.config) ; valeurs par défaut = ancien comportement.
exports.config=async()=>{const r=await db.get("SELECT value FROM settings WHERE key='grading.config'");try{return G.normalize(r?JSON.parse(r.value):{});}catch{return G.normalize({});}};
const computeClass=async(classId,period)=>{const C=await exports.config(),V=C.only_validated?" AND a.status='validée'":'';
 const subjects=await db.all('SELECT s.id,s.name,COALESCE((SELECT MAX(coefficient) FROM class_subjects WHERE class_id=? AND subject_id=s.id),s.coefficient) AS coef FROM subjects s WHERE s.id IN (SELECT subject_id FROM class_subjects WHERE class_id=? UNION SELECT subject_id FROM assessments WHERE class_id=?) ORDER BY s.name',classId,classId,classId);
 const students=await db.all('SELECT s.id,s.matricule,s.last_name,s.first_name FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=? AND e.active=1 ORDER BY s.last_name,s.first_name',classId);
 const P=period?[classId,period]:[classId],rows=await db.all(`SELECT g.student_id,a.subject_id,g.score,a.scale,a.coefficient FROM grades g JOIN assessments a ON a.id=g.assessment_id WHERE a.class_id=? ${period?'AND a.period=?':''}${V}`,...P);
 const assessed=(await db.all(`SELECT DISTINCT a.subject_id FROM assessments a WHERE a.class_id=? ${period?'AND a.period=?':''}${V}`,...P)).map(x=>x.subject_id);
 return G.computeClass({subjects,students,rows,assessed},C);};
exports.studentResults=async(studentId,period=null)=>{
 const e=await db.get('SELECT class_id FROM enrollments WHERE student_id=? AND active=1',studentId);if(!e)return null;
 const n=await exports.nPeriods(e.class_id),periods=[];for(let p=1;p<=n;p++){const c=await exports.classResults(e.class_id,p),m=c.students.find(s=>s.id===studentId);periods.push({period:p,average:m?.average??null,rank:m?.rank??null,ranked:c.stats.ranked,class_average:c.stats.class_average});}
 const target=period||[...periods].reverse().find(p=>p.average!=null)?.period||null;const c=await exports.classResults(e.class_id,target),m=c.students.find(s=>s.id===studentId);
 const subjects=c.subjects.map(sb=>({id:sb.id,subject:sb.name,coefficient:sb.coef,average:m?.subjects[sb.id]??null,class_average:c.subject_stats[sb.id]?.average??null})).filter(x=>x.average!=null);const sorted=[...subjects].sort((a,b)=>b.average-a.average),withAvg=periods.filter(p=>p.average!=null);
 const grades=await db.all('SELECT g.id,g.score,g.observation,a.scale,a.type,a.period,a.date,a.title,a.coefficient,sb.name AS subject FROM grades g JOIN assessments a ON a.id=g.assessment_id JOIN subjects sb ON sb.id=a.subject_id WHERE g.student_id=? AND a.class_id=? ORDER BY a.period,a.date,sb.name',studentId,e.class_id);
 return{class_id:e.class_id,period:target,periods,subjects,rank:m?.rank??null,average:m?.average??null,ranked:c.stats.ranked,class_average:c.stats.class_average,strong:sorted.slice(0,2).filter(x=>x.average>=10),weak:sorted.slice(-2).reverse().filter(x=>x.average<10),progression:withAvg.length>=2?r2(withAvg[withAvg.length-1].average-withAvg[withAvg.length-2].average):null,grades};};
