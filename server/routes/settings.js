const r=require('../services/router')(),fs=require('fs'),path=require('path'),db=require('../../database/pg'),audit=require('../services/audit'),{bad}=require('../middleware/errors'),{can}=require('../middleware/auth'),B=require('../services/branding-calc');
const UP=process.env.SMP_UPLOADS_DIR||path.join(__dirname,'../../uploads'),SCHOOL=()=>path.join(UP,'school');
const KEYS=['school_name','address','phone','director_name'];
// Corps binaire (image) lu ici plutôt que par express.raw : limite stricte, pas de dépendance au type annoncé (le contenu réel est vérifié ensuite).
const rawBody=(max)=>(req,res,next)=>{if(Buffer.isBuffer(req.body))return Buffer.byteLength(req.body)>max?next(Object.assign(new Error('Fichier trop lourd'),{status:413})):next();
 const parts=[];let n=0,done=false;const fail=e=>{if(!done){done=true;next(e);}};
 req.on('data',c=>{n+=c.length;if(n>max){fail(Object.assign(new Error('Fichier trop lourd'),{status:413}));req.destroy();return;}parts.push(c);});
 req.on('end',()=>{if(!done){done=true;req.body=Buffer.concat(parts);next();}});req.on('error',fail);};
const save=(file,buf)=>{fs.mkdirSync(SCHOOL(),{recursive:true});const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,buf);fs.renameSync(tmp,file);};
const hasLogo=()=>fs.existsSync(path.join(SCHOOL(),'logo.jpg'));
r.get('/',async(req,res)=>{const rows=await db.all('SELECT key,value FROM settings');res.json({...Object.fromEntries(rows.map(x=>[x.key,x.value])),has_logo:hasLogo(),banner:B.readBanner(rows)});});
r.put('/',can('users.manage'),async(req,res)=>{const b=req.body||{};if(b.school_name!==undefined&&!String(b.school_name).trim())throw bad("Le nom de l'établissement est requis");
 await db.tx(async t=>{for(const k of KEYS)if(b[k]!==undefined)await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',k,String(b[k]).slice(0,200));await audit(t,req,'modification','settings',null,null,b);});res.json({ok:true});});
r.put('/logo',can('users.manage'),rawBody(1e6),async(req,res)=>{const b=req.body;
 if(!Buffer.isBuffer(b)||b.length<4||b[0]!==0xff||b[1]!==0xd8)throw bad('Logo : image JPEG (1 Mo max) requise');
 save(path.join(SCHOOL(),'logo.jpg'),b);await audit(db,req,'modification logo','settings');res.json({ok:true});});
r.get('/logo',async(req,res)=>{const f=path.join(SCHOOL(),'logo.jpg');if(!fs.existsSync(f))return res.status(404).json({error:'Aucun logo'});res.setHeader('Content-Type','image/jpeg');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','private, max-age=300');res.send(fs.readFileSync(f));});

// ---- Bannière personnalisable (texte, bouton, assombrissement, image) — réservée à users.manage
r.put('/banner',can('users.manage'),async(req,res)=>{const v=B.cleanBanner(req.body);if(!Object.keys(v).length)throw bad('Aucun réglage fourni');
 await db.tx(async t=>{for(const [k,x] of Object.entries(v))await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','banner_'+k,String(x));await audit(t,req,'modification','banner',null,null,v);});
 res.json(B.readBanner(await db.all("SELECT key,value FROM settings WHERE key LIKE 'banner\\_%'")));});
r.put('/banner-image',can('users.manage'),rawBody(B.MAX_IMAGE),async(req,res)=>{
 const kind=B.detectImage(req.body);if(!kind)throw bad('Image PNG, JPEG ou WebP (2 Mo au plus) requise');
 const v=String(Date.now());
 for(const e of ['jpg','png','webp'])if(e!==kind.ext)try{fs.unlinkSync(path.join(SCHOOL(),'banner.'+e));}catch{/* absent */}
 save(path.join(SCHOOL(),'banner.'+kind.ext),req.body);
 await db.tx(async t=>{for(const [k,x] of [['banner_image_ext',kind.ext],['banner_image_v',v]])await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',k,x);await audit(t,req,'modification image de bannière','banner',null,null,{type:kind.ext,octets:req.body.length});});
 res.json({ok:true,image:{ext:kind.ext,v}});});
r.delete('/banner-image',can('users.manage'),async(req,res)=>{
 for(const e of ['jpg','png','webp'])try{fs.unlinkSync(path.join(SCHOOL(),'banner.'+e));}catch{/* absent */}
 await db.tx(async t=>{await t.run("DELETE FROM settings WHERE key IN('banner_image_ext','banner_image_v')");await audit(t,req,'suppression image de bannière','banner');});res.json({ok:true});});
r.get('/banner-image',async(req,res)=>{const row=await db.get("SELECT value FROM settings WHERE key='banner_image_ext'"),ext=row&&row.value;
 if(!/^(jpg|png|webp)$/.test(ext||''))return res.status(404).json({error:'Aucune image de bannière'});const f=path.join(SCHOOL(),'banner.'+ext);if(!fs.existsSync(f))return res.status(404).json({error:'Aucune image de bannière'});
 res.setHeader('Content-Type',B.MIME[ext]);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','private, max-age=86400');res.send(fs.readFileSync(f));});
module.exports=r;
