// Sự cố chen ngang khi đang cảnh giới: R2 hỏng sóng (60 s) → tiếp quản → sửa (150 s) → trả vùng; R3 chết (200 s)
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
for (const map of ["nha5", "benhvien"]) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map]);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); sw.guardStart(null, 20);
  for (let i = 0; i < 4000; i++) {
    if (i === 600) sw.cutRadio(1); if (i === 1500) sw.repair(1); if (i === 2000) sw.fail(2);
    sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); sw.watch(); }
    for (const r of sw.robots) r.sim.step(!r.failed && r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
  }
  console.log(`== ${map}: ` + sw.events.map(e => `${e.t.toFixed(0)}s ${e.msg}`).filter(m => /📵|🔧|💥|tiếp quản|nhận lại|dàn ra|quay lại|⚠/.test(m)).join("\n   "));
  const last = {}; for (const [q, m] of Object.entries(sw.env.rooms)) last[q] = Math.round(sw.t - m.t);
  console.log("   quét", sw.mission.scans, "lần; khu quét gần nhất cách đây (s):", JSON.stringify(last));
}
