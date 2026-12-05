const r=require('../services/router')(),db=require('../../database/pg'),{can}=require('../middleware/auth'),{enroll}=require('../services/enrollment');
r.post('/',can('students.write'),async(req,res)=>res.status(201).json(await enroll(db,req,req.body||{})));
module.exports=r;
