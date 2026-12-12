/* =====================================================================
 * LƯỚI CHỐNG KẸT + LUẬT BẦY KIẾN/ONG (mô-đun riêng, bật/tắt bằng sw.gridOn)
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Vì sao cần: lệnh "tìm tủ lạnh → tập trung → về trạm" trước đây để mỗi xe tự lái theo mốc cửa.
 * 4 xe dồn vào góc bếp hẹp, chỗ đứng chọn sát nhau và chắn luôn lối ra; lúc về cả 4 cùng xuất phát,
 * các luật cũ (giữ chỗ cửa, nhường xe số nhỏ, "kẹt 40 s → về trạm", "kẹt lần nữa → đứng im") đá nhau:
 * xe A chờ B, B lùi vào A, cả hai quay quét → lại chạm → mãi không thoát.
 *
 * Cách làm mới (chỉ áp dụng cho nhiệm vụ do thám + tập trung + về trạm):
 *  1. MẮT LƯỚI: bản đồ chia ô 0,1 m (bản đồ lớn tự nới ô). Ô dính tường/đồ đạc (nở thêm bán kính xe) = cấm.
 *     Ô sát vật cản bị tính đắt hơn → đường đi giữa lối, không cà mép.
 *  2. ĐƯỜNG ĐI: Dijkstra trên lưới; xe khác = vật cản tạm (ô quanh xe cấm, vùng gần xe tốn thêm) → tự tìm ô trống.
 *  3. LUẬT ONG (đứng quanh mục tiêu): chỗ đứng cách nhau ≥ 0,6 m; đường từ cửa tới chỗ mới không sát chỗ xe khác
 *     và ngược lại (≥ 0,45 m) → không xe nào chắn lối xe nào. Hết chỗ như vậy → đứng chờ ngoài cửa.
 *  4. LUẬT KIẾN (một làn, có thứ tự): về trạm lần lượt – xe gần lối ra nhất đi trước, xe sau chờ xe trước
 *     cách xa ≥ 0,9 m mới xuất phát. Mỗi cửa chỉ 1 xe đi qua một lúc (chờ ngoài 1 m).
 *  5. NHƯỜNG ĐƯỜNG KHI CHẠM MẶT: xe có thứ tự cao hơn (đi trước) được quyền; xe kia (hoặc xe đang đứng chắn)
 *     né sang ô trống gần nhất ngoài đường của xe ưu tiên, chờ nó qua rồi đi tiếp – giống kiến không mang mồi
 *     tránh sang bên cho kiến mang mồi.
 *  6. KHÔNG VÒNG LẶP: mỗi xe chỉ có MỘT nguồn lệnh (lưới) trong lúc này; các luật cũ bỏ qua xe đang đi theo lưới.
 *     Kẹt 4 s → tính lại đường; 10 s → xét nhường; 60 s không tiến → báo người, không lặp vô hạn.
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SwarmGrid = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const INF = 1e9, R_BODY = 0.105, INFL = R_BODY + 0.09, NEAR = 0.32, ROBOT_R = 0.32, ROBOT_SOFT = 0.6;

  /* ---------- 1. Lưới chiếm chỗ ---------- */
  function build(H, sim) {
    const B = sim.sc.bounds || { x0: -4, x1: 4, y0: -3, y1: 3 };
    let x0 = B.x0, x1 = B.x1, y0 = B.y0, y1 = B.y1;
    for (const q of Object.values(H.ROOMS)) { x0 = Math.min(x0, q.rect[0]); x1 = Math.max(x1, q.rect[1]); y0 = Math.min(y0, q.rect[2]); y1 = Math.max(y1, q.rect[3]); }
    let cs = 0.1; while (((x1 - x0) / cs) * ((y1 - y0) / cs) > 90000) cs += 0.05;
    const nx = Math.ceil((x1 - x0) / cs), ny = Math.ceil((y1 - y0) / cs), N = nx * ny;
    const occ = new Uint8Array(N), near = new Uint8Array(N);
    const obs = sim.allObstacles().filter(o => o.kind !== "mover" && !o.proxy);
    for (const o of obs) {
      const cyl = o.kind === "cyl", hx = cyl ? o.r : o.hx, hy = cyl ? o.r : o.hy, m = INFL + NEAR;
      const i0 = Math.max(0, Math.floor((o.x - hx - m - x0) / cs)), i1 = Math.min(nx - 1, Math.ceil((o.x + hx + m - x0) / cs));
      const j0 = Math.max(0, Math.floor((o.y - hy - m - y0) / cs)), j1 = Math.min(ny - 1, Math.ceil((o.y + hy + m - y0) / cs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + 0.5) * cs, y = y0 + (j + 0.5) * cs;
        const d = cyl ? Math.hypot(x - o.x, y - o.y) - o.r : Math.hypot(Math.max(0, Math.abs(x - o.x) - hx), Math.max(0, Math.abs(y - o.y) - hy));
        const k = j * nx + i; if (d < INFL) occ[k] = 1; else if (d < INFL + NEAR) near[k] = 1;
      }
    }
    // ngoài mọi phòng = cấm (bản đồ có thể có khoảng trống ngoài tường bao)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * cs, y = y0 + (j + 0.5) * cs; if (!H.roomAt(x, y)) occ[j * nx + i] = 1; }
    return { x0, y0, cs, nx, ny, occ, near };
  }
  const cellOf = (g, x, y) => { const i = Math.floor((x - g.x0) / g.cs), j = Math.floor((y - g.y0) / g.cs); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; };
  const ctr = (g, k) => ({ x: g.x0 + (k % g.nx + 0.5) * g.cs, y: g.y0 + (Math.floor(k / g.nx) + 0.5) * g.cs });

  /* ---------- 2. Dijkstra (heap nhị phân) ---------- */
  function dijkstra(g, src, extra, stopAt) {        // heap nhị phân trên mảng số (không tạo mảng tạm mỗi bước → nhanh hơn nhiều, kết quả y hệt)
    const nx = g.nx, ny = g.ny, N = nx * ny, dist = new Float64Array(N).fill(INF), prev = new Int32Array(N).fill(-1);
    let cap = 1024, hk = new Int32Array(cap), hd = new Float64Array(cap), n = 0;
    const push = (k, d) => { if (n === cap) { cap *= 2; const a = new Int32Array(cap), b = new Float64Array(cap); a.set(hk); b.set(hd); hk = a; hd = b; }
      let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hk[i] = hk[p]; hd[i] = hd[p]; i = p; } hk[i] = k; hd[i] = d; };
    for (const s of [].concat(src)) if (s >= 0) { dist[s] = 0; push(s, 0); }
    const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DW = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    const occ = g.occ, near = g.near, mem = g.mem, esc = extra && extra.esc, block = extra && extra.block, soft = extra && extra.soft;
    while (n) {
      const k = hk[0], d = hd[0]; n--;
      if (n) { const lk = hk[n], ld = hd[n]; let i = 0; for (;;) { const l = 2 * i + 1; if (l >= n) break; const r = l + 1, m = r < n && hd[r] < hd[l] ? r : l; if (hd[m] >= ld) break; hk[i] = hk[m]; hd[i] = hd[m]; i = m; } hk[i] = lk; hd[i] = ld; }
      if (d > dist[k]) continue; if (k === stopAt) break;
      const i = k % nx, j = (k / nx) | 0;
      for (let q = 0; q < 8; q++) {
        const di = DI[q], dj = DJ[q], a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const m = b * nx + a; let c = DW[q];
        if (occ[m]) { if (!(esc && esc[m])) continue; c *= 30; }       // chỉ đi xuyên ô cấm khi đang bị ép sát vật (thoát ra)
        if (di && dj && (occ[j * nx + a] || occ[b * nx + i]) && !esc) continue;   // không cắt góc
        if (near[m]) c *= 2.5;
        if (mem && mem[m]) c += mem[m];                    // ký ức: ô từng va chạm/kẹt đắt hơn (kyuc.js)
        if (block && block[m]) continue; if (soft && soft[m]) c += soft[m];
        const nd = d + c; if (nd < dist[m]) { dist[m] = nd; prev[m] = k; push(m, nd); }
      }
    }
    return { dist, prev };
  }
  function disk(g, arr, x, y, r, val) {
    const c = Math.ceil(r / g.cs), ci = Math.floor((x - g.x0) / g.cs), cj = Math.floor((y - g.y0) / g.cs);
    for (let j = cj - c; j <= cj + c; j++) for (let i = ci - c; i <= ci + c; i++) {
      if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue; const p = ctr(g, j * g.nx + i), d = Math.hypot(p.x - x, p.y - y);
      if (d <= r) arr[j * g.nx + i] = Math.max(arr[j * g.nx + i], typeof val === "function" ? val(d) : val);
    }
  }
  /** Đường từ a tới b, tránh các xe `others` ({x,y}); hard=false → xe khác chỉ là chi phí mềm */
  function plan(g, a, b, others, hard = true) {
    const N = g.nx * g.ny, block = hard ? new Uint8Array(N) : null, soft = new Float32Array(N), esc = new Uint8Array(N);
    for (const o of others || []) { if (hard && Math.hypot(o.x - b.x, o.y - b.y) > ROBOT_R) disk(g, block, o.x, o.y, Math.min(ROBOT_R, Math.max(0.12, Math.hypot(o.x - a.x, o.y - a.y) - 0.14)), 1); disk(g, soft, o.x, o.y, ROBOT_SOFT, d => hard ? 3 : 40 * (1 - d / ROBOT_SOFT) + 3); }   // xe khác đứng sát mình: thu nhỏ vùng cấm để còn đường lùi ra
    disk(g, esc, a.x, a.y, 0.3, 1); if (block) disk(g, block, a.x, a.y, 0.15, 0);
    let s = cellOf(g, a.x, a.y), t = cellOf(g, b.x, b.y); if (s < 0 || t < 0) return null;
    if (block) { const c = Math.ceil(0.15 / g.cs); for (let dj = -c; dj <= c; dj++) for (let di = -c; di <= c; di++) { const k = s + dj * g.nx + di; if (k >= 0 && k < N) block[k] = 0; } }
    if (g.occ[t]) { t = nearestFree(g, b); if (t < 0) return null; }
    const { dist, prev } = dijkstra(g, s, { block, soft, esc }, t); if (dist[t] >= INF) return null;
    const cells = []; for (let k = t; k >= 0; k = prev[k]) cells.push(k); cells.reverse();
    const pts = cells.map(k => ctr(g, k)); pts[pts.length - 1] = g.occ[cellOf(g, b.x, b.y)] ? pts[pts.length - 1] : { x: b.x, y: b.y };
    const out = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (acc >= 0.25 || i === pts.length - 1) { out.push(pts[i]); acc = 0; } }
    out.len = dist[t] * g.cs; return out;
  }
  function nearestFree(g, p) {
    const s = cellOf(g, p.x, p.y); if (s < 0) return -1; if (!g.occ[s]) return s;
    for (let r = 1; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const k = s + dj * g.nx + di; if (k >= 0 && k < g.occ.length && !g.occ[k]) return k; }
    return -1;
  }
  const pathLen = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return s; };
  const distToPath = (p, x, y) => { let m = INF; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L)); m = Math.min(m, Math.hypot(a.x + t * dx - x, a.y + t * dy - y)); } return p.length === 1 ? Math.hypot(p[0].x - x, p[0].y - y) : m; };

  /* ---------- 3. Gắn vào Swarm ---------- */
  function install(SwarmClass) {
    const P = SwarmClass.prototype;
    P.gridOf = function () { if (!this.grid || this.grid.key !== this.H.KEY + "|" + this.gridStamp) { this.grid = build(this.H, this.robots[0].sim); this.grid.key = this.H.KEY + "|" + this.gridStamp; } return this.grid; };
    P.gridReset = function () { this.gridStamp = (this.gridStamp || 0) + 1; this.grid = null; for (const r of this.robots) { r.gp = null; } this.gridQ = null; this.doorTok = {}; };
    P.othersOf = function (r) { return this.robots.filter(o => o !== r).map(o => ({ x: o.sim.x, y: o.sim.y })); };

    /** Giao cho xe r đi tới p bằng lưới. opts: {why, rank, done(r), resume} */
    P.gridGo = function (r, p, opts = {}) {
      const g = this.gridOf(); r.nav.reset();
      let path = plan(g, r.sim, p, this.othersOf(r), true) || plan(g, r.sim, p, this.othersOf(r), false);
      if (!path) return false;
      r.gp = Object.assign({ goal: { x: p.x, y: p.y }, path, k: 0, t0: this.t, ref: { x: r.sim.x, y: r.sim.y, t: this.t }, replanT: this.t, rank: 0, why: "", wait: null, back: 0 }, opts, { path });
      return true;
    };
    /** Hành động bánh xe cho xe đang đi theo lưới (gọi mỗi bước 0,1 s) */
    P.gridAct = function (r) {
      const G = r.gp, s = r.sim; if (!G) return [0, 0];
      if (G.wait) return [0, 0];
      if (G.back > 0) { G.back--; return [0.5 * (G.bdir || -1), 0]; }
      if (s.bumped) {                                   // chạm: lùi XA vật vừa chạm (vật ở sau lưng thì tiến lên), không lùi đâm tiếp
        const o = s.hitObstacle, ox = o ? (o.kind === "cyl" || o.kind === "mover" ? o.x : Math.max(o.x - o.hx, Math.min(o.x + o.hx, s.x))) : s.x + Math.cos(s.yaw), oy = o ? (o.kind === "cyl" || o.kind === "mover" ? o.y : Math.max(o.y - o.hy, Math.min(o.y + o.hy, s.y))) : s.y + Math.sin(s.yaw);
        G.bdir = (ox - s.x) * Math.cos(s.yaw) + (oy - s.y) * Math.sin(s.yaw) > 0 ? -1 : 1; G.back = 4; G.replanT = -1; return [0.5 * G.bdir, 0]; }
      const p = G.path; if (!p || !p.length) return [0, 0];
      // điểm gần nhất phía trước + nhìn trước 0,35 m
      let best = G.k, bd = INF; for (let i = G.k; i < Math.min(p.length, G.k + 12); i++) { const d = Math.hypot(p[i].x - s.x, p[i].y - s.y); if (d < bd) { bd = d; best = i; } } G.k = best;
      const gg = this.gridOf(), cc = cellOf(gg, s.x, s.y), LA = cc >= 0 && (gg.near[cc] || gg.occ[cc]) ? 0.18 : 0.35;   // sát vật cản: nhìn gần, không cắt góc
      let j = best, acc = 0; while (j < p.length - 1 && acc < LA) { acc += Math.hypot(p[j + 1].x - p[j].x, p[j + 1].y - p[j].y); j++; }
      const T = p[j], dx = T.x - s.x, dy = T.y - s.y, dg = Math.hypot(G.goal.x - s.x, G.goal.y - s.y);
      if (dg < 0.15 || (j === p.length - 1 && Math.hypot(dx, dy) < 0.12)) { this.gridArrive(r); return [0, 0]; }
      let e = Math.atan2(dy, dx) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      const w = Math.max(-1, Math.min(1, 1.6 * e)), v = Math.abs(e) > 0.7 ? 0 : (LA > 0.3 ? 1 : 0.75) * (1 - Math.abs(e) / 0.7) * Math.min(1, dg / 0.4 + 0.35);   // chỗ thoáng chạy hết tốc, sát vật cản chậm lại
      if (s.safetyActive && Math.abs(e) <= 0.7) { G.sf = (G.sf || 0) + 1; if (G.sf > 15) { G.sf = 0; G.back = 5; G.replanT = -1; } } else G.sf = 0;   // siêu âm chặn phía trước quá lâu → lùi, tính lại
      return [v, w];
    };
    P.gridArrive = function (r) { const G = r.gp; r.gp = null; if (G && G.resume) { const R = G.resume; this.gridGo(r, R.goal, R); } else if (G && G.done) G.done(r); };

    /** Gọi mỗi 0,5 s: tính lại đường, cửa một làn, xếp hàng về, nhường khi chạm mặt, phát hiện kẹt */
    P.gridTick = function () {
      if (!this.gridOn) { for (const r of this.robots) r.gp = null; return; }
      const g = this.gridOf(), H = this.H, doors = H.DOORS || []; this.doorTok = this.doorTok || {};
      for (const r of this.robots) if (r.gp && (r.failed || r.batMode || r.nav.busy)) { r.gp = null; }   // có lệnh khác / hỏng / về sạc → lưới nhả ngay
      // (a) Hàng về trạm: lần lượt từng xe
      const Q = this.gridQ; if (Q && Q.list.length) {
        const prev = Q.last, ok = !prev || prev.failed || !prev.gp || Math.hypot(prev.sim.x - Q.from.x, prev.sim.y - Q.from.y) > 0.9 || this.t - Q.t > 15;
        if (ok) { const r = Q.list.shift(); if (!r.failed && !r.batMode) {
          Q.last = r; Q.from = { x: r.sim.x, y: r.sim.y }; Q.t = this.t;
          if (this.gridGo(r, r.home || this.base, { why: "Về trạm (thứ " + (Q.n - Q.list.length) + ")", rank: Q.n - Q.list.length, done: x => this.say(`🏠 ${x.name} đã về chỗ đỗ theo lưới.`) })) this.say(`🐜 ${r.name} xuất phát về trạm (lượt ${Q.n - Q.list.length}/${Q.n}) – xe gần lối ra đi trước.`);
          else { this.goHome(r); this.say(`⚠ ${r.name} lưới không tìm được đường → dùng cách cũ.`); } } }
      }
      // (b) Cửa một làn: xe đang cách cửa < 1 m chỉ được đi khi giữ thẻ cửa
      for (const d of doors) { const k = this.doorTok[d.id]; if (k != null) { const o = this.robots[k]; if (!o || !o.gp || o.failed || Math.hypot(o.sim.x - d.x, o.sim.y - d.y) > 1.0 && !(o.gp && this.pathNearDoor(o, d))) delete this.doorTok[d.id]; } }
      for (const r of this.robots) {
        const G = r.gp; if (!G || G.wait && G.wait.kind === "aside") continue;
        if (G.wait && G.wait.kind === "door") G.wait = null;
        const d = doors.find(d => Math.hypot(r.sim.x - d.x, r.sim.y - d.y) < 1.0 && this.pathNearDoor(r, d));
        if (d) { const k = this.doorTok[d.id];
          if (k == null) this.doorTok[d.id] = r.i;
          else if (k !== r.i && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) > 0.55) { G.wait = { kind: "door", by: k }; G.why2 = `Chờ ${this.robots[k].name} qua ${d.name}`; continue; } }
        G.why2 = "";
      }
      // (c) Tiến triển + tính lại đường
      for (const r of this.robots) {
        const G = r.gp; if (!G) continue;
        if (G.wait && G.wait.kind === "aside") { const o = this.robots[G.wait.for]; if (!o.gp || o.failed || distToPath(o.gp.path.slice(o.gp.k), r.sim.x, r.sim.y) > 0.6 || this.t - G.wait.t > 12) { G.wait = null; G.replanT = -1; } else continue; }
        if (G.wait) { G.ref = { x: r.sim.x, y: r.sim.y, t: this.t }; continue; }
        if (Math.hypot(r.sim.x - G.ref.x, r.sim.y - G.ref.y) > 0.2) { G.ref = { x: r.sim.x, y: r.sim.y, t: this.t }; G.stall = 0; }
        const still = this.t - G.ref.t;
        if (still > 45) { r.gpTry = (r.gpTry || 0) + 1;
          if (r.gpTry > 3) { this.say(`🆘 ${r.name} thử theo lưới 3 lần (mỗi lần 45 s) không tiến được → đứng yên chờ người gỡ (không lặp vô hạn).`); r.gp = null; continue; }
          this.say(`🧭 ${r.name} 45 s chưa thoát → lùi, tính lại đường bỏ qua xe đang đứng (lần ${r.gpTry}/3).`); G.ref = { x: r.sim.x, y: r.sim.y, t: this.t }; G.back = 10;
          const np = plan(g, r.sim, G.goal, this.othersOf(r), false); if (np) { G.path = np; G.k = 0; } G.replanT = this.t; continue; }
        if (this.t - G.replanT > 2 || still > 4 && this.t - G.replanT > 1.5 || G.replanT < 0) {
          G.replanT = this.t; const np = plan(g, r.sim, G.goal, this.othersOf(r), true) || plan(g, r.sim, G.goal, this.othersOf(r), false); if (np) { G.path = np; G.k = 0; }
        }
        if (still > 6) this.gridYield(r);
      }
    };
    P.pathNearDoor = function (r, d) { const p = r.gp && r.gp.path; if (!p) return false; for (let i = r.gp.k; i < Math.min(p.length, r.gp.k + 8); i++) if (Math.hypot(p[i].x - d.x, p[i].y - d.y) < 0.35) return true; return false; };
    /** LUẬT NHƯỜNG: r không tiến được. Tìm xe chắn đường gần nhất; xe nào thứ tự sau (hoặc đang đứng không) phải né sang bên. */
    P.gridYield = function (r) {
      const G = r.gp, rest = G.path.slice(G.k);
      const blk = this.robots.filter(o => o !== r && !o.failed && distToPath(rest.slice(0, 10), o.sim.x, o.sim.y) < 0.4).sort((a, b) => Math.hypot(a.sim.x - r.sim.x, a.sim.y - r.sim.y) - Math.hypot(b.sim.x - r.sim.x, b.sim.y - r.sim.y))[0];
      if (!blk) { if (!G.back) { G.back = 6; G.bdir = -1; G.replanT = -1; } return; }
      if (G.rank < 0) { if (!G.back) { G.back = 6; G.replanT = -1; } return; }
      if (blk.gp && !blk.gp.wait && blk.gp.rank > 0 && this.t - blk.gp.ref.t < 3 && (blk.gp.rank < G.rank || blk.gp.rank === G.rank && blk.i < r.i)) return;   // xe ưu tiên phía trước vẫn đang chạy → chỉ cần theo sau          // xe đang né thì không bắt xe khác né
      const rk = o => o.gp && o.gp.rank > 0 ? o.gp.rank : 99;                          // xe đứng không / đang né = thứ tự thấp nhất
      let loser = blk, winner = r;
      if (blk.gp && !blk.gp.wait && blk.gp.rank > 0 && (rk(blk) < rk(r) || rk(blk) === rk(r) && blk.i < r.i)) { loser = r; winner = blk; }
      if (loser.gp && (loser.gp.rank < 0 || loser.gp.wait && loser.gp.wait.kind === "aside") && this.t - (loser.gp.t0 || 0) < 10) return;   // xe kia đang né rồi: chờ nó né xong
      if (G.yN && G.yN.with === loser.i && this.t - G.yN.t > 12) { [loser, winner] = [winner, loser]; G.yN = null; }   // bắt né mà 12 s vẫn chưa thông → đổi vai: mình né
      else if (!G.yN || G.yN.with !== loser.i) G.yN = { with: loser.i, t: this.t };
      if (loser === r && G.rank < 0) return;
      const wp = winner.gp ? winner.gp.path.slice(winner.gp.k) : rest, spot = this.asideSpot(loser, wp);
      if (!spot) { if (!G.back) { G.back = 8; G.replanT = -1; } return; }
      const resume = loser.gp ? { goal: loser.gp.goal, why: loser.gp.why, rank: loser.gp.rank, done: loser.gp.done } : null;
      this.gridGo(loser, spot, { why: `Né cho ${winner.name} qua`, rank: -1, done: x => { if (x.gp) return; x.gp = { goal: { x: x.sim.x, y: x.sim.y }, path: [{ x: x.sim.x, y: x.sim.y }], k: 0, ref: { x: x.sim.x, y: x.sim.y, t: this.t }, replanT: this.t, rank: -1, why: `Đứng nhường ${winner.name}`, wait: { kind: "aside", for: winner.i, t: this.t }, done: resume ? (y => { y.gp = null; this.gridGo(y, resume.goal, resume); }) : null, aside: true }; } });
      this.say(`🐜 ${loser.name} né sang bên nhường ${winner.name} đi trước (${winner.gp && winner.gp.rank > 0 ? "xe về trước" : "xe đang có việc"}).`);
    };
    /** ô trống gần xe nhất, cách đường của xe ưu tiên ≥ 0,5 m, đi tới được */
    P.asideSpot = function (r, wp) {
      const g = this.gridOf(), others = this.othersOf(r), N = g.nx * g.ny, block = new Uint8Array(N);
      for (const o of others) disk(g, block, o.x, o.y, Math.min(ROBOT_R, Math.max(0.12, Math.hypot(o.x - r.sim.x, o.y - r.sim.y) - 0.14)), 1); const s = cellOf(g, r.sim.x, r.sim.y); if (s < 0) return null;
      const esc = new Uint8Array(N); disk(g, esc, r.sim.x, r.sim.y, 0.3, 1); disk(g, block, r.sim.x, r.sim.y, 0.18, 0);
      const { dist } = dijkstra(g, s, { block, esc });
      let best = null, bc = INF;
      for (let k = 0; k < N; k++) { if (dist[k] >= INF || g.occ[k] || dist[k] * g.cs > 3) continue; const p = ctr(g, k);
        if (distToPath(wp, p.x, p.y) < 0.5 || others.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 0.45)) continue;
        const c = dist[k] * g.cs + (g.near[k] ? 0.3 : 0); if (c < bc) { bc = c; best = p; } }
      return best;
    };
    /* LUẬT ONG: chỗ đứng quanh đồ vật. Điều kiện KHÔNG CHẮN NHAU: đường từ cửa tới chỗ mới không đi sát (< 0,45 m)
       chỗ của xe khác, và đường tới chỗ của các xe khác không đi sát chỗ mới → ai cũng ra/vào được bất kể thứ tự.
       Phòng hết chỗ thỏa điều kiện → đứng chờ ngoài cửa (ong không chen vào tổ đã kín). */
    P.gridRallySpot = function (r, o) {
      const g = this.gridOf(), H = this.H, h = this.mission.hunt, room = H.roomAt(o.x, o.y);
      const d = (H.DOORS || []).filter(d => d.side && d.side[room]).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
      if (!h.field) { const src = d ? cellOf(g, d.side[room].x, d.side[room].y) : cellOf(g, r.sim.x, r.sim.y); h.field = dijkstra(g, src >= 0 && g.occ[src] ? nearestFree(g, d.side[room]) : src, null); }
      const { dist, prev } = h.field, pathCells = c => { const out = []; for (let k = c, n = 0; k >= 0 && n < 2000; k = prev[k], n++) out.push(k); return out; };
      const near = (cells, p, m) => cells.some(k => { const q = ctr(g, k); return Math.hypot(q.x - p.x, q.y - p.y) < m; });
      h.spotPath = h.spotPath || {}; const taken = Object.entries(h.spots).filter(([n]) => n !== r.name).map(([n, p]) => ({ p, cells: h.spotPath[n] || pathCells(cellOf(g, p.x, p.y)) }));
      const hx = o.kind === "cyl" ? o.r : o.hx || 0.3, hy = o.kind === "cyl" ? o.r : o.hy || 0.3, edge = (x, y) => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) - o.r : Math.hypot(Math.max(0, Math.abs(x - o.x) - hx), Math.max(0, Math.abs(y - o.y) - hy));
      const i0 = Math.max(0, Math.floor((o.x - hx - 1.8 - g.x0) / g.cs)), i1 = Math.min(g.nx - 1, Math.ceil((o.x + hx + 1.8 - g.x0) / g.cs));
      const j0 = Math.max(0, Math.floor((o.y - hy - 1.8 - g.y0) / g.cs)), j1 = Math.min(g.ny - 1, Math.ceil((o.y + hy + 1.8 - g.y0) / g.cs));
      const cand = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * g.nx + i; if (g.occ[c] || dist[c] >= INF) continue; const p = ctr(g, c), e = edge(p.x, p.y);
        if (e < 0.3 || e > 1.7 || H.roomAt(p.x, p.y) !== room) continue;
        cand.push({ c, p, cost: e + (g.near[c] ? 0.5 : 0) + Math.hypot(p.x - r.sim.x, p.y - r.sim.y) * 0.02 });
      }
      cand.sort((a, b) => a.cost - b.cost);
      for (const { c, p } of cand) {
        if (taken.some(t => Math.hypot(t.p.x - p.x, t.p.y - p.y) < 0.6)) continue;
        const cells = pathCells(c);
        if (taken.some(t => near(cells, t.p, 0.45) || near(t.cells, p, 0.45))) continue;
        h.spotPath[r.name] = cells; return p;
      }
      if (d) { const other = Object.keys(d.side).find(k => k !== room), sp = d.side[other], ux = sp.x - d.x, uy = sp.y - d.y, L = Math.hypot(ux, uy) || 1, all = Object.values(h.spots);
        for (let a = 1.0; a <= 3.0; a += 0.2) for (const off of [0, 0.6, -0.6, 1.2, -1.2]) { const x = d.x + ux / L * a - uy / L * off, y = d.y + uy / L * a + ux / L * off, c = cellOf(g, x, y);
          if (c >= 0 && !g.occ[c] && !g.near[c] && H.roomAt(x, y) === other && !all.some(q => Math.hypot(q.x - x, q.y - y) < 0.6) && Math.abs(off) + a > 1.2) return { x, y, outside: true }; } }
      return null;
    };
    /** Về trạm theo hàng: sắp theo độ dài đường về (gần lối ra đi trước) */
    P.gridReturn = function (list) {
      const g = this.gridOf(); for (const r of list) { r.gp = null; r.nav.reset(); }
      const L = list.map(r => { const p = plan(g, r.sim, r.home || this.base, [], true); return { r, len: p ? p.len : INF }; }).sort((a, b) => a.len - b.len);
      this.gridQ = { list: L.map(x => x.r), n: L.length, last: null, from: null, t: this.t };
      this.say(`🐜 Về trạm theo hàng một (luật kiến): ${L.map(x => x.r.name).join(" → ")}. Xe sau chờ xe trước cách xa 0,9 m mới đi; mỗi cửa 1 xe.`);
    };
    P.gridBusy = function () { return this.gridOn && (this.robots.some(r => r.gp) || !!(this.gridQ && this.gridQ.list.length)); };
  }
  return { build, plan, dijkstra, install, cellOf, ctr };
});
