const {isConstraint}=require('../../database/pg');
exports.notFound=(req,res)=>res.status(404).json({error:'Route introuvable'});
// 22P02 / 22003 : valeur de paramètre illisible ou hors limites (ex. /api/students/abc) -> 400 plutôt que 500
exports.handler=(e,req,res,next)=>{const code=e.status||(isConstraint(e)?409:/^(22P02|22003)$/.test(e.code)?400:500);
 res.status(code).json({...(e.status&&typeof e.code==='string'&&/^[a-z_]+$/.test(e.code)?{code:e.code}:{}),error:code===500?'Erreur serveur':code===409&&!e.status?'Cette opération viole une contrainte (doublon ou donnée liée existante)':code===400&&!e.status?'Paramètre invalide':e.message});if(code===500)console.error(e);};
exports.bad=m=>Object.assign(new Error(m),{status:400});
