// Bản web cũ (vật lý đơn giản, xe tròn) – cùng tầng nhiệm vụ (lưới), cùng điểm đích như bản hợp nhất
const W = __dirname + "/../web/"; const C = require(W + "core.js"), H = require(W + "house.js"), SW = require(W + "swarm.js"), G = require(W + "luoi.js");
const brain = new C.MLPBrain(require(W + "brains/hoc_thang_300k.json"));
const MAPS = (process.env.MAPS || "nha3,nha5,kho,toanha,benhvien,doanhtrai").split(",");
for (const map of MAPS) {
  H.use(map); const sc = H.buildScenario(H.START, null, []);
  // vị trí xuất phát giống bản hợp nhất
  const obs = sc.obstacles; const g0 = G.build(H, { sc, allObstacles: () => obs });
  const st = [H.START].concat(H.MAPS[map].STARTS || []), starts = [];
  const ung = st.concat([0.7, -0.7, 1.4, -1.4].flatMap(dy => [0, -0.7].map(dx => ({ x: H.START.x + dx, y: H.START.y + dy, yaw: H.START.yaw }))));
  for (const s of ung) { if (starts.length >= 4) break; const k = G.cellOf(g0, s.x, s.y); if (k >= 0 && !g0.occ[k] && starts.every(q => Math.hypot(q.x - s.x, q.y - s.y) > 0.55)) starts.push({ x: s.x, y: s.y, yaw: s.yaw || 0 }); }
  const R = starts.map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: false, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
  const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1)); sw.relayOn = false; sw.mesh();
  const vat = obs.filter(o => o.id)[Math.floor(obs.filter(o => o.id).length / 2)];
  const HN = require(W + "honhat.js"); const fake = Object.create(HN.prototype); fake.grid = sw.gridOf(); fake.GRID = G;
  const dich = fake.vongQuanh(vat.approach || { x: vat.x, y: vat.y }, sw.robots.length);
  for (const [ten, D] of [["vat " + vat.id, dich], ["tram", starts]]) {
    const thuTu = sw.robots.slice().sort((a, b) => Math.hypot(a.sim.x - D[0].x, a.sim.y - D[0].y) - Math.hypot(b.sim.x - D[0].x, b.sim.y - D[0].y));
    thuTu.forEach((r, j) => sw.gridGo(r, ten === "tram" ? starts[sw.robots.indexOf(r)] : D[Math.min(j, D.length - 1)], { why: "so sánh" }));
    const b0 = sw.robots.map(r => r.sim.bumps || 0); let i = 0;
    for (; i < 2400; i++) { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.gridTick && sw.gridTick(); } for (const r of sw.robots) r.sim.step(r.gp ? sw.gridAct(r) : r.nav.busy ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); if (!sw.robots.some(r => r.gp)) break; }
    console.log(map, ten, "| xong", i < 2400 ? (i / 10).toFixed(1) + " s" : "CHƯA", "| chạm", sw.robots.map((r, k) => (r.sim.bumps || 0) - b0[k]).join("/"));
  }
}
