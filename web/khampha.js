/* KHÁM PHÁ CHUNG – bầy robot vào nơi CHƯA BIẾT, tự vẽ bản đồ chung bằng lidar và chia nhau khám phá.
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   Mô-đun riêng, chỉ chạy khi gọi sw.kpStart(); không sửa bản đồ nhà, đồ vật, trí nhớ hay các nhiệm vụ cũ.
   1. Mỗi xe có BẢN ĐỒ RIÊNG (ô 10 cm: chưa biết / trống / vật cản). Lidar 72 tia, 4 m, quét mỗi 0,5 s.
      Tia đo ở vị trí THẬT; điểm được vẽ theo vị trí xe TỰ ƯỚC LƯỢNG (sim.est, nếu bật “Tự định vị”) → có trôi thì bản đồ nhòe.
   2. CHIA SẺ: mỗi 1 s, xe liên lạc được với nhau (mesh) trao các ô mình biết mà bạn chưa biết.
      Mất sóng thì chỉ trao khi hai xe gặp nhau (cách < 1,5 m, như ESP-NOW tầm gần).
   3. CHIA VÙNG: “biên khám phá” = ô trống giáp ô chưa biết. Mỗi xe chọn cụm biên rẻ nhất trên bản đồ CỦA NÓ
      (ô chưa biết coi như đi được, phát hiện tường thì tính lại đường), cộng phạt nếu xe bạn (liên lạc được) đã nhận gần đó.
   4. XONG khi không xe nào còn biên tới được, hoặc quá thời hạn → báo % bản đồ, cả bầy về trạm theo lưới.
   Đo: % ô trống thật đã được bầy biết (theo thời gian), đóng góp của từng xe. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SwarmKhamPha = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const NR = 72, RMAX = 4.0, INF = 1e9, HAN = 900;

  function hitDist(ox, oy, dx, dy, o) {                    // tia (o + t·d) chạm vật o (hộp thẳng trục / trụ tròn)
    if (o.kind === "cyl") { const fx = ox - o.x, fy = oy - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - o.r * o.r, D = b * b - c; if (D < 0) return INF; const t = -b - Math.sqrt(D); return t > 0 ? t : INF; }
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 1e9 : 1 / dy;
    const t1 = (o.x - o.hx - ox) * ix, t2 = (o.x + o.hx - ox) * ix, t3 = (o.y - o.hy - oy) * iy, t4 = (o.y + o.hy - oy) * iy;
    const tn = Math.max(Math.min(t1, t2), Math.min(t3, t4)), tf = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    return tn <= tf && tn > 0 ? tn : INF;
  }

  function install(Swarm, GRID) {
    if (!GRID) return;
    const P = Swarm.prototype, { plan, dijkstra, cellOf, ctr } = GRID;
    const oTick = P.missionTick, oGrid = P.gridTick;

    P.kpStart = function (opts = {}) {
      this.kpNoi = true; try { this.stopAll(false); } finally { this.kpNoi = false; }
      const g0 = this.gridOf(), N = g0.nx * g0.ny;
      let free = 0; for (let k = 0; k < N; k++) if (!g0.occ[k]) free++;
      this.kp = { t0: this.t, g0, N, free, han: opts.han || HAN, xong: false, ls: [], pct: 0, chung: new Uint8Array(N), tScan: -9, tTron: -9, tGiao: -9, gopT: {} };
      for (const r of this.robots) { r.kpMap = { st: new Uint8Array(N), lo: new Int8Array(N), moi: 0 }; r.kpT = null; r.kpCam = new Set(); r.kpNo = 0; }
      this.say(`🗺 Khám phá chung: ${this.robots.filter(r => !r.failed).length} xe vào nơi chưa biết, tự vẽ bản đồ bằng lidar và chia nhau khám phá.`);
    };
    P.kpStop = function (msg) { if (!this.kp) return; for (const r of this.robots) if (r.gp && r.gp.kp) r.gp = null; this.kp = null; if (msg) this.say(msg); };
    for (const fn of ["missionStart", "stopAll", "guardStart"]) {          // nhiệm vụ khác bắt đầu → dừng khám phá (không chạy chồng)
      const o = P[fn]; P[fn] = function () { if (this.kp && !this.kpNoi) this.kpStop("⏹ Khám phá chung dừng vì có nhiệm vụ mới."); return o.apply(this, arguments); };
    }
    P.kpLive = function () { return this.robots.filter(r => !r.failed && !r.batMode); };

    /* 1. quét lidar và vẽ bản đồ riêng */
    P.kpScan = function (r) {
      const s = r.sim, e = s.est || s, K = this.kp, g = K.g0, M = r.kpMap;
      const obs = s.allObstacles().filter(o => o.kind !== "mover" && !o.proxy);
      const mark = (x, y, hit) => { const k = cellOf(g, x, y); if (k < 0) return;
        const lo = M.lo[k] = Math.max(-10, Math.min(20, M.lo[k] + (hit ? 4 : -1))), st = lo > 2 ? 2 : lo < 0 ? 1 : M.st[k] || 1;
        if (!M.st[k]) M.moi++; M.st[k] = st; };
      for (let i = 0; i < NR; i++) {
        const a = i * 2 * Math.PI / NR, dx = Math.cos(s.yaw + a), dy = Math.sin(s.yaw + a);
        let d = RMAX; for (const o of obs) { const t = hitDist(s.x, s.y, dx, dy, o); if (t < d) d = t; }
        const ex = Math.cos(e.yaw + a), ey = Math.sin(e.yaw + a);
        for (let t = 0.05; t < d - 0.05; t += g.cs * 0.7) mark(e.x + t * ex, e.y + t * ey, false);
        if (d < RMAX) mark(e.x + d * ex, e.y + d * ey, true);
      }
    };
    /* 2. chia sẻ bản đồ giữa các xe liên lạc được */
    P.kpTron = function () {
      const L = this.kpLive(), K = this.kp, N = K.N;
      for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
        const A = L[a], B = L[b], gan = Math.hypot(A.sim.x - B.sim.x, A.sim.y - B.sim.y) < 1.5;
        if (!gan && (A.radioDead || B.radioDead || !this.linked(A, B))) continue;
        const ma = A.kpMap, mb = B.kpMap; let n = 0;
        for (let k = 0; k < N; k++) { if (!ma.st[k] && mb.st[k]) { ma.st[k] = mb.st[k]; ma.lo[k] = mb.lo[k]; n++; } else if (ma.st[k] && !mb.st[k]) { mb.st[k] = ma.st[k]; mb.lo[k] = ma.lo[k]; n++; } }
        if (n > 200) { const key = A.name + B.name; if (this.t - (K.gopT[key] || -99) > 20) { K.gopT[key] = this.t; this.say(`🔗 ${A.name} ↔ ${B.name}${gan && !this.linked(A, B) ? " gặp nhau" : ""} trao ${n} ô bản đồ.`); } }
      }
      const C = K.chung; C.fill(0);                                     // bản đồ chung (trạm sẽ có khi mọi xe đã đồng bộ)
      for (const r of this.robots) { const st = r.kpMap.st; for (let k = 0; k < N; k++) if (st[k] && (!C[k] || st[k] === 2)) C[k] = st[k]; }
      let biet = 0; const g0 = K.g0; for (let k = 0; k < N; k++) if (!g0.occ[k] && C[k]) biet++;
      K.pct = Math.min(100, 100 * biet / Math.max(1, K.free));
      for (const r of this.robots) { let m = 0; const st = r.kpMap.st; for (let k = 0; k < N; k++) if (!g0.occ[k] && st[k]) m++; r.kpPct = 100 * m / Math.max(1, K.free); }
    };
    /* 3. bản đồ niềm tin → lưới đi được, biên khám phá */
    P.kpLuoi = function (r) {
      const K = this.kp, g0 = K.g0, st = r.kpMap.st, N = K.N, nx = g0.nx, ny = g0.ny;
      const occ = new Uint8Array(N), near = new Uint8Array(N), R1 = 2, R2 = 4;
      for (let k = 0; k < N; k++) if (st[k] === 2) { const i = k % nx, j = (k / nx) | 0;
        for (let dj = -R2; dj <= R2; dj++) for (let di = -R2; di <= R2; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const d2 = di * di + dj * dj; if (d2 > R2 * R2) continue; const n = b * nx + a; if (d2 <= R1 * R1) occ[n] = 1; else near[n] = 1; } }
      return { x0: g0.x0, y0: g0.y0, cs: g0.cs, nx, ny, occ, near };
    };
    P.kpChon = function (r) {
      const K = this.kp, st = r.kpMap.st, g = this.kpLuoi(r), N = K.N, nx = g.nx;
      let s = cellOf(g, r.sim.x, r.sim.y); if (s < 0) return null;
      const { dist } = dijkstra(g, s, g.occ[s] ? { esc: g.occ } : null);
      const bien = new Uint8Array(N);
      for (let k = 0; k < N; k++) { if (st[k] !== 1 || g.occ[k] || dist[k] >= INF) continue; const i = k % nx;
        if ((i > 0 && !st[k - 1]) || (i < nx - 1 && !st[k + 1]) || (k >= nx && !st[k - nx]) || (k + nx < N && !st[k + nx])) bien[k] = 1; }
      const ban = this.kpLive().filter(o => o !== r && o.kpT && (this.linked(r, o) || Math.hypot(o.sim.x - r.sim.x, o.sim.y - r.sim.y) < 1.5)).map(o => o.kpT);
      const seen = new Uint8Array(N); let best = null;
      for (let k = 0; k < N; k++) { if (!bien[k] || seen[k]) continue;
        const cum = [k]; seen[k] = 1; for (let q = 0; q < cum.length; q++) { const c = cum[q], i = c % nx, j = (c / nx) | 0;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= g.ny) continue; const n = b * nx + a; if (bien[n] && !seen[n]) { seen[n] = 1; cum.push(n); } } }
        if (cum.length < 2 && dist[cum[0]] * g.cs > 3) continue;                        // bỏ biên lẻ 1 ô ở xa (nhiễu)
        let m = cum[0]; for (const c of cum) if (dist[c] < dist[m]) m = c;
        const p = ctr(g, m); if ([...r.kpCam].some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.4)) continue;
        let cost = dist[m] * g.cs - 0.05 * Math.min(cum.length, 40);
        if (ban.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.5)) cost += 6;
        if (!best || cost < best.cost) best = { x: p.x, y: p.y, cost, n: cum.length };
      }
      return best ? { best, g } : { best: null, g };
    };
    P.kpDi = function (r, t, g) {
      const path = plan(g, r.sim, t, this.othersOf(r), true) || plan(g, r.sim, t, this.othersOf(r), false);
      if (!path) { r.kpCam.add({ x: t.x, y: t.y }); r.kpT = null; return false; }
      r.nav.reset(); r.kpT = { x: t.x, y: t.y, t0: this.t };
      r.gp = { goal: { x: t.x, y: t.y }, path, k: 0, t0: this.t, ref: { x: r.sim.x, y: r.sim.y, t: this.t }, replanT: this.t + 1e6, rank: 0, why: "Khám phá biên", wait: null, back: 0, kp: true,
        done: x => { x.kpT = null; } };
      return true;
    };

    P.kpTick = function () {
      const K = this.kp; if (!K || K.xong) return;
      const L = this.kpLive(), t = this.t;
      for (const r of L) this.kpScan(r);
      if (t - K.tTron >= 1) { K.tTron = t; this.kpTron(); if (!K.ls.length || t - K.ls[K.ls.length - 1].t >= 2) K.ls.push({ t: t - K.t0, pct: K.pct }); }
      if (t - K.tGiao < 1.5) return; K.tGiao = t;
      let conViec = false;
      for (const r of L) {
        if (r.gp && !r.gp.kp) { conViec = true; continue; }                     // đang nhường / né theo lưới
        const T = r.kpT, k = T ? cellOf(K.g0, T.x, T.y) : -1, kt = k >= 0 && r.kpMap.st[k] === 1 && (() => { const i = k % K.g0.nx; const st = r.kpMap.st; return !((i > 0 && !st[k - 1]) || (i < K.g0.nx - 1 && !st[k + 1]) || (k >= K.g0.nx && !st[k - K.g0.nx]) || (k + K.g0.nx < K.N && !st[k + K.g0.nx])); })();
        if (T && t - T.t0 > 40) { r.kpCam.add({ x: T.x, y: T.y }); r.kpT = null; r.gp = null; }   // 40 s chưa tới → bỏ biên này
        if (r.kpT && !kt && r.gp) {                                              // còn biên: tính lại đường trên bản đồ mới (tường mới thấy)
          const g = this.kpLuoi(r), np = plan(g, r.sim, r.kpT, this.othersOf(r), true) || plan(g, r.sim, r.kpT, this.othersOf(r), false);
          if (np) { r.gp.path = np; r.gp.k = 0; } conViec = true; continue;
        }
        const c = this.kpChon(r);
        if (c.best && this.kpDi(r, c.best, c.g)) { conViec = true; r.kpNo = 0; } else if (!c.best) { r.kpNo++; if (r.gp && r.gp.kp) r.gp = null; r.kpT = null; } else conViec = true;
      }
      const cu = K.ls.find(q => q.t >= t - K.t0 - 60), cham = K.pct >= 95 && cu && t - K.t0 > 60 && K.pct - cu.pct < 0.5;   // ≥ 95 % và 60 s không thêm được 0,5 % → dừng
      const het = (!conViec && L.every(r => r.kpNo >= 2)) || cham;
      if (het || t - K.t0 > K.han) {
        K.xong = true; K.tXong = t - K.t0; this.kpTron(); K.ls.push({ t: K.tXong, pct: K.pct });
        this.say(`🏁 Khám phá chung xong sau ${K.tXong.toFixed(0)} s: bầy đã vẽ ${K.pct.toFixed(0)} % mặt bằng${het ? "" : " (hết thời hạn)"}. Đóng góp: ${L.map(r => `${r.name} ${r.kpMap.moi} ô`).join(", ")}. Cả bầy về trạm.`);
        for (const r of this.robots) if (r.gp && r.gp.kp) r.gp = null;
        if (this.gridReturn) this.gridReturn(L);
      }
    };
    P.gridTick = function () {                                         // lưới cũ không được tính lại đường của xe khám phá bằng bản đồ THẬT
      if (this.kp) for (const r of this.robots) if (r.gp && r.gp.kp && r.gp.replanT < 0) r.gp.replanT = this.t + 1e6;
      return oGrid.apply(this, arguments);
    };
    P.kpBusy = function () { return !!(this.kp && !this.kp.xong); };
    P.missionTick = function () { oTick.apply(this, arguments); if (this.kp && !this.kp.xong) this.kpTick(); };
  }
  return { install, NR, RMAX };
});
