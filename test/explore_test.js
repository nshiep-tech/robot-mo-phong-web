// Khám phá nhanh: 1 robot so với 2, 3, 4 robot – thời gian để bản đồ lidar chung phủ 90 % phần đã biết cuối cùng
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js"), L = require("../web/loc.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
for (const map of (process.argv[2] ? [process.argv[2]] : ["nha5", "kho", "toanha", "benhvien"])) {
  const row = [];
  for (const n of [1, 2, 3, 4]) {
    H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
    const R = st.slice(0, n).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
    const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false;
    const M = new L.SharedMap(H.BOUNDS), LS = R.map((r, k) => new L.Localizer(r.sim, k + 1));
    for (const p of sw.explorePlan(false)) R[p.k].nav.command(p.text, R[p.k].sim);
    let t = 0; const hist = [];
    for (; t < 20000 && R.some(r => r.nav.busy); t++) {
      sw.sync(); sw.coordinate(0.1);
      for (const r of R) r.sim.step(r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
      R.forEach((r, k) => LS[k].update(r.sim, { imu: 1, lidar: 1, uwb: 0 }, [], M)); hist.push(M.known);
    }
    const fin = M.known, t90 = hist.findIndex(v => v >= 0.9 * fin);
    row.push(`${n} robot: xong ${(t / 10).toFixed(0)} s, 90% bản đồ sau ${(t90 / 10).toFixed(0)} s (${M.pct}% sân)`);
  }
  console.log(map.padEnd(9), row.join(" | "));
}
