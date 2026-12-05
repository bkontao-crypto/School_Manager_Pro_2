// Cache mémoire à invalidation par version : toute écriture (POST/PUT/DELETE réussi) invalide le cache.
// Les calculs « académiques » (notes, inscriptions, classes) ont leur propre version, pour ne pas être recalculés à chaque paiement.
const ver={all:0,acad:0},store=new Map(),ACAD=/^\/api\/(grades|students|enrollments|classes|class-subjects|subjects|teachers|school-years|backups)(\/|$|\?)/;
exports.bump=url=>{ver.all++;if(!url||ACAD.test(url))ver.acad++;if(store.size>800)store.clear();};
exports.memo=(scope,k,fn)=>{const key=require('../../database/pg').schema+'|'+k;const e=store.get(key),v=ver[scope];if(e&&e.v===v&&e.s===scope)return e.val;const val=fn();store.set(key,{v,s:scope,val});
 // fn peut être asynchrone : on mémorise la promesse (appelant : `await memo(...)`) et on l'oublie si elle échoue
 if(val&&typeof val.catch==='function')val.catch(()=>{const c=store.get(key);if(c&&c.val===val)store.delete(key);});return val;};
exports.stats=()=>({...ver,entries:store.size});
