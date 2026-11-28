// Kiểm tra chuỗi lệnh: nhiều bước nối nhau bằng “rồi”, dấu phẩy, “sau đó”; chờ N giây; quay về trạm
const C = require("../web/core.js"), H = require("../web/house.js"), L = require("../web/loc.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const CASES = [
  ["nha3", "đi tới tủ lạnh rồi vào phòng ngủ, sau đó quay về trạm"],
  ["nha5", "tới bếp nấu, tới lavabo rồi tới giường 2, chờ 3 giây, quay về trạm"],
  ["kho", "tới kệ A1 rồi tới pallet xuất, tới kệ B2, quay về trạm"],
  ["toanha", "tới tủ cứu hỏa, tới cáng rồi tới hộp sơ cứu, quay về trạm"],
  ["benhvien", "tới tủ thuốc rồi tới giường 101, tới giường 103, tới giường 104, quay về trạm"],
];
let all = 0;
for (const [map, cmd] of CASES) {
  H.use(map); const sim = new C.Sim(); sim.load(H.buildScenario(H.START), { seed: 5, randomize: true, endOnGoal: false, maxSteps: 30000, bump: true });
  const loc = new L.Localizer(sim, 1), base = { x: H.START.x - 0.5, y: H.START.y, ax: H.START.x - 0.5, ay: H.START.y };
  const nav = new H.Navigator(); nav.command(cmd, sim);
  while (!sim.done && nav.busy) { sim.step(nav.act(sim, o => brain.act(o))); loc.update(sim, { imu: 1, lidar: 1, uwb: 1 }, [base]); }
  const done = nav.log.filter(l => /Nhiệm vụ hoàn thành|Đã vào giữa|Chờ xong/.test(l.msg)).length, ok = nav.phase === "xong" && nav.log.some(l => /Hoàn thành cả chuỗi/.test(l.msg));
  const dHome = Math.hypot(sim.x - H.START.x, sim.y - H.START.y); if (ok) all++;
  console.log(map.padEnd(9), ok ? "XONG" : "HỎNG:" + nav.phase, `${done} bước xong, ${(sim.steps / 10).toFixed(0)} s, cách trạm ${dHome.toFixed(2)} m`);
}
console.log(`Chuỗi hoàn thành: ${all}/${CASES.length}`);
