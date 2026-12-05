// Annulation de paiement avec validation hiérarchique : le comptable demande, un valideur (droit finance.cancel) approuve ou refuse.
const r=require('../services/router')(),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can}=require('../middleware/auth'),{notifyRoles}=require('../services/notify');
const NOW="to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')";
r.post('/:id/cancel-request',can('finance.write'),async(req,res)=>{const reason=String(req.body?.reason||'').trim();if(reason.length<3)throw bad("Motif d'annulation requis");if(!/^\d+$/.test(req.params.id))throw bad('Paiement introuvable');
 const id=await db.tx(async t=>{const p=await t.get('SELECT * FROM payments WHERE id=? FOR UPDATE',req.params.id);if(!p)throw bad('Paiement introuvable');if(p.cancelled)throw bad('Paiement déjà annulé');
  if(await t.get("SELECT 1 AS x FROM payment_cancel_requests WHERE payment_id=? AND status='en attente'",p.id))throw bad("Une demande d'annulation est déjà en attente pour ce paiement");
  const i=await t.insert('INSERT INTO payment_cancel_requests(payment_id,amount,reason,requested_by) VALUES(?,?,?,?)',p.id,p.amount,reason,req.user.id);await audit(t,req,"demande d'annulation",'payments',p.id,null,{reason,amount:p.amount});
  await notifyRoles(t,['directeur','administrateur'],"Demande d'annulation de paiement",`Paiement n°${p.id} (${p.amount}) : ${reason}`);return i;});
 res.status(201).json({id});});
r.get('/cancel-requests',can('finance.read'),async(req,res)=>{const w=[],p=[];if(req.query.status){if(!['en attente','approuvée','refusée'].includes(req.query.status))throw bad('Statut invalide');w.push('q.status=?');p.push(req.query.status);}
 res.json(await db.all(`SELECT q.*,r.number AS receipt,s.last_name,s.first_name,s.matricule,u.full_name AS requested_by_name FROM payment_cancel_requests q JOIN payments pm ON pm.id=q.payment_id JOIN receipts r ON r.payment_id=pm.id JOIN students s ON s.id=pm.student_id LEFT JOIN users u ON u.id=q.requested_by ${w.length?'WHERE '+w.join(' AND '):''} ORDER BY q.id DESC LIMIT 200`,...p));});
const decide=async(req,res,approve)=>{const note=String(req.body?.note??'').trim();if(!approve&&!note)throw bad('Motif du refus requis');
 await db.tx(async t=>{const q=await t.get('SELECT * FROM payment_cancel_requests WHERE id=? FOR UPDATE',req.params.rid);if(!q)throw bad('Demande introuvable');if(q.status!=='en attente')throw bad('Demande déjà traitée');if(q.requested_by===req.user.id)throw bad('Le demandeur ne peut pas valider sa propre demande');
  if(approve){const p=await t.get('SELECT * FROM payments WHERE id=? FOR UPDATE',q.payment_id);if(p.cancelled)throw bad('Paiement déjà annulé');
   await t.run('UPDATE payments SET cancelled=1,comment=? WHERE id=?',`ANNULÉ : ${q.reason}`+(p.comment?` (note initiale : ${p.comment})`:''),p.id);await audit(t,req,'annulation de paiement','payments',p.id,{amount:p.amount,cancelled:0},{cancelled:1,reason:q.reason,demande:q.id});}
  await t.run(`UPDATE payment_cancel_requests SET status=?,decided_by=?,decided_at=${NOW},decision_note=? WHERE id=?`,approve?'approuvée':'refusée',req.user.id,note||null,q.id);if(!approve)await audit(t,req,"refus d'annulation",'payments',q.payment_id,null,{motif:note,demande:q.id});});
 res.json({ok:true});};
r.post('/cancel-requests/:rid/approve',can('finance.cancel'),(req,res)=>decide(req,res,true));
r.post('/cancel-requests/:rid/reject',can('finance.cancel'),(req,res)=>decide(req,res,false));
module.exports=r;
