const audit=require('./audit'),{bad}=require('../middleware/errors');
const uid=req=>req.user?.id??null;
// Inscription / réinscription d'un élève dans une classe (transaction atomique, historisée).
// `x` = `db` (nouvelle transaction) ou `t` (point de sauvegarde : une erreur annule seulement cette inscription, la transaction englobante reste utilisable).
//   const r = await enroll(db, req, { student_id, class_id, … })
// Les lignes de l'élève puis de la classe sont verrouillées (FOR UPDATE, toujours dans cet ordre) : sous PostgreSQL deux requêtes simultanées
// ne peuvent plus dépasser la capacité de la classe ni inscrire le même élève deux fois la même année (les écritures concurrentes PostgreSQL sont protégées par verrouillage).
exports.enroll=(x,req,{student_id,class_id,type='inscription',decision=null,comment=null})=>x.tx(async t=>{
 if(!['inscription','réinscription'].includes(type))throw bad('Type invalide');
 if(decision&&!['passage','redoublement'].includes(decision))throw bad('Décision invalide (passage ou redoublement)');
 const s=await t.get('SELECT * FROM students WHERE id=? FOR UPDATE',student_id),c=await t.get('SELECT * FROM classes WHERE id=? AND archived=0 FOR UPDATE',class_id);
 if(!s)throw bad('Élève introuvable');if(!c)throw bad('Classe introuvable ou archivée');
 if(s.status!=='actif')throw bad(`Élève non actif (statut : ${s.status})`);
 if(await t.get('SELECT 1 AS x FROM enrollments WHERE student_id=? AND school_year_id=? AND active=1',s.id,c.school_year_id))throw bad('Élève déjà inscrit pour cette année scolaire (utiliser le changement de classe)');
 if((await t.get('SELECT COUNT(*) n FROM enrollments WHERE class_id=? AND active=1',c.id)).n>=c.capacity)throw bad(`Classe pleine (${c.name})`);
 const prev=await t.get('SELECT e.id,c.name FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=? AND e.active=1',s.id);
 if(prev)await t.run('UPDATE enrollments SET active=0 WHERE id=?',prev.id);
 await t.run("INSERT INTO enrollments(student_id,class_id,school_year_id,type,decision) VALUES(?,?,?,?,?) ON CONFLICT(student_id,school_year_id,class_id) DO UPDATE SET active=1,type=excluded.type,decision=excluded.decision",s.id,c.id,c.school_year_id,type,decision);
 const mv=decision==='redoublement'?'redoublement':decision==='passage'?'passage en classe supérieure':type;
 await t.run('INSERT INTO student_movements(student_id,type,old_value,new_value,comment,user_id) VALUES(?,?,?,?,?,?)',s.id,mv,prev?.name??null,c.name,comment,uid(req));
 await audit(t,req,mv,'enrollments',s.id,prev?{classe:prev.name}:null,{classe:c.name,annee:c.school_year_id});
 return{student_id:s.id,class:c.name};});
