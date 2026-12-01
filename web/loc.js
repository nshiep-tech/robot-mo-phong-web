/* =====================================================================
 * LỚP 4 – TỰ ĐỊNH VỊ: encoder + IMU (MPU6050) + lidar 2D (LD06) + UWB (DW3000)
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Xe thật không biết tọa độ thật. Nó tự đoán:
 *   encoder  : đếm vòng bánh → quãng đường (sai tỉ lệ bánh ±3 %, thỉnh thoảng trượt bánh)
 *   IMU      : con quay → góc quay (lệch rất nhỏ); không có IMU thì lấy góc từ hiệu 2 bánh (lệch lớn)
 *   lidar    : 60 tia, 6 m; so khớp điểm quét với bản đồ mặt bằng (scan matching) để sửa x, y, hướng
 *   UWB      : đo khoảng cách tới trạm và tới xe đang đứng yên (sai ~5 cm) để sửa x, y
 * Lidar của cả bầy cùng vẽ một bản đồ chiếm chỗ (occupancy grid) – “bản đồ chung”.
 * Bộ điều phối và bộ não lái theo vị trí ƯỚC LƯỢNG (sim.est) khi bật tự định vị.
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./core.js"));
  else root.RobotLoc = factory(root.RobotCore);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";
  const NR = 60, LMAX = 6, CELL = 0.1;

  function staticOf(sim) { return sim.border.concat(sim.sc.obstacles.filter(o => o.kind !== "mover")); }
  function distTo(o, x, y) {
    if (o.kind === "cyl") return Math.abs(Math.hypot(x - o.x, y - o.y) - o.r);
    const dx = Math.abs(x - o.x) - o.hx, dy = Math.abs(y - o.y) - o.hy;
    return dx > 0 || dy > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : -Math.max(dx, dy);
  }

  /* Bản đồ chung của bầy: 0 chưa biết, 1 trống, 2 vật cản */
  class SharedMap {
    constructor(B) { this.B = B; this.cell = Math.max(CELL, (B.x1 - B.x0) / 400); this.W = Math.ceil((B.x1 - B.x0) / this.cell); this.H = Math.ceil((B.y1 - B.y0) / this.cell);   // bản đồ lớn: ô thô hơn cho nhẹ
      this.g = new Uint8Array(this.W * this.H); this.known = 0; }
    idx(x, y) { const i = Math.floor((x - this.B.x0) / this.cell), j = Math.floor((y - this.B.y0) / this.cell); return i < 0 || j < 0 || i >= this.W || j >= this.H ? -1 : j * this.W + i; }
    // đếm chứng cứ: tia trúng +3, tia xuyên qua −1 → người, xe khác đi qua rồi sẽ được xóa khỏi bản đồ
    mark(x, y, v) {
      const k = this.idx(x, y); if (k < 0) return; if (!this.lo) this.lo = new Int8Array(this.W * this.H);
      const lo = this.lo[k] = Math.max(-20, Math.min(20, this.lo[k] + (v === 2 ? 3 : -1))), nv = lo > 2 ? 2 : lo < 0 ? 1 : this.g[k] || 1;
      if (!this.g[k]) this.known++; if (nv !== this.g[k]) { this.g[k] = nv; this.ver = (this.ver || 0) + 1; }
    }
    get pct() { return Math.round(100 * this.known / (this.W * this.H)); }
  }

  class Localizer {
    constructor(sim, seed = 1) {
      const R = C.rng(seed * 131 + 7);
      this.encScale = 1 + R.uniform(-0.03, 0.03);   // bánh hơi to/nhỏ hơn danh định
      this.encYaw = R.uniform(-0.04, 0.04);          // lệch góc khi tính từ 2 bánh
      this.gyroBias = R.uniform(-0.005, 0.005);      // con quay lệch
      this.R = R; this.reset(sim);
    }
    reset(sim) {
      sim.est = { x: sim.x, y: sim.y, yaw: sim.yaw };
      this.prev = { x: sim.x, y: sim.y, yaw: sim.yaw }; this.k = 0; this.scan = null; this.lidOk = false; this.anchors = []; this.err = 0; this.slips = 0;
    }
    /* Gọi sau mỗi sim.step (0,1 s). opt = {imu, lidar, uwb}, anchors = [{x,y}] vị trí mốc UWB */
    update(sim, opt, anchors, map) {
      const R = this.R, dt = 1 / sim.cfg.control_hz, e = sim.est;
      const dx = sim.x - this.prev.x, dy = sim.y - this.prev.y, dyaw = C.wrap(sim.yaw - this.prev.yaw);
      const fwd = dx * Math.cos(this.prev.yaw) + dy * Math.sin(this.prev.yaw);
      this.prev = { x: sim.x, y: sim.y, yaw: sim.yaw };
      // encoder: đếm theo vòng bánh; khi trượt (va chạm, sàn trơn) bánh quay mà xe không đi
      let ds = fwd * this.encScale + R.normal(0, 0.002);
      if (sim.bumped) { ds += 0.02 * Math.sign(sim.wheel[0] + sim.wheel[1] || 1); this.slips++; }
      if (Math.abs(fwd) < 1e-4 && Math.abs(dyaw) < 1e-4 && !sim.bumped) ds = 0;
      const w = dyaw / dt, wm = opt.imu ? w + this.gyroBias + R.normal(0, 0.004) : w * (1 + this.encYaw) + this.encYaw * 0.2 + R.normal(0, 0.02);
      if (ds !== 0 || Math.abs(w) > 1e-3) { e.yaw = C.wrap(e.yaw + wm * dt); e.x += ds * Math.cos(e.yaw); e.y += ds * Math.sin(e.yaw); }
      this.k++;
      if (opt.lidar && this.k % 3 === 0) { this.scan = this.lidar(sim); this.match(sim); if (map) this.paint(sim, map); }
      else if (!opt.lidar) { this.scan = null; this.lidOk = false; }
      this.anchors = opt.uwb ? anchors.filter(a => Math.hypot(a.x - sim.x, a.y - sim.y) < 20) : [];
      if (this.anchors.length && this.k % 2 === 0) this.uwb(sim);
      if (opt.gps && this.k % 2 === 0) {                 // ngoài trời: GPS RTK (sai số ~3 cm, 5 Hz) kéo vị trí ước lượng về, la bàn sửa hướng
        const a = 0.5; e.x += a * (sim.x + R.normal(0, 0.03) - e.x); e.y += a * (sim.y + R.normal(0, 0.03) - e.y); e.yaw = C.wrap(e.yaw + 0.3 * C.wrap(sim.yaw + R.normal(0, 0.02) - e.yaw)); this.gps = true;
      } else this.gps = false;
      this.err = Math.hypot(e.x - sim.x, e.y - sim.y);
    }
    lidar(sim) {                              // quét từ vị trí THẬT (cảm biến đo thế giới thật, kể cả người, xe khác)
      const obs = sim.allObstacles(), out = new Float32Array(NR);
      for (let k = 0; k < NR; k++) {
        const a = sim.yaw + k * 2 * Math.PI / NR, ux = Math.cos(a), uy = Math.sin(a); let best = LMAX;
        for (const o of obs) {
          const t = (o.kind === "cyl" || o.kind === "mover") ? C.rayCircle(sim.x, sim.y, ux, uy, o.x, o.y, o.r) : C.rayBox(sim.x, sim.y, ux, uy, o.x, o.y, o.hx, o.hy);
          if (t < best) best = t;
        }
        out[k] = best >= LMAX ? LMAX : best + this.R.normal(0, 0.01);
      }
      return out;
    }
    score(stat, x, y, yaw) {
      let n = 0; const sc = this.scan;
      for (let k = 0; k < NR; k += 1) {
        const d = sc[k]; if (d >= LMAX - 0.05) continue;
        const a = yaw + k * 2 * Math.PI / NR, px = x + d * Math.cos(a), py = y + d * Math.sin(a);
        for (const o of stat) if (distTo(o, px, py) < 0.05) { n++; break; }
      }
      return n;
    }
    match(sim) {                              // tìm (x, y, hướng) quanh ước lượng sao cho điểm quét khớp bản đồ nhất
      const e = sim.est, stat = staticOf(sim).filter(o => Math.hypot(o.x - e.x, o.y - e.y) < LMAX + Math.max(o.hx || o.r || 0, o.hy || 0));
      let bx = e.x, by = e.y, bt = e.yaw, bs = this.score(stat, bx, by, bt);
      for (let t = -0.08; t <= 0.0801; t += 0.02) { const v = this.score(stat, e.x, e.y, e.yaw + t); if (v > bs) { bs = v; bt = e.yaw + t; } }
      for (let ox = -0.08; ox <= 0.0801; ox += 0.04) for (let oy = -0.08; oy <= 0.0801; oy += 0.04) { const v = this.score(stat, e.x + ox, e.y + oy, bt); if (v > bs) { bs = v; bx = e.x + ox; by = e.y + oy; } }
      const hits = this.scan.filter(d => d < LMAX - 0.05).length;
      this.lidOk = hits > 12 && bs > 0.55 * hits;
      if (this.lidOk) { e.x += 0.7 * (bx - e.x); e.y += 0.7 * (by - e.y); e.yaw = C.wrap(e.yaw + 0.7 * C.wrap(bt - e.yaw)); }
    }
    uwb(sim) {
      const e = sim.est;
      for (let it = 0; it < 2; it++) {
        let gx = 0, gy = 0;
        for (const a of this.anchors) {
          const m = Math.hypot(a.x - sim.x, a.y - sim.y) + this.R.normal(0, 0.05), d = Math.hypot(e.x - a.ax, e.y - a.ay) || 1e-3, r = d - m;
          gx += r * (e.x - a.ax) / d; gy += r * (e.y - a.ay) / d;
        }
        // mỗi lần chỉ sửa tối đa 3 cm: UWB kéo dần về đúng, không bao giờ “nhảy” sang nghiệm đối xứng
        let cx = 0.25 * gx / this.anchors.length, cy = 0.25 * gy / this.anchors.length; const c = Math.hypot(cx, cy);
        if (c > 0.03) { cx *= 0.03 / c; cy *= 0.03 / c; }
        e.x -= cx; e.y -= cy;
      }
    }
  }
  // vẽ bản đồ chung bằng vị trí ƯỚC LƯỢNG của chính xe đó (định vị sai thì bản đồ méo)
  Localizer.prototype.paint = function (sim, map) {
    const sc = this.scan, e = sim.est; if (!sc) return;
    for (let k = 0; k < NR; k++) {
      const d = sc[k], a = e.yaw + k * 2 * Math.PI / NR, c = Math.cos(a), s = Math.sin(a);
      for (let t = 0.15; t < d - 0.08; t += 0.1) map.mark(e.x + t * c, e.y + t * s, 1);
      if (d < LMAX - 0.05) map.mark(e.x + d * c, e.y + d * s, 2);
    }
  };
  return { Localizer, SharedMap, NR, LMAX, CELL };
});
