const r=require('../services/router')(),db=require('../../database/pg'),{can}=require('../middleware/auth'),{memo}=require('../services/cache');
const AVG=`SELECT g.student_id,SUM(g.score*1.0/a.scale*20*a.coefficient*s.coefficient)/NULLIF(SUM(a.coefficient*s.coefficient),0) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id JOIN subjects s ON s.id=a.subject_id GROUP BY g.student_id`;
const DROP_SQL=`WITH pp AS (SELECT g.student_id,a.period,AVG(g.score*20.0/a.scale) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id GROUP BY g.student_id,a.period)
 SELECT s.id,s.matricule,s.last_name,s.first_name,ROUND((p1.avg-p2.avg)::numeric,2) decline FROM pp p2 JOIN pp p1 ON p1.student_id=p2.student_id AND p1.period=p2.period-1 JOIN students s ON s.id=p2.student_id
 WHERE p2.period=(SELECT MAX(period) FROM pp WHERE student_id=p2.student_id) AND p1.avg-p2.avg>=2 ORDER BY decline DESC LIMIT 10`;
const FEES=`SELECT student_id,SUM(amount-discount) total FROM tuition_fees GROUP BY student_id`;
const PAID=`SELECT student_id,SUM(amount) paid FROM payments WHERE cancelled=0 GROUP BY student_id`;
r.get('/',can('dashboard.read'),async(req,res)=>{
 const yr=(await db.get('SELECT id FROM school_years WHERE is_current=1'))?.id??-1;
 const act="s.status='actif'";
 const st=await db.get(`SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN sex='M' THEN 1 ELSE 0 END),0) boys,COALESCE(SUM(CASE WHEN sex='F' THEN 1 ELSE 0 END),0) girls,COALESCE(SUM(CASE WHEN registered_at::date>=CURRENT_DATE-INTERVAL '30 days' THEN 1 ELSE 0 END),0) new_students FROM students s WHERE ${act}`);
 const att=await db.get("SELECT COALESCE(SUM(CASE WHEN status IN('présent','retard') THEN 1 ELSE 0 END),0) present,COALESCE(SUM(CASE WHEN status IN('absent','absence justifiée') THEN 1 ELSE 0 END),0) absent,COALESCE(SUM(CASE WHEN status='retard' THEN 1 ELSE 0 END),0) late FROM attendance WHERE date=to_char(CURRENT_DATE,'YYYY-MM-DD')");
 const AC=await memo('acad','dash-academic|'+yr,async()=>({
  av:await db.get(`SELECT AVG(avg) mean,COUNT(*) n,COALESCE(SUM(CASE WHEN avg>=10 THEN 1 ELSE 0 END),0) ok FROM (${AVG}) v WHERE student_id IN (SELECT id FROM students s WHERE ${act})`),
  class_performance:await db.all(`SELECT c.name,ROUND(AVG(v.avg)::numeric,2) avg FROM classes c JOIN enrollments e ON e.class_id=c.id AND e.active=1 JOIN (${AVG}) v ON v.student_id=e.student_id WHERE c.school_year_id=? GROUP BY c.id ORDER BY c.name`,yr),
  subject_performance:await db.all('SELECT s.name,ROUND(AVG(g.score*20.0/a.scale)::numeric,2) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id JOIN subjects s ON s.id=a.subject_id GROUP BY s.id ORDER BY s.name'),
  period_averages:await db.all('SELECT a.period,ROUND(AVG(g.score*20.0/a.scale)::numeric,2) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id GROUP BY a.period ORDER BY a.period'),
  drop:await db.all(DROP_SQL)
 }));
 const av=AC.av;
 const out={stats:{students:+st.total||0,boys:+st.boys||0,girls:+st.girls||0,new_students:+st.new_students||0,
  classes:+((await db.get('SELECT COUNT(*) n FROM classes WHERE archived=0 AND school_year_id=?',yr))?.n||0),teachers:+((await db.get('SELECT COUNT(*) n FROM teachers WHERE archived=0'))?.n||0),parents:+((await db.get('SELECT COUNT(*) n FROM parents WHERE archived=0'))?.n||0),
  present:+att.present||0,absent:+att.absent||0,late:+att.late||0,average:av.mean==null?null:+Number(av.mean).toFixed(2),success_rate:av.n?+(100*av.ok/av.n).toFixed(1):null},
  charts:{
   enrollments:(await db.all("SELECT substring(registered_at,1,7) AS month,COUNT(*) n FROM students GROUP BY month ORDER BY month DESC LIMIT 12")).reverse(),
   class_sizes:await db.all("SELECT c.name,COUNT(e.id) n FROM classes c LEFT JOIN enrollments e ON e.class_id=c.id AND e.active=1 WHERE c.archived=0 AND c.school_year_id=? GROUP BY c.id ORDER BY c.name",yr),
   sex:[{name:'Garçons',n:+st.boys||0},{name:'Filles',n:+st.girls||0}],class_performance:AC.class_performance,subject_performance:AC.subject_performance,period_averages:AC.period_averages,
   absences:(await db.all("SELECT substring(date,1,7) AS month,SUM(CASE WHEN status IN('absent','absence justifiée') THEN 1 ELSE 0 END) absences,SUM(CASE WHEN status='retard' THEN 1 ELSE 0 END) lates FROM attendance GROUP BY month ORDER BY month DESC LIMIT 12")).reverse()},alerts:{}};
 const att30=await db.all("SELECT s.id,s.matricule,s.last_name,s.first_name,COUNT(*) n FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.status='absent' AND a.date::date>=CURRENT_DATE-INTERVAL '30 days' GROUP BY s.id HAVING COUNT(*)>=5 ORDER BY n DESC LIMIT 10");
 const disc=await db.all("SELECT s.id,s.matricule,s.last_name,s.first_name,d.type,d.date FROM discipline d JOIN students s ON s.id=d.student_id WHERE d.type IN('incident','sanction','exclusion temporaire') AND d.date::date>=CURRENT_DATE-INTERVAL '30 days' ORDER BY d.date DESC LIMIT 10");
 Object.assign(out.alerts,{high_absences:att30,discipline:disc,performance_drop:AC.drop});
 if(req.user.perms.has('finance.read')){
  const f=await db.get(`SELECT COALESCE(SUM(t.total),0) total,COALESCE(SUM(p.paid),0) paid,COALESCE(SUM(GREATEST(t.total-COALESCE(p.paid,0),0)),0) debt,COALESCE(SUM(CASE WHEN t.total-COALESCE(p.paid,0)>0 THEN 1 ELSE 0 END),0) debtors FROM (${FEES}) t LEFT JOIN (${PAID}) p ON p.student_id=t.student_id`);
  out.stats.collected=+f.paid;out.stats.remaining=+f.total-+f.paid;out.stats.debt=+f.debt;
  out.charts.payments=(await db.all("SELECT substring(paid_at,1,7) AS month,SUM(amount) total FROM payments WHERE cancelled=0 GROUP BY month ORDER BY month DESC LIMIT 12")).reverse();
  out.charts.finance=[{name:'Encaissé',n:+f.paid},{name:'Restant',n:+f.total-+f.paid}];
  out.alerts.unpaid={count:+f.debtors,top:await db.all(`SELECT s.id,s.matricule,s.last_name,s.first_name,t.total-COALESCE(p.paid,0) remaining FROM students s JOIN (${FEES}) t ON t.student_id=s.id LEFT JOIN (${PAID}) p ON p.student_id=s.id WHERE t.total-COALESCE(p.paid,0)>0 ORDER BY remaining DESC LIMIT 10`)};
  out.alerts.due_soon=await db.all("SELECT s.id,s.last_name,s.first_name,f.label,f.due_date FROM tuition_fees f JOIN students s ON s.id=f.student_id WHERE f.due_date::date BETWEEN CURRENT_DATE AND CURRENT_DATE+INTERVAL '15 days' ORDER BY f.due_date LIMIT 10");
 }
 // Centre de pilotage : indicateurs de direction consolidés (blocs facultatifs selon les droits de lecture du profil)
 out.direction=await require('../services/direction').build({user:req.user,yr,stats:out.stats,charts:out.charts,AC});
 // Analyses intelligentes et assistant IA (si activé par contrat et non désactivé dans les réglages)
 try {
   const features = require('../services/features').resolve(req.tenant?.features || {});
   if (features.ai_assistant) {
     const ai = require('../services/ai-assistant');
     out.ai = await ai.generateInsights({ direction: out.direction, stats: out.stats, user: req.user });
   }
 } catch (e) { /* silencieux si non disponible */ }
 res.json(out);
});
module.exports=r;
