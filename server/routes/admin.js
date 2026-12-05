const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors');
const{hashPassword}=require('../services/auth'),{can}=require('../middleware/auth');
const pwOk=p=>typeof p==='string'&&p.length>=8;
r.get('/users',can('users.manage'),async(req,res)=>res.json(await db.all('SELECT u.id,u.username,u.full_name,u.email,u.active,r.name role,u.parent_id,u.teacher_id FROM users u JOIN roles r ON r.id=u.role_id ORDER BY u.username')));
r.post('/users',can('users.manage'),require('../middleware/quota').enforceQuota('users'),async(req,res)=>{const b=req.body||{};if(!b.username||!b.full_name||!pwOk(b.password))throw bad('Identifiant, nom et mot de passe (8 caractères min.) requis');
 if(!await db.get('SELECT 1 AS x FROM roles WHERE id=?',b.role_id))throw bad('Rôle inconnu');
 const id=await db.tx(async t=>{const n=await t.insert('INSERT INTO users(username,password_hash,full_name,email,role_id,parent_id,teacher_id) VALUES(?,?,?,?,?,?,?)',b.username,hashPassword(b.password),b.full_name,b.email??null,b.role_id,b.parent_id??null,b.teacher_id??null);await audit(t,req,'création','users',n,null,{username:b.username,role_id:b.role_id});return n;});res.status(201).json({id});});
r.put('/users/:id',can('users.manage'),async(req,res)=>{const o=await db.get('SELECT * FROM users WHERE id=?',req.params.id);if(!o)throw bad('Utilisateur introuvable');
 const b=req.body||{};if(+req.params.id===req.user.id&&String(b.active)==='0')throw bad('Vous ne pouvez pas désactiver votre propre compte');
 await db.tx(async t=>{await t.run('UPDATE users SET full_name=?,email=?,role_id=?,active=?,parent_id=?,teacher_id=? WHERE id=?',b.full_name??o.full_name,b.email??o.email,b.role_id??o.role_id,b.active??o.active,b.parent_id??o.parent_id,b.teacher_id??o.teacher_id,o.id);
 await audit(t,req,'modification','users',o.id,{role_id:o.role_id,active:o.active},{role_id:b.role_id??o.role_id,active:b.active??o.active});});res.json({ok:true});});
r.put('/users/:id/password',can('users.manage'),async(req,res)=>{if(!pwOk(req.body?.password))throw bad('Mot de passe : 8 caractères minimum');
 await db.tx(async t=>{const u=await t.run('UPDATE users SET password_hash=? WHERE id=?',hashPassword(req.body.password),req.params.id);if(!u.changes)throw bad('Utilisateur introuvable');await audit(t,req,'changement de mot de passe','users',+req.params.id);});res.json({ok:true});});
r.get('/roles',can('users.manage'),async(req,res)=>{const rows=await db.all('SELECT r.id,r.name,string_agg(p.code,\',\' ORDER BY p.code) perms FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id LEFT JOIN permissions p ON p.id=rp.permission_id GROUP BY r.id ORDER BY r.id');res.json(rows.map(x=>({...x,perms:x.perms?x.perms.split(','):[]})));});
// Applique un jeu de permissions à un profil (dans la transaction fournie).
const applyPerms=async(t,role,codes,req,action)=>{const old=(await t.all('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=?',role.id)).map(x=>x.code);
 await t.run('DELETE FROM role_permissions WHERE role_id=?',role.id);for(const c of codes){const p=await t.get('SELECT id FROM permissions WHERE code=?',c);if(!p)throw bad('Permission inconnue : '+c);await t.run('INSERT INTO role_permissions(role_id,permission_id) VALUES(?,?)',role.id,p.id);}
 await audit(t,req,action,'roles',role.id,old,codes);};
const now=()=>new Date().toISOString().replace('T',' ').slice(0,19);
// A16 : un ÉLARGISSEMENT de droits exige l'approbation d'un autre utilisateur ayant users.manage ; une réduction s'applique tout de suite.
// S'il n'existe aucun autre utilisateur actif ayant ce droit, la modification s'applique et le journal le signale (« sans second validateur »).
r.put('/roles/:id/permissions',can('users.manage'),async(req,res)=>{const codes=req.body?.permissions;if(!Array.isArray(codes))throw bad('Liste de permissions requise');
 const role=await db.get('SELECT * FROM roles WHERE id=?',req.params.id);if(!role)throw bad('Rôle inconnu');if(role.name==='administrateur')throw bad("Les permissions de l'administrateur ne sont pas modifiables");
 const uniq=[...new Set(codes)],old=new Set((await db.all('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=?',role.id)).map(x=>x.code)),added=uniq.filter(c=>!old.has(c));
 for(const c of uniq)if(!await db.get('SELECT 1 AS x FROM permissions WHERE code=?',c))throw bad('Permission inconnue : '+c);
 if(!added.length){await db.tx(t=>applyPerms(t,role,uniq,req,'changement de permission'));return res.json({ok:true,applied:true});}
 const others=(await db.get("SELECT COUNT(*) n FROM users u JOIN role_permissions rp ON rp.role_id=u.role_id JOIN permissions p ON p.id=rp.permission_id WHERE p.code='users.manage' AND u.active=1 AND u.id<>?",req.user.id)).n;
 if(!others){await db.tx(t=>applyPerms(t,role,uniq,req,'changement de permission (sans second validateur)'));return res.json({ok:true,applied:true,second_validator:false});}
 const id=await db.tx(async t=>{const i=await t.insert('INSERT INTO permission_changes(role_id,permissions,added,requested_by,requested_at) VALUES(?,?,?,?,?)',role.id,JSON.stringify(uniq),JSON.stringify(added),req.user.id,now());await audit(t,req,'demande d\'élargissement de droits','roles',role.id,null,added);return i;});
 res.status(202).json({ok:true,applied:false,pending_id:id,added});});
r.get('/role-changes',can('users.manage'),async(req,res)=>res.json((await db.all("SELECT c.*,r.name role,u.username requested_by_name FROM permission_changes c JOIN roles r ON r.id=c.role_id JOIN users u ON u.id=c.requested_by ORDER BY c.id DESC LIMIT 100")).map(x=>({...x,permissions:JSON.parse(x.permissions),added:JSON.parse(x.added)}))));
const decide=ok=>async(req,res)=>{const c=await db.get('SELECT * FROM permission_changes WHERE id=?',req.params.id);if(!c)throw bad('Demande introuvable');if(c.status!=='en_attente')throw bad('Demande déjà traitée');
 if(c.requested_by===req.user.id)throw Object.assign(new Error('Le demandeur ne peut pas valider sa propre demande'),{status:403});
 await db.tx(async t=>{if(ok)await applyPerms(t,await t.get('SELECT * FROM roles WHERE id=?',c.role_id),JSON.parse(c.permissions),req,'élargissement de droits approuvé');else await audit(t,req,'élargissement de droits refusé','roles',c.role_id,null,JSON.parse(c.added));
 await t.run('UPDATE permission_changes SET status=?,decided_by=?,decided_at=? WHERE id=?',ok?'approuve':'refuse',req.user.id,now(),c.id);});res.json({ok:true,status:ok?'approuve':'refuse'});};
r.post('/role-changes/:id/approve',can('users.manage'),decide(true));
r.post('/role-changes/:id/reject',can('users.manage'),decide(false));
// Journal d'audit : lecture seule.
const parse=v=>{if(v==null)return null;try{return JSON.parse(v);}catch{return v;}};
const LBL={students:'SELECT last_name||\' \'||first_name||\' (\'||matricule||\')\' x FROM students WHERE id=?',teachers:'SELECT last_name||\' \'||first_name x FROM teachers WHERE id=?',parents:'SELECT last_name||\' \'||first_name x FROM parents WHERE id=?',classes:'SELECT name x FROM classes WHERE id=?',users:'SELECT username x FROM users WHERE id=?',subjects:'SELECT name x FROM subjects WHERE id=?',payments:'SELECT number x FROM receipts WHERE payment_id=?',enrollments:'SELECT last_name||\' \'||first_name x FROM students WHERE id=?',report_cards:'SELECT last_name||\' \'||first_name x FROM students WHERE id=?',attendance:'SELECT last_name||\' \'||first_name x FROM students WHERE id=?',roles:'SELECT name x FROM roles WHERE id=?',grades:'SELECT s.last_name||\' \'||s.first_name x FROM grades g JOIN students s ON s.id=g.student_id WHERE g.id=?'};
const label=async(m,id)=>{if(id==null||!LBL[m])return null;try{return(await db.get(LBL[m],id))?.x??null;}catch{return null;}};
const where=q=>{const p=[];let w='WHERE 1=1';for(const k of['module','action'])if(q[k]){w+=` AND a.${k}=?`;p.push(String(q[k]));}
 if(q.user_id){if(!/^\d+$/.test(q.user_id))throw bad('Utilisateur invalide');w+=' AND a.user_id=?';p.push(+q.user_id);}
 for(const[k,op]of[['from','>='],['to','<=']])if(q[k]){if(!/^\d{4}-\d{2}-\d{2}$/.test(q[k]))throw bad(`Date « ${k} » invalide`);w+=` AND a.created_at::date${op}?::date`;p.push(q[k]);}
 if(q.q){const s=`%${String(q.q).toLowerCase()}%`;w+=" AND lower(a.action||' '||a.module||' '||COALESCE(a.old_value,'')||' '||COALESCE(a.new_value,'')||' '||COALESCE(u.username,'')) LIKE ?";p.push(s);}return{w,p};};
r.get('/audit/meta',can('audit.read'),async(req,res)=>res.json({modules:(await db.all('SELECT DISTINCT module x FROM audit_logs ORDER BY x')).map(x=>x.x),actions:(await db.all('SELECT DISTINCT action x FROM audit_logs ORDER BY x')).map(x=>x.x),users:await db.all('SELECT id,username FROM users ORDER BY username')}));
r.get('/audit',can('audit.read'),async(req,res)=>{const page=Math.max(1,+req.query.page||1),size=Math.min(100,+req.query.size||30),{w,p}=where(req.query);const base=`FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ${w}`;
 const raw=await db.all(`SELECT a.*,u.username,u.full_name ${base} ORDER BY a.id DESC LIMIT ? OFFSET ?`,...p,size,(page-1)*size);const rows=await Promise.all(raw.map(async x=>({...x,old_value:parse(x.old_value),new_value:parse(x.new_value),entity_label:await label(x.module,x.entity_id)})));
 res.json({page,size,total:(await db.get(`SELECT COUNT(*) n ${base}`,...p)).n,rows});});
r.get('/audit/:id',can('audit.read'),async(req,res)=>{const x=await db.get('SELECT a.*,u.username,u.full_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.id=?',req.params.id);if(!x)return res.status(404).json({error:'Entrée introuvable'});
 res.json({...x,old_value:parse(x.old_value),new_value:parse(x.new_value),entity_label:await label(x.module,x.entity_id)});});
module.exports=r;
