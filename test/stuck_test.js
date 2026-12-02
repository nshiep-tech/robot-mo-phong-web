// Thử "rúc góc": xuất phát NGẪU NHIÊN (vị trí + hướng) ở mọi bản đồ, đi tới đồ vật/phòng ngẫu nhiên.
// Đếm: tới nơi / thất bại / hết giờ, số lần gỡ kẹt, số lần chạm. Dùng để so trước–sau khi sửa.
const C = require("../web/core.js"), H = require("../web/house.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
const N = +(process.argv[2] || 30), only = process.argv[3];
let rs = 1; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
let T = { ok: 0, n: 0, gk: 0, bump: 0, time: 0 };
for (const key of Object.keys(H.MAPS)) {
  if (only && key !== only) continue;
  H.use(key); const rooms = Object.keys(H.ROOMS);
  const targets = H.FURNITURE.filter(f => f.approach).map(f => "tới " + f.label.toLowerCase()).concat(Object.values(H.ROOMS).map(r => "vào " + r.name.toLowerCase()));
  const sc0 = H.buildScenario(H.START), probe = new C.Sim(); probe.load(sc0, { seed: 1 });
  const free = (x, y) => H.roomAt(x, y) && !probe.allObstacles().some(o => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) < o.r + 0.3 : Math.abs(x - o.x) < o.hx + 0.3 && Math.abs(y - o.y) < o.hy + 0.3);
  let ok = 0, n = 0, gk = 0, bump = 0; const fails = [];
  for (let k = 0; k < N; k++) {
    const B = H.BOUNDS; let s; for (let t = 0; t < 500; t++) { const x = B.x0 + rnd() * (B.x1 - B.x0), y = B.y0 + rnd() * (B.y1 - B.y0); if (free(x, y)) { s = { x, y, yaw: rnd() * 6.28 - 3.14 }; break; } }
    const cmd = targets[Math.floor(rnd() * targets.length)];
    const sim = new C.Sim(); sim.load(H.buildScenario(s), { seed: 7 + k, randomize: true, endOnGoal: false, maxSteps: H.GPS ? 9000 : 4500, bump: true });
    const nav = new H.Navigator(), set0 = nav.set.bind(nav); let g = 0; nav.set = p => { if (p === "go_ket") g++; return set0(p); };
    nav.command(cmd, sim);
    while (!sim.done && nav.busy) sim.step(nav.act(sim, o => brain.act(o)));
    n++; gk += g; bump += nav.bumps || 0; if (nav.phase === "xong") ok++; else fails.push(`${cmd} từ (${s.x.toFixed(1)},${s.y.toFixed(1)}): ${sim.done && sim.result === "hetgio" ? "hết giờ" : nav.phase}, gỡ kẹt ${g}` + (process.env.V ? " ⟶ " + (nav.log || []).slice(-3).map(m => (m.msg || m) + "").join(" | ").replace(/<[^>]+>/g, "") : ""));
  }
  T.ok += ok; T.n += n; T.gk += gk; T.bump += bump;
  console.log(key.padEnd(9), `${ok}/${n}`, `gỡ kẹt ${gk}`, `chạm ${bump}`); for (const f of fails.slice(0, 4)) console.log("    ✘", f);
}
console.log("TỔNG", `${T.ok}/${T.n}`, `gỡ kẹt ${T.gk}`, `chạm ${T.bump}`);
