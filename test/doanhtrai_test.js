// Bản đồ doanh trại 160 × 100 m: 20 lệnh tìm đồ/vào khu từ cổng chính (1 robot, định vị UWB/GPS)
const C=require('../web/core.js'),H=require('../web/house.js');
const brain=new C.MLPBrain(require('../web/brains/hoc_thang_300k.json'));
H.use('doanhtrai');
for(const cmd of (process.argv[2]||'tìm tủ lạnh|vào nhà chỉ huy|đi tới xe tải|vào sân bóng|tới cột cờ|tìm giường tầng b|tới bể nước|vào kho quân trang|tới xe tải đỗ|vào trạm y tế|tới giá quân trang 2|tới bàn ăn 2|tới xe ô tô 2|vào cổng sau|vào hội trường|tìm tủ thuốc|vào doanh trại c|vào xưởng sửa chữa|tới xà đơn|vào nhà gác').split('|')){
 const sc=H.buildScenario(H.START,{},[]);const sim=new C.Sim();sim.load(sc,{seed:1,randomize:true,endOnGoal:false,maxSteps:1e9,bump:true});
 const nav=new H.Navigator(); const msgs=[]; nav.onSay=(m)=>msgs.push(m); const t0=Date.now();
 nav.command(cmd,sim); let i=0;for(;i<40000&&nav.busy;i++){sim.step(nav.act(sim,o=>brain.act(o)));}
 console.log(cmd,'→',nav.phase,(i/10).toFixed(0)+'s sim', (Date.now()-t0)+'ms', 'pos',sim.x.toFixed(1),sim.y.toFixed(1), 'va',sim.bumps||0);
 if(nav.phase!=='xong') console.log('  ',(nav.log||[]).slice(-4).map(x=>x.msg||x).join(' | ').replace(/<[^>]+>/g,''));
}
