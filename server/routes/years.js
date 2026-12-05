const r=require('../services/router')(),db=require('../../database/pg'),{isConstraint}=db,audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can}=require('../middleware/auth');
r.get('/',can('classes.read'),async(req,res)=>res.json(await db.all('SELECT * FROM school_years ORDER BY label DESC')));
r.post('/',can('classes.write'),async(req,res)=>{const{label,start_date,end_date,period_mode='trimestre'}=req.body||{};
 if(!/^\d{4}-\d{4}$/.test(label||''))throw bad('Libellé attendu : AAAA-AAAA');if(!['trimestre','semestre'].includes(period_mode))throw bad('Mode de période invalide');
 if(start_date&&end_date&&start_date>end_date)throw bad('La date de début doit précéder la date de fin');
 try{const id=await db.insert('INSERT INTO school_years(label,start_date,end_date,period_mode) VALUES(?,?,?,?)',label,start_date??null,end_date??null,period_mode);await audit(db,req,'création','school_years',id,null,req.body);res.status(201).json({id});}
 catch(e){if(isConstraint(e))throw bad('Cette année scolaire existe déjà');throw e;}});
r.put('/:id/current',can('classes.write'),async(req,res)=>{if(!await db.get('SELECT 1 AS x FROM school_years WHERE id=?',req.params.id))throw bad('Année introuvable');
 await db.tx(async t=>{await t.run('UPDATE school_years SET is_current=0');await t.run('UPDATE school_years SET is_current=1 WHERE id=?',req.params.id);await audit(t,req,'année en cours','school_years',+req.params.id);});res.json({ok:true});});
module.exports=r;
