// Kiểm tra tự định vị trên nhà lớn: robot lái theo vị trí ƯỚC LƯỢNG (encoder/IMU/lidar/UWB)
const C = require("../web/core.js"), H = require("../web/house.js"), L = require("../web/loc.js");
H.use(process.argv[2] || "nha5");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const starts = [{ x: -3.4, y: -1.5, yaw: 0 }, { x: -5.5, y: 3.0, yaw: -1 }, { x: 2.2, y: 3.2, yaw: 3 }, { x: 5.7, y: 0.4, yaw: 1.5 }, { x: 3.0, y: -2.8, yaw: 2 }];
const cmds = ["đi tới tủ lạnh", "ra chỗ sofa", "tới giường 2", "tới lavabo", "tới bàn học", "vào phòng tắm", "tới kệ sách"];
const MODES = { "Lý tưởng (biết vị trí thật)": null, "Chỉ encoder": { imu: 0, lidar: 0, uwb: 0 }, "Encoder + IMU": { imu: 1, lidar: 0, uwb: 0 }, "Encoder + IMU + lidar": { imu: 1, lidar: 1, uwb: 0 }, "Đủ 4 cảm biến": { imu: 1, lidar: 1, uwb: 1 } };
for (const [name, opt] of Object.entries(MODES)) {
  let ok = 0, n = 0, emax = 0, esum = 0, ecnt = 0;
  for (const cmd of cmds) for (const [si, s] of starts.entries()) {
    const sim = new C.Sim(); sim.load(H.buildScenario(s), { seed: 7 + si, randomize: true, endOnGoal: false, maxSteps: 6000, bump: true });
    const loc = opt ? new L.Localizer(sim, si + 1) : null, base = { x: H.START.x - 0.5, y: H.START.y, ax: H.START.x - 0.5, ay: H.START.y };
    const nav = new H.Navigator(); nav.command(cmd, sim);
    while (!sim.done && nav.busy) { sim.step(nav.act(sim, o => brain.act(o))); if (loc) { loc.update(sim, opt, [base]); emax = Math.max(emax, loc.err); esum += loc.err; ecnt++; } }
    n++; if (nav.phase === "xong") ok++;
  }
  console.log(name.padEnd(28), `thành công ${ok}/${n}`, opt ? `· sai số TB ${(esum / ecnt).toFixed(2)} m, lớn nhất ${emax.toFixed(2)} m` : "");
}
