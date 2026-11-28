// Kiểm tra bầy 2–4 xe trong nhà ảo: mỗi xe một lệnh, cùng lúc, bộ não PPO lái
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const CASES = {
  nha3: [["đi tới tủ lạnh", "vào phòng ngủ", "tới sofa", "tới bàn làm việc"], ["tới giường", "tới bồn rửa", "tới kệ sách", "tới tivi"]],
  nha5: [["đi tới tủ lạnh", "vào phòng tắm", "tới giường 2", "tới bàn học"], ["tới lavabo", "tới sofa", "tới bàn ăn", "tới giường"], ["vào phòng ngủ 2", "tới kệ khăn", "tới tủ lạnh", "tới kệ sách"]],
};
let tot = 0, ok = 0, near = 9, bumps = 0;
for (const [map, sets] of Object.entries(CASES)) for (const n of [2, 3, 4]) for (const [si, cmds] of sets.entries()) {
  H.use(map); const sc = H.buildScenario(H.START, null, ["nguoi_khach"]);
  const mk = s => { const sim = new C.Sim(); const c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 7 + si, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; };
  const R = [mk(H.START)].concat(SW.STARTS[map].slice(0, n - 1).map(mk));
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1));
  R.forEach((r, k) => r.nav.command(cmds[k], r.sim));
  for (let step = 0; step < 9000 && R.some(r => r.nav.busy); step++) {
    sw.sync(); sw.coordinate(0.1); if (step % 5 === 0) { sw.mesh(); sw.relay(); }
    for (const r of R) { if (!r.nav.busy) { r.sim.step([0, 0]); continue; } r.sim.step(r.hold ? [0, 0] : r.nav.act(r.sim, o => brain.act(o))); }
    for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) near = Math.min(near, Math.hypot(R[a].sim.x - R[b].sim.x, R[a].sim.y - R[b].sim.y));
  }
  const res = R.map((r, k) => `${r.name}:${r.nav.phase}`); tot += R.length; ok += R.filter(r => r.nav.phase === "xong").length; bumps += R.reduce((a, r) => a + r.sim.bumps, 0);
  console.log(map, n, "xe", res.join(" "), "| chạm", R.map(r => r.sim.bumps).join("/"), "| sự kiện:", sw.events.length);
}
console.log(`TỔNG: ${ok}/${tot} xe hoàn thành; khoảng cách gần nhất giữa 2 xe ${near.toFixed(2)} m; chạm ${bumps} lần`);
