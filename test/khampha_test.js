// Khám phá chung: bầy vào nơi chưa biết, tự vẽ bản đồ – so 1/2/4 xe, có sóng / mất sóng – NGUYỄN SỸ HIỆP, ICTU
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const MAPS = (process.env.MAPS || "nha5,kho,benhvien,toanha").split(","), NS = (process.env.NS || "1,2,4").split(",").map(Number), JAMS = (process.env.JAM || "0,1").split(",").map(Number);
for (const jam of JAMS) for (const map of MAPS) for (const n of NS) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, n).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); sw.radioOn = !jam; sw.kpStart({ han: 600 });
  let i = 0, t80 = null, t95 = null; const t0 = Date.now();
  for (; i < 9000; i++) { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); }
    for (const r of sw.robots) r.sim.step(sw.gridOn && r.gp ? sw.gridAct(r) : r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
    const K = sw.kp; if (K) { if (t80 == null && K.pct >= 80) t80 = i / 10; if (t95 == null && K.pct >= 95) t95 = i / 10; if (K.xong) break; } }
  const K = sw.kp, bump = sw.robots.reduce((a, r) => a + (r.sim.bumps || 0), 0);
  console.log(`${jam ? "MẤT SÓNG" : "có sóng "} ${map.padEnd(8)} ${n} xe | bản đồ ${K.pct.toFixed(0)}% | 80%: ${t80 ?? "–"} s | 95%: ${t95 ?? "–"} s | xong ${K.tXong ? K.tXong.toFixed(0) : "–"} s | riêng: ${sw.robots.map(r => r.name + " " + r.kpPct.toFixed(0) + "%").join(" ")} | ${((Date.now() - t0) / 1000).toFixed(0)}s máy`);
}
