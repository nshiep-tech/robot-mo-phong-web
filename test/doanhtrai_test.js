// Bản đồ doanh trại 40 × 40 m: 22 lệnh tìm đồ/vào khu từ cổng chính (1 robot, định vị UWB/GPS)
const C=require('../web/core.js'),H=require('../web/house.js');
const brain=new C.MLPBrain(require('../web/brains/hoc_thang_300k.json'));
H.use('doanhtrai');
for(const cmd of (process.argv[2]||'tìm tủ lạnh|tới xe tăng|tới trực thăng|tới máy bay|vào tháp điều khiển|tới giá súng 2|vào trạm y tế|tới màn hình tác chiến|tới xe tải quân sự|tới hòm đạn|tới tháp canh 2|tới xe thiết giáp|tới giường tầng 2|tới cột cờ|tới xe nhiên liệu|tới bàn chỉ huy|tới ụ bao cát|tới xà đơn|tới bàn trực gác|vào khu hàng không|tới tháp canh 1|vào kho quân khí').split('|')){
 const sc=H.buildScenario(H.START,{},[]);const sim=new C.Sim();sim.load(sc,{seed:1,randomize:true,endOnGoal:false,maxSteps:1e9,bump:true});
 const nav=new H.Navigator(); const msgs=[]; nav.onSay=(m)=>msgs.push(m); const t0=Date.now();
 nav.command(cmd,sim); let i=0;for(;i<40000&&nav.busy;i++){sim.step(nav.act(sim,o=>brain.act(o)));}
 console.log(cmd,'→',nav.phase,(i/10).toFixed(0)+'s sim', (Date.now()-t0)+'ms', 'pos',sim.x.toFixed(1),sim.y.toFixed(1), 'va',sim.bumps||0);
 if(nav.phase!=='xong') console.log('  ',(nav.log||[]).slice(-4).map(x=>x.msg||x).join(' | ').replace(/<[^>]+>/g,''));
}
