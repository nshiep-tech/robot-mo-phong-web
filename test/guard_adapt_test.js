// Cảnh giới CỐ ĐỊNH vs THÍCH NGHI: thông tin cũ nhất / trung bình (giây) khi bình thường và khi có sự cố
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const MAPS = process.argv[2] ? [process.argv[2]] : ["nha5", "kho", "benhvien", "toanha"], T = 420;
const SC = [["Bình thường", []], ["R2 hỏng ở 60 s", [[600, "fail", 1]]], ["R2 hỏng sóng 60 s + R3 chết 150 s", [[600, "radio", 1], [1500, "fail", 2]]]];
function run(map, adapt, ev) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map]);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); sw.guardStart(null, 30, adapt);
  if (!adapt) { const vp = sw.mission.vps; sw.mission.vpT = {}; }
  let mx = 0, avg = 0, n = 0;
  for (let i = 0; i < T * 10; i++) {
    for (const [ti, kind, k] of ev) if (i === ti) kind === "fail" ? sw.fail(k) : sw.cutRadio(k);
    sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); sw.watch(); }
    for (const r of sw.robots) r.sim.step(!r.failed && r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
    if (!adapt) for (const r of sw.robots) if (r.lastPhase === "quet") { /* chế độ cố định: ghi điểm theo phòng */ }
    if (i >= 900 && i % 50 === 0) {
      const M = sw.mission; const age = [...new Map(M.vps.map(v => [v.q, v])).values()].map(v => { const t1 = sw.env.rooms[v.q] && sw.env.rooms[v.q].t; return sw.t - (t1 ?? M.t0); });
      mx = Math.max(mx, ...age); avg += age.reduce((a, b) => a + b, 0) / age.length; n++;
    }
  }
  return { max: mx, avg: avg / n };
}
for (const map of MAPS) {
  console.log(`\n== ${H.MAPS[map].name}`);
  for (const [name, ev] of SC) { const A = run(map, false, ev), B = run(map, true, ev);
    console.log(`  ${name.padEnd(34)} cố định: cũ nhất ${A.max.toFixed(0).padStart(3)} s, TB ${A.avg.toFixed(0).padStart(3)} s | thích nghi: cũ nhất ${B.max.toFixed(0).padStart(3)} s, TB ${B.avg.toFixed(0).padStart(3)} s`); }
}
