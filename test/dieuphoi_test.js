// Điều phối bầy: so TẮT / BẬT / BẬT + camera nhận nhầm / BẬT + 1 xe hỏng giữa chừng – NGUYỄN SỸ HIỆP, ICTU
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const CASES = [["nha5", "giuong2"], ["nha5", "tu_lanh"], ["kho", "pallet_x"], ["benhvien", "xe_day"], ["toanha", "hop_so_cuu"]];
const CFG = [["TẮT", {}], ["BẬT", { dpOn: true }], ["BẬT+nhầm", { dpOn: true, dpFake: true }], ["BẬT+hỏng", { dpOn: true, hong: true }], ["TẮT+hỏng", { hong: true }]];
for (const [ten, cf] of CFG) { let tong = 0, dat = 0, sai = 0, nham = 0, xn = 0;
for (const [map, obj] of CASES) {
  H.use(map); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS[map].STARTS || SW.STARTS[map] || []);
  const R = st.slice(0, 4).map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh(); sw.dpOn = !!cf.dpOn; sw.dpFake = !!cf.dpFake;
  let q = 11; sw.dpRand = () => (q = (q * 16807) % 2147483647) / 2147483647;
  sw.huntStart(obj, 10, true);
  let i = 0; for (; i < 9000; i++) { if (cf.hong && i === 150) sw.fail(1);
    sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.missionTick(); } for (const r of sw.robots) r.sim.step(sw.gridOn && r.gp ? sw.gridAct(r) : r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); if (!sw.mission && !sw.homing && !sw.robots.some(r => r.nav.busy) && !sw.gridBusy()) break; }
  const ev = sw.events.map(e => e.msg), f = ev.find(m => m.startsWith("🎯")), ok = ev.some(m => m.startsWith("🏁"));
  const dung = f && f.includes(H.ROOMS[H.roomAt(...(o => [o.x, o.y])(R[0].sim.sc.obstacles.find(x => x.id === obj)))].name.toLowerCase());
  tong += i / 10; dat += ok ? 1 : 0; sai += f && !dung ? 1 : 0; if (sw.dpDem) { nham += sw.dpDem.nham; xn += sw.dpDem.xacnhan; }
  const dp = ev.filter(m => /^(📴|🏷|🔍|❎|✅|👁)/.test(m)).length;
  console.log(`${ten.padEnd(9)} ${map.padEnd(8)} ${obj.padEnd(10)} | ${f ? f.replace(/ → .*/, "") : "KHÔNG THẤY"} | ${ok ? "hoàn thành" : "CHƯA"} | ${(i / 10).toFixed(0)} s | tin điều phối ${dp}`);
}
console.log(`== ${ten}: hoàn thành ${dat}/5, chốt sai phòng ${sai}, tổng ${tong.toFixed(0)} s, chặn tin nhầm ${nham}, xác nhận ${xn}\n`); }
