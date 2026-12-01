// Kiểm tra mọi bản đồ: mỗi đồ vật + mỗi phòng × các điểm xuất phát; bộ não PPO, tự định vị đủ 4 cảm biến
const C = require("../web/core.js"), H = require("../web/house.js"), L = require("../web/loc.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const only = process.argv[2];
for (const key of Object.keys(H.MAPS)) {
  if (only && key !== only) continue;
  H.use(key); const M = H.MAPS[key], starts = [H.START].concat(M.STARTS || []);
  const targets = H.FURNITURE.filter(f => f.approach).map(f => "tới " + f.label.toLowerCase()).concat(Object.values(H.ROOMS).map(r => "vào " + r.name.toLowerCase()));
  let ok = 0, n = 0; const fails = [];
  for (const cmd of targets) for (const [si, s] of starts.entries()) {
    const sim = new C.Sim(); sim.load(H.buildScenario(s), { seed: 3 + si, randomize: true, endOnGoal: false, maxSteps: H.GPS ? 20000 : 6000, bump: true });
    const loc = new L.Localizer(sim, si + 1), base = { x: H.START.x - 0.5, y: H.START.y, ax: H.START.x - 0.5, ay: H.START.y };
    const nav = new H.Navigator(); if (!nav.command(cmd, sim)) { fails.push("KHÔNG HIỂU: " + cmd); n++; continue; }
    while (!sim.done && nav.busy) { sim.step(nav.act(sim, o => brain.act(o))); loc.update(sim, { imu: 1, lidar: 1, uwb: 1, gps: H.GPS }, [base].concat(H.UWB.map(a => ({ x: a.x, y: a.y, ax: a.x, ay: a.y })))); }
    n++; if (nav.phase === "xong") ok++; else fails.push(`${cmd}@${si}:${nav.phase}`);
  }
  console.log(key.padEnd(9), `${ok}/${n}`, fails.slice(0, 8).join(" | "));
}
