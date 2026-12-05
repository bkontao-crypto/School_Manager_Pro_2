const db=require('../../database/pg');
// Périmètre de données : roles.scope ; repli sur le nom du rôle pour les objets sans scope (tests, anciennes bases).
const scopeOf=exports.scopeOf=u=>u.scope||(u.role==='parent'?'parent':u.role==='enseignant'?'teacher':'all');
exports.deny=()=>Object.assign(new Error('Accès refusé'),{status:403});
// ASYNCHRONE : toujours `await canSeeClass(...)` (sans await, la promesse est « vraie » et l'accès serait accordé à tort)
exports.canSeeClass=async(u,c)=>['parent','none','self'].includes(scopeOf(u))?false:scopeOf(u)!=='teacher'||!!(await db.get('SELECT 1 AS x FROM classes WHERE id=?1 AND main_teacher_id=?2 UNION SELECT 1 AS x FROM class_subjects WHERE class_id=?1 AND teacher_id=?2',c,u.teacher_id??-1));
exports.validDate=(d,{future=false}={})=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||'')||isNaN(new Date(d+'T00:00:00Z')))return false;return future||d<=new Date().toISOString().slice(0,10);};
