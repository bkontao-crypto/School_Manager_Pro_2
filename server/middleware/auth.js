const db=require('../../database/pg'),{verifyToken}=require('../services/auth');
exports.authenticate=async(req,res,next)=>{try{const t=(req.headers.authorization||'').replace(/^Bearer /,'');const p=process.env.MULTI_TENANT==='1'?(req.tenant?{uid:req.tenant.userId}:null):verifyToken(t);
 if(!p)return res.status(401).json({error:'Authentification requise'});
 const u=await db.get('SELECT u.id,u.username,u.full_name,u.parent_id,u.teacher_id,u.student_id,u.active,r.id role_id,r.name role,r.scope FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?',p.uid);
 if(!u||!u.active)return res.status(401).json({error:'Compte inactif ou introuvable'});
 u.perms=new Set((await db.all('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=?',u.role_id)).map(x=>x.code));
 req.user=u;next();}catch(e){next(e);}};
exports.can=code=>(req,res,next)=>req.user.perms.has(code)?next():res.status(403).json({error:'Accès refusé'});
// Périmètre de données : colonne roles.scope ; repli sur le nom du rôle pour les objets utilisateur sans scope (tests, anciennes bases).
const {scopeOf}=require('../services/access');
exports.scopeOf=scopeOf;
exports.scopeSql=u=>{const sc=scopeOf(u);
 if(sc==='none')return{sql:' AND 1=0',params:[]};
 if(sc==='self')return{sql:' AND s.id=?',params:[u.student_id??-1]};
 if(sc==='parent')return{sql:' AND s.id IN (SELECT student_id FROM student_parent WHERE parent_id=?)',params:[u.parent_id??-1]};
 if(sc==='teacher')return{sql:' AND e.class_id IN (SELECT id FROM classes WHERE main_teacher_id=? UNION SELECT class_id FROM class_subjects WHERE teacher_id=?)',params:[u.teacher_id??-1,u.teacher_id??-1]};
 return{sql:'',params:[]};};
// ASYNCHRONE : toujours `await canAccessStudent(...)`
exports.canAccessStudent=async(u,sid)=>{const sc=scopeOf(u);
 if(sc==='none')return false;

 if(sc==='self')return u.student_id!=null&&+sid===+u.student_id;
 if(sc==='parent')return !!(await db.get('SELECT 1 AS x FROM student_parent WHERE student_id=? AND parent_id=?',sid,u.parent_id??-1));
 if(sc==='teacher')return !!(await db.get('SELECT 1 AS x FROM enrollments e WHERE e.student_id=? AND e.active=1 AND e.class_id IN (SELECT id FROM classes WHERE main_teacher_id=? UNION SELECT class_id FROM class_subjects WHERE teacher_id=?)',sid,u.teacher_id??-1,u.teacher_id??-1));
 return true;};
