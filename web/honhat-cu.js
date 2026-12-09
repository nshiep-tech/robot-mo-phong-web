/* honhat-cu.js – "bóng" bản web CŨ (không tích hợp) chạy song song trong tab Hợp nhất để so sánh cùng một hành vi.
   Dùng nguyên các lớp cũ (core.js Sim, swarm.js Swarm, luoi.js, khampha.js, não MLP) – KHÔNG sửa chúng.
   Vòng lặp bước giống app.js (stepOnce): 10 Hz, mỗi 0,5 s gọi mesh/relay/missionTick/batteryTick/watch. */
(function (root) {
  "use strict";
  class BanCu {
    constructor(C, H, SW, brain) { this.C = C; this.H = H; this.SW = SW; this.brain = brain; this.on = false; }
    dung(map, starts) {
      const C = this.C, H = this.H; H.use(map); const sc = H.buildScenario(H.START, null, []); this.sc = sc;
      this.R = starts.map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = { x: s.x, y: s.y, yaw: s.yaw || 0 };
        sim.load(c, { seed: 3 + k, randomize: false, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
      const sw = this.sw = new this.SW.Swarm(H); sw.setup(this.R[0], this.R.slice(1)); sw.relayOn = true; sw.batOn = false; sw.batMul = 20; sw.mesh();
      this.n = 0; this.t = 0; this.nv = null; this.starts = starts; return this;
    }
    get xe() { return this.sw.robots; }
    va() { return this.sw.robots.map(r => r.sim.bumps || 0); }
    // cùng lệnh như bản hợp nhất
    lenh(loai, arg) {
      const sw = this.sw, H = this.H; let D = null;
      const live = sw.robots.filter(r => !r.failed);
      if (sw.kpStop && sw.kp) sw.kpStop("Lệnh mới");
      if (loai === "tram") { live.forEach(r => sw.gridGo(r, this.starts[sw.robots.indexOf(r)], { why: "về trạm" })); }
      else if (loai === "vat" || loai === "phong") {
        const p = loai === "vat" ? (o => o.approach || o)(this.sc.obstacles.find(o => o.id === arg)) : H.ROOMS[arg].center;
        const fake = Object.create(root.HopNhat.prototype); fake.grid = sw.gridOf(); fake.GRID = root.SwarmGrid; D = fake.vongQuanh(p, live.length);
        live.slice().sort((a, b) => Math.hypot(a.sim.x - D[0].x, a.sim.y - D[0].y) - Math.hypot(b.sim.x - D[0].x, b.sim.y - D[0].y)).forEach((r, j) => sw.gridGo(r, D[Math.min(j, D.length - 1)], { why: "nhiệm vụ" }));
      } else if (loai === "diem") { const r = sw.robots[arg.i]; if (r && !r.failed) sw.gridGo(r, arg.p, { why: "điểm" }); }
      else if (loai === "kp") { if (sw.kpStart) sw.kpStart({}); }
      else if (loai === "tim") { if (sw.huntStart) sw.huntStart(arg, 10, false); }
      this.nv = { loai, t0: this.t, tXong: null, b0: this.va() };
    }
    loi(i, loai) {          // bản cũ chỉ có 2 kiểu: hỏng hẳn (fail) và hết pin
      const sw = this.sw; if (!sw.robots[i]) return "";
      if (loai === "pin") { sw.batOn = true; sw.setBat(i, 3); return "hết pin"; }
      if (loai === "nhac" || loai === "lidar") return "(bản cũ không mô phỏng lỗi này – xe chạy như bình thường)";
      sw.fail(i); return "hỏng hẳn";
    }
    sua(i) { if (this.sw.repair) this.sw.repair(i); }
    buoc(giay) {
      const sw = this.sw, br = this.brain, N = Math.round(giay * 10);
      for (let s = 0; s < N; s++) {
        this.n++; this.t = this.n / 10; for (const r of sw.robots) r.nav.tNow = this.t;
        sw.sync(); sw.coordinate(0.1); if (sw.kp) this.kpPct = sw.kp.pct;
        if (this.n % 5 === 0) { sw.mesh(); sw.relay(); sw.missionTick(); if (sw.batteryTick) sw.batteryTick(0.5); sw.watch(); }
        for (const r of sw.robots) r.sim.step(r.failed ? [0, 0] : sw.gridOn && r.gp ? sw.gridAct(r) : r.nav.busy && !r.hold ? r.nav.act(r.sim, o => br.act(o)) : [0, 0]);
        if (this.nv && this.nv.tXong == null && this.t - this.nv.t0 > 1 && !sw.robots.some(r => r.gp || (!r.failed && r.nav.busy)) && (!sw.kp || sw.kp.xong)) this.nv.tXong = sw.kp && sw.kp.tXong != null ? sw.kp.tXong : this.t - this.nv.t0;
      }
    }
  }
  if (typeof module !== "undefined" && module.exports) module.exports = BanCu; else root.BanCu = BanCu;
})(typeof globalThis !== "undefined" ? globalThis : this);
