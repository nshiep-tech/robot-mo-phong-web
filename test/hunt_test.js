// Do thám tìm 1 đồ vật (đã bị dời chỗ) → ai thấy gọi cả bầy tập trung → chờ → về trạm
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const CASES = [["nha5", "giuong2"], ["nha5", "tu_lanh"], ["kho", "pallet_x"], ["benhvien", "xe_day"], ["toanha", "hop_so_cuu"]];
for (const jam of [false, true]) for (const [map, obj] of CASES) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); sw.huntStart(obj, 10, true); sw.radioOn = !jam;
  let i = 0; for (; i < 9000; i++) { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); } for (const r of sw.robots) r.sim.step(sw.gridOn && r.gp ? sw.gridAct(r) : r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); if (!sw.mission && !sw.homing && !sw.robots.some(r => r.nav.busy) && !sw.gridBusy()) break; }
  const ev = sw.events.map(e => e.msg), f = ev.find(m => m.startsWith("🎯")), g = ev.find(m => /^🤝 Cả bầy/.test(m)), home = ev.some(m => m.startsWith("🏁")) && sw.robots.every(r => r.nav.phase === "xong" || Math.hypot(r.sim.x - H.START.x, r.sim.y - H.START.y) < 2 || r.home && Math.hypot(r.sim.x - r.home.x, r.sim.y - r.home.y) < 0.6);
  console.log(`${jam ? "MẤT SÓNG" : "có sóng "} ${map.padEnd(8)} ${obj.padEnd(10)} | ${f ? f.replace(/ → .*/, "") : "KHÔNG THẤY"} | ${g ? g.replace(/.*sau /, "tập trung đủ sau ").replace(/\. Chờ.*/, "") : "CHƯA TẬP TRUNG ĐỦ"} | xong ${(i / 10).toFixed(0)} s | về trạm: ${home ? "đủ" : "chưa"} ${sw.robots.map(r => r.name + ":" + r.nav.phase + "@" + H.roomAt(r.sim.x, r.sim.y)).join(" ")}`);
}
