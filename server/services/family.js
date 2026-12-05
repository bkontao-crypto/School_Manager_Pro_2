const audit=require('./audit'),{bad}=require('../middleware/errors');
exports.REL=['père','mère','tuteur','autre'];
// `x` = `db` (nouvelle transaction) ou `t` (point de sauvegarde dans la transaction en cours). Appel : await link(db,req,sid,pid,…)
exports.link=(x,req,sid,pid,relation='tuteur',legal=1)=>x.tx(async t=>{
 if(!exports.REL.includes(relation))throw bad('Lien invalide (père, mère, tuteur ou autre)');
 const s=await t.get('SELECT id FROM students WHERE id=?',sid),p=await t.get('SELECT id FROM parents WHERE id=? AND archived=0',pid);
 if(!s)throw bad('Élève introuvable');if(!p)throw bad('Parent introuvable ou archivé');
 if(await t.get('SELECT 1 AS x FROM student_parent WHERE student_id=? AND parent_id=?',sid,pid))throw bad('Ce parent est déjà lié à cet élève');
 if(['père','mère'].includes(relation)&&await t.get('SELECT 1 AS x FROM student_parent WHERE student_id=? AND relation=?',sid,relation))throw bad(`Cet élève a déjà un(e) ${relation} enregistré(e)`);
 await t.run('INSERT INTO student_parent(student_id,parent_id,relation,is_legal_guardian) VALUES(?,?,?,?)',sid,pid,relation,legal?1:0);
 await audit(t,req,'lien parent-enfant','student_parent',sid,null,{parent_id:pid,relation,legal});});
exports.unlink=(x,req,sid,pid)=>x.tx(async t=>{
 const l=await t.get('SELECT * FROM student_parent WHERE student_id=? AND parent_id=?',sid,pid);if(!l)throw bad('Lien introuvable');
 if(l.is_legal_guardian&&!await t.get('SELECT 1 AS x FROM student_parent WHERE student_id=? AND parent_id!=? AND is_legal_guardian=1',sid,pid))throw bad("Impossible : c'est le seul responsable légal de cet élève. Ajoutez-en un autre d'abord.");
 await t.run('DELETE FROM student_parent WHERE student_id=? AND parent_id=?',sid,pid);await audit(t,req,'retrait lien parent-enfant','student_parent',sid,{parent_id:pid,relation:l.relation});});
