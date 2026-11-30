// Pin & trạm sạc: 4 robot cảnh giới, pin hao nhanh (x8). Kiểm tra: <10% về sạc; trạm bận thì vẫn làm việc;
// pin nguy hiểm thì xe đang sạc phải nhường; sạc đầy quay lại cảnh giới; không robot nào hết pin giữa đường.
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
function make(map) {
  H.use(map); const sc = H.buildScenario(H.START, {}, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); return sw;
}
const tick = (sw, i) => { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); sw.watch(); } for (const r of sw.robots) r.sim.step(!r.failed && r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); };
for (const map of ["nha5", "benhvien", "kho"]) {
  const sw = make(map); sw.batOn = true; sw.batMul = 3; sw.robots.forEach((r, k) => r.bat = [60, 30, 14, 45][k]);
  const all = []; const say0 = sw.say.bind(sw); sw.say = m => { all.push(m); say0(m); };
  sw.guardStart(null, 20);
  let minWork = 9, chg = 0;
  for (let i = 0; i < 9000; i++) { tick(sw, i);
    if (i === 2500) { const r = sw.robots[3]; if (!r.batMode) sw.setBat(3, sw.batNeed(r) + 0.5); }   // ép R4 xuống sát ngưỡng nguy hiểm giữa chừng
    if (i % 50 === 0) { const w = sw.robots.filter(r => !r.failed && !r.batMode).length; minWork = Math.min(minWork, w); } }
  const ev = all, c = re => ev.filter(m => re.test(m)).length;
  console.log(`${map}: dock (${sw.dock.x.toFixed(1)},${sw.dock.y.toFixed(1)}) · về sạc ${c(/về trạm sạc|về sạc GẤP/)} · cắm sạc ${c(/cắm sạc/)} · đầy ${c(/sạc đầy/)} · chờ trạm (vẫn làm) ${c(/trạm sạc đang có/)} · nhường ${c(/NHƯỜNG|nhường lượt/)} · HẾT PIN ${c(/HẾT PIN/)} · ít nhất ${minWork}/4 robot luôn làm việc`);
  console.log("   pin cuối:", sw.robots.map(r => `${r.name} ${Math.round(r.bat)}%${r.batMode ? "(" + r.batMode + ")" : ""}`).join(" "));
  for (const m of ev.filter(m => /NHƯỜNG|GẤP|HẾT PIN|trạm sạc đang có/.test(m)).slice(0, 4)) console.log("   ·", m);
}

// Tình huống anh Hiệp nêu: R1 đang sạc (60 %), R2 ở xa chỉ còn đúng mức đủ về (≈2 %) → R1 BẮT BUỘC nhường đế, R2 không bị hết pin
for (const map of ["nha5", "kho", "benhvien"]) {
  const sw = make(map); sw.batOn = true; sw.batMul = 3; const all = []; const say0 = sw.say.bind(sw); sw.say = m => { all.push(m); say0(m); };
  let i = 0; const r2 = sw.robots[1]; r2.nav.command("vào " + Object.values(H.ROOMS).slice(-1)[0].name.toLowerCase(), r2.sim);
  for (; i < 6000 && r2.nav.busy; i++) tick(sw, i);                 // R2 đi ra phòng xa nhất
  sw.robots[0].bat = 5; for (; i < 9000 && sw.robots[0].batMode !== "sac"; i++) tick(sw, i);   // R1 về đế, cắm sạc
  sw.setBat(0, 60); const b1 = sw.robots[0].bat; sw.setBat(1, sw.batNeed(r2) + 0.2); const b2 = r2.bat;   // R1 đang sạc 60 %, R2 chỉ còn vừa đủ về
  for (let k = 0; k < 3000 && r2.batMode !== "sac" && !r2.deadBat; k++, i++) tick(sw, i);
  const y = all.find(m => /NHƯỜNG/.test(m));
  console.log(`${map}: R1 đang sạc ${Math.round(b1)} %, R2 còn ${b2.toFixed(1)} % → ${y ? "R1 nhường ✔" : "KHÔNG nhường ✘"} · R2 ${r2.batMode === "sac" ? "đã cắm sạc ✔ (còn " + r2.bat.toFixed(1) + " %)" : r2.deadBat ? "HẾT PIN ✘" : "chưa tới"}`);
}
