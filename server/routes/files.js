// Téléchargement public (sans en-tête d'authentification) d'une pièce jointe via un LIEN SIGNÉ d'une heure délivré aux membres de la conversation.
// Nécessaire pour <img> et <video>, qui ne peuvent pas envoyer de jeton. Le lien est lié à l'établissement, à la pièce et à l'échéance.
const r=require('../services/router')(),db=require('../../database/pg'),rt=require('../services/realtime'),cards=require('../services/cards'),FL=require('../services/files-calc'),A=require('../services/attachments');
const NO=res=>res.status(404).json({error:'Lien invalide ou expiré'});
r.get('/m/:slug/:id',async(req,res)=>{const{slug,id}=req.params,{e,s}=req.query;if(!/^[A-Za-z0-9._-]{1,40}$/.test(slug)||!/^\d{1,12}$/.test(id))return NO(res);
 let a;try{a=await rt.within(slug,async()=>{if(!FL.verifyLink(await cards.secretOf(db),slug,id,e,s))return null;return db.get('SELECT * FROM message_attachments WHERE id=?',id);});}catch{return NO(res);}
 if(!a)return NO(res);let abs;try{abs=A.absPath(a.storage_path);}catch{return NO(res);}
 const enc=encodeURIComponent(a.original_name).replace(/['()]/g,escape),text=/^text\//.test(a.mime);
 res.sendFile(abs,{dotfiles:'allow',headers:{'Content-Type':a.mime+(text?'; charset=utf-8':''),'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'private, max-age=300','Content-Disposition':`${a.kind==='file'?'attachment':'inline'}; filename*=UTF-8''${enc}`}},err=>{if(err&&!res.headersSent)NO(res);});});
module.exports=r;
