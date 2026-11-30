// Cảnh giới: chia vùng, tuần tra, robot hỏng → robot gần nhất tiếp quản; và tìm đồ đã bị xóa → báo + về trạm
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
function make(map, layout) {
  H.use(map); const sc = H.buildScenario(H.START, layout, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); return sw;
}
const tick = (sw, i) => { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); sw.watch(); } for (const r of sw.robots) r.sim.step(!r.failed && r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); };
for (const map of ["nha5", "benhvien", "kho"]) {
  const sw = make(map); sw.guardStart(null, 20);
  const scans = {}; let i = 0;
  for (; i < 3600; i++) { if (i === 900) sw.fail(1); tick(sw, i); }
  const per = {}; for (const r of sw.robots) per[r.name] = 0;
  const ev = sw.events.map(e => e.msg);
  console.log(`${map}: ${ev.filter(m => m.startsWith("🛡") && /tiếp quản/.test(m)).join(" | ") || "KHÔNG CÓ TIẾP QUẢN"}`);
  const last = {}; for (const [q, m] of Object.entries(sw.env.rooms)) last[q] = Math.round(sw.t - m.t);
  console.log(`   số lần quét ${sw.mission.scans}; mỗi khu được quét gần nhất cách đây (s):`, JSON.stringify(last));
}
// tìm đồ đã bị xóa
for (const map of ["nha5", "benhvien"]) {
  const obj = map === "nha5" ? "tu_lanh" : "xe_day", sw = make(map, { [obj]: { removed: true } });
  sw.huntStart(obj, 5, true); let i = 0; for (; i < 9000; i++) { tick(sw, i); if (!sw.mission && !sw.homing && !sw.robots.some(r => r.nav.busy)) break; }
  console.log(`${map} tìm ${obj} đã bị xóa → ${sw.events.map(e => e.msg).find(m => m.startsWith("❓")) || "KHÔNG KẾT THÚC"} (${(i / 10).toFixed(0)} s)`);
}
// 1 robot đi tìm đồ đã bị xóa → tự về trạm
{ const sw = make("nha5", { tu_lanh: { removed: true } }); const r = sw.robots[0]; r.nav.command("đi tới tủ lạnh", r.sim);
  let i = 0, idle = 0; for (; i < 9000; i++) { tick(sw, i); idle = sw.robots.some(r => r.nav.busy) ? 0 : idle + 1; if (idle > 40 && i > 50) break; }
  console.log("R1 tìm tủ lạnh đã bị xóa:", sw.events.map(e => e.msg).filter(m => /↩|⏱|🪤/.test(m)).join(" | "), `| cách trạm ${Math.hypot(r.sim.x - r.home.x, r.sim.y - r.home.y).toFixed(2)} m sau ${(i / 10).toFixed(0)} s`); }
