const C=require('../web/core.js');const fs=require('fs');
for(const id of ['ban2_phat_lui','hoc_thang_300k']){const B=new C.MLPBrain(JSON.parse(fs.readFileSync(__dirname+'/../web/brains/'+id+'.json')));
 for(const u of [0,1]){const row=[];for(let lv=1;lv<=5;lv++){const f=u?C.makeUnstuck(o=>B.act(o)):o=>B.act(o);const r=C.benchmark(f,lv,60);row.push(`c${lv}: ${r.dich}/${r.vacham}/${r.hetgio}`)}console.log(id,u?'GỠ KẸT':'gốc   ',row.join(' | '))}}
