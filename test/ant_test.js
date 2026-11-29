// So sánh 2 cách tổ chức bầy khi khám phá: TRẠM chia việc  vs  KIẾN tự chia bằng "mùi"
// 3 tình huống: bình thường · 1 robot hỏng (còn sóng) · 1 robot hỏng + mất sóng toàn bộ
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const MAPS = process.argv[2] ? [process.argv[2]] : ["nha5", "kho", "benhvien", "toanha"], N = 4, TMAX = 600;
const SCEN = [["Bình thường", false, false], ["Hỏng 1 robot", true, false], ["Hỏng 1 robot + mất sóng", true, true]];
function run(map, mode, failOn, jam) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, N).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh();
  sw.missionStart(mode, false, true); if (jam) sw.radioOn = false;
  // robot hỏng: robot được giao nhiều phòng nhất (trạm) / R2 (kiến), sau 15 s
  const victim = 1;
  let failT = null;
  for (let i = 0; i < TMAX * 10; i++) {
    // robot hỏng sau 15 s, ở chỗ không chắn khung cửa (hỏng giữa cửa thì cách nào cũng tắc – xem ghi chú)
    if (failOn && i >= 150 && !sw.robots[victim].failed) { const v = sw.robots[victim].sim; if (H.DOORS.every(d => Math.hypot(v.x - d.x, v.y - d.y) > 1.2)) { sw.fail(victim); failT = i / 10; } }
    sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); }
    for (const r of sw.robots) r.sim.step(!r.failed && r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
    if (sw.mission.tDone != null) break;
  }
  const n = Object.keys(H.ROOMS).length, got = Object.keys(sw.env.rooms).length;
  return { t: sw.mission.tDone, got, n, dup: sw.mission.dup };
}
for (const map of MAPS) {
  console.log(`\n== ${H.MAPS[map].name} – ${N} robot ==`);
  for (const [name, f, j] of SCEN) {
    const A = run(map, "tram", f, j), B = run(map, "kien", f, j);
    const fmt = x => x.t != null ? `${x.t.toFixed(0)} s` : `CHƯA XONG (${x.got}/${x.n} khu sau ${TMAX} s)`;
    console.log(`  ${name.padEnd(26)} trạm: ${fmt(A).padEnd(30)} kiến: ${fmt(B).padEnd(30)} quét trùng: trạm ${A.dup}, kiến ${B.dup}`);
  }
}
