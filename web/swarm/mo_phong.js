/* Mô phỏng bầy xe Swarm Autobots chạy trong trình duyệt.
   Viết lại bằng JavaScript từ swarm_autobots/sim/core.py và runner.py, phương pháp "lpsi_pred" và "lpsi_zoh".
   Thuật toán: © 2021-2026 Maaz Ahmad Qureshi, Sehrish Gul, Hammad Liaqat, Saleem Aslam (giấy phép MIT, xem LICENSE).
   Bản JavaScript: NGUYỄN SỸ HIỆP, ICTU, Đại học Thái Nguyên.
   kiem_tra/doi_chieu.py so bản này với bản Python theo từng bước. */
(function (root) {
  "use strict";
  const DEG = Math.PI / 180, TAU = 2 * Math.PI, { cos, sin, hypot, min, max, abs, sqrt, floor } = Math;
  const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const clip = (x, a, b) => min(max(x, a), b);
  const C = {
    dt: 0.05, commEvery: 2, R: 0.12, mount: 0.10, vMax: 0.40, vMin: -0.05, wMax: 2.0, tauM: 0.15, vCruise: 0.20,
    rays: [-12, 0, 12, 60, -60].map(a => a * DEG), us: [0.02, 2.0], ir: [0.10, 0.80],
    d: 0.10, K: 1.0, tauStop: 1.0, tauElect: 1.5, backoff: 0.2, lam: 0.25, safe: 0.10,
    biasStd: 2 * DEG, compassStd: 1 * DEG, paceE0: 0.25, paceE1: 0.50, paceMin: 0.2, statusTimeout: 1.0
  };

  /* Bộ sinh số ngẫu nhiên có hạt giống: cùng hạt giống thì cùng bản đồ */
  function Rng(seed) {
    let s = seed >>> 0, spare = null;
    const u = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const n = () => {
      if (spare !== null) { const x = spare; spare = null; return x; }
      const r = sqrt(-2 * Math.log(1 - u())), a = TAU * u();
      spare = r * sin(a); return r * cos(a);
    };
    return { u, n, range: (a, b) => a + (b - a) * u(), int: k => floor(u() * k) };
  }

  /* Vị trí từng xe so với trưởng nhóm, trục x hướng tới */
  function formation(name, N, s = 0.5) {
    const off = [[0, 0]];
    if (name === "triangle") {
      for (let k = 1; off.length < N; k++) for (let j = 0; j < k && off.length < N; j++) off.push([-k * s, (j - (k - 1) / 2) * 2 * s]);
    } else {
      const stem = max(1, Math.round((N - 1) / 3));
      for (let k = 1; k <= stem; k++) off.push([-k * s, 0]);
      for (let i = 1; off.length < N; i++) for (const g of [-1, 1]) if (off.length < N) off.push([-stem * s - i * 0.8, g * i * s]);
    }
    return off.slice(0, N);
  }

  /* Tìm đường A* trên lưới 10 cm, vật cản phình thêm nửa bề rộng đội hình */
  function astar(W, H, obs, start, goal, infl, res = 0.1) {
    const nx = Math.ceil(W / res), ny = Math.ceil(H / res), occ = new Uint8Array(nx * ny);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const X = (i + 0.5) * res, Y = (j + 0.5) * res;
      let o = X < infl || X > W - infl || Y < infl || Y > H - infl;
      for (const [ox, oy, r] of obs) o = o || (X - ox) ** 2 + (Y - oy) ** 2 < (r + infl) ** 2;
      if ((X - start[0]) ** 2 + (Y - start[1]) ** 2 < (infl * 0.8) ** 2) o = false;
      occ[i * ny + j] = o ? 1 : 0;
    }
    const cell = (x, y) => min(nx - 1, max(0, Math.trunc(x / res))) * ny + min(ny - 1, max(0, Math.trunc(y / res)));
    const s = cell(...start), g = cell(...goal);
    occ[g] = 0;
    const gx = floor(g / ny), gy = g % ny, D = 1.4142;
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, D], [1, -1, D], [-1, 1, D], [-1, -1, D]];
    const gs = new Float64Array(nx * ny).fill(1e18), par = new Int32Array(nx * ny).fill(-1), closed = new Uint8Array(nx * ny), q = [];
    const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    const push = v => { let i = q.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (!less(q[i], q[p])) break; [q[i], q[p]] = [q[p], q[i]]; i = p; } };
    const pop = () => {
      const top = q[0], last = q.pop();
      if (q.length) { q[0] = last; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= q.length) break; if (c + 1 < q.length && less(q[c + 1], q[c])) c++; if (!less(q[c], q[i])) break; [q[i], q[c]] = [q[c], q[i]]; i = c; } }
      return top;
    };
    gs[s] = 0; push([0, s]);
    while (q.length) {
      const c = pop()[1];
      if (closed[c]) continue;
      if (c === g) break;
      closed[c] = 1;
      const cx = floor(c / ny), cy = c % ny;
      for (const [dx, dy, w] of nb) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= nx || y >= ny || occ[x * ny + y]) continue;
        const n = x * ny + y, ng = gs[c] + w;
        if (ng < gs[n]) { gs[n] = ng; par[n] = c; push([ng + hypot(gx - x, gy - y), n]); }
      }
    }
    if (par[g] < 0 && g !== s) return null;
    const cells = [g];
    while (cells[cells.length - 1] !== s) cells.push(par[cells[cells.length - 1]]);
    const pts = cells.reverse().map(c => [(floor(c / ny) + 0.5) * res, (c % ny + 0.5) * res]);
    pts[0] = start; pts[pts.length - 1] = goal;
    const free = (a, b) => {
      const n = max(2, Math.trunc(hypot(b[0] - a[0], b[1] - a[1]) / (res * 0.5)));
      for (let k = 0; k < n; k++) { const t = k / (n - 1); if (occ[cell(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))]) return false; }
      return true;
    };
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !free(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    const dense = [out[0]];
    for (let k = 1; k < out.length; k++) {
      const a = out[k - 1], b = out[k], n = max(1, Math.trunc(hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
      for (let m = 1; m <= n; m++) dense.push([a[0] + m / n * (b[0] - a[0]), a[1] + m / n * (b[1] - a[1])]);
    }
    return dense;
  }

  const FORMS = ["triangle", "Y"];

  class Swarm {
    /* o: form, loss (0..0.8), burst, unknown, seed, election, predict, both (sân đủ cho cả hai đội hình), init (dùng khi đối chiếu) */
    constructor(o = {}) {
      Object.assign(this, { N: 4, form: "Y", loss: 0.2, burst: 4, unknown: 0, seed: 1, election: true, predict: true, both: true, rng: null, init: null }, o);
      const N = this.N, tables = this.tables = FORMS.map(f => formation(f, N));
      const ext = this.both ? tables.flat() : tables[FORMS.indexOf(this.form)];
      const X = ext.map(p => p[0]), Y = ext.map(p => p[1]);
      this.x0 = min(...X); this.x1 = max(...X);
      this.W = max(7, 6 + 2 * (this.x1 - this.x0)); this.H = max(6, max(...Y) - min(...Y) + 3.5);
      this.rng = this.rng || Rng(this.seed);
      const m = this.init || this.makeMap();
      Object.assign(this, { obs: m.obs, unk: m.unk, path: m.path, goal: m.goal, all: m.obs.concat(m.unk) });
      const form = FORMS.indexOf(this.form), off = tables[form];
      this.formCmd = form; this.t = 0; this.step = 0; this.goalTime = Infinity; this.collisions = 0; this.sent = 0; this.lost = 0; this.yields = 0;
      this.robots = off.map((p, i) => {
        const x = m.start[0] + p[0], y = m.start[1] + p[1];
        return {
          i, x, y, th: 0, ex: x, ey: y, eth: 0, v: 0, w: 0, sv: m.sv[i], sw: m.sw[i], bias: m.bias[i], bad: false,
          alive: true, lead: i === 0, bel: 0, form, lastRx: 0, pkt: null, dead: new Array(N).fill(false), cand: Infinity, prog: 0, contact: false,
          rot: 0, bypDir: 0, bypLast: -1e9, bypAdv: 0, a: 0, statusErr: 0, statusT: -1e9, myErr: 0, r: [2, 0.8, 0.8], limited: false, stale: false, goneX: 0, goneY: 0
        };
      });
      const L = this.robots[0];
      for (const r of this.robots) r.pkt = [L.ex, L.ey, 0, 0, 0];
      this.links = [];
    }

    makeMap() {
      const g = this.rng, { W, H, N } = this, off = this.tables[FORMS.indexOf(this.form)];
      const xs = 0.6 + max(0, -this.x0) + 0.2, xg = W - 0.6 - max(0, this.x1) - 0.2;
      const start = [xs, H / 2 + g.range(-0.3, 0.3)], goal = [xg, H / 2 + g.range(-0.6, 0.6)];
      const b0 = xs + max(0, this.x1) + 0.7, b1 = xg + min(0, this.x0) - 0.7, half = max(...off.map(p => abs(p[1])));
      const nObs = Math.round(0.15 * max(0, b1 - b0) * (H - 1));
      let obs, path = null;
      for (let k = 0; k < 200 && !path; k++) {
        obs = [];
        for (let tr = 0; obs.length < nObs && tr < 2000; tr++) {
          const r = g.range(0.10, 0.22), x = g.range(b0, b1), y = g.range(0.5 + r, H - 0.5 - r);
          if (obs.every(([a, b, rb]) => hypot(x - a, y - b) > r + rb + 0.5)) obs.push([x, y, r]);
        }
        path = astar(W, H, obs, start, goal, C.R + 0.10 + half) || astar(W, H, obs, start, goal, C.R + 0.15);
      }
      const unk = [], cand = path.filter(p => p[0] > b0 && p[0] < b1);
      for (let tr = 0; unk.length < this.unknown && tr < 500 && cand.length; tr++) {
        const k = g.int(cand.length), r = g.range(0.10, 0.18), lat = g.range(-1, 1) * (half + 0.2);
        const p = cand[min(k + 2, cand.length - 1)], q = cand[max(k - 2, 0)], dx = p[0] - q[0], dy = p[1] - q[1], n = hypot(dx, dy) + 1e-9;
        const x = cand[k][0] - lat * dy / n, y = cand[k][1] + lat * dx / n;
        if (abs(lat) >= 0.35 && obs.concat(unk).every(([a, b, rb]) => hypot(x - a, y - b) > r + rb + 0.45)) unk.push([x, y, r]);
      }
      const many = f => Array.from({ length: N }, f);
      return { start, goal, obs, unk, path, sv: many(() => g.range(0.96, 1)), sw: many(() => g.range(0.75, 0.95)), bias: many(() => C.biasStd * g.n()) };
    }

    /* Vị trí được giao của xe i theo hệ của trưởng nhóm mà nó tin */
    slot(r) {
      if (r.lead) return [0, 0];
      const f = this.tables[r.form], a = f[r.i], b = f[r.bel];
      return [a[0] - b[0], a[1] - b[1]];
    }

    sense() {
      const g = this.rng, rs = this.robots;
      const T = rs.map(r => !r.alive ? [2, 2, 2, 2, 2] : C.rays.map(beta => {
        const dx = cos(r.th + beta), dy = sin(r.th + beta), ox = r.x + C.mount * dx, oy = r.y + C.mount * dy;
        let best = Infinity;
        const hit = (cx, cy, R) => {
          const px = ox - cx, py = oy - cy, b = px * dx + py * dy, cc = px * px + py * py - R * R, disc = b * b - cc;
          if (disc <= 0) return;
          const t = cc < 0 ? 0 : -b - sqrt(disc);
          if (t >= 0 && t < best) best = t;
        };
        for (const [cx, cy, R] of this.all) hit(cx, cy, R);
        for (const q of rs) if (q !== r && q.alive) hit(q.x, q.y, C.R);
        const tx = dx > 1e-9 ? (this.W - ox) / dx : dx < -1e-9 ? -ox / dx : Infinity, ty = dy > 1e-9 ? (this.H - oy) / dy : dy < -1e-9 ? -oy / dy : Infinity;
        return max(0, min(best, tx, ty));
      }));
      rs.forEach((r, i) => { const u = min(T[i][0], T[i][1], T[i][2]); r.r[0] = clip(u + g.n() * (0.005 + 0.01 * u), ...C.us); });
      rs.forEach((r, i) => { for (const k of [1, 2]) { const u = T[i][k + 2]; r.r[k] = clip(u + g.n() * (0.01 + 0.03 * u), ...C.ir); } });
    }

    /* Nhịp tim 10 lần mỗi giây; tin mất theo cụm (kênh Gilbert-Elliott) */
    comm() {
      const rs = this.robots, p = clip(this.loss, 0, 0.95), q = 1 / this.burst, s = p > 0 ? p * q / max(1 - p, 1e-6) : 0;
      for (const r of rs) { const u = this.rng.u(); r.bad = r.bad ? u > q : u < s; }
      const bc = rs.map(r => r.alive && r.lead);
      this.links = [];
      for (const r of rs) {
        if (!r.alive) continue;
        let js = -1;
        for (const l of rs) if (bc[l.i] && l !== r) {
          this.links.push({ from: l.i, to: r.i, ok: !r.bad });
          if (!r.lead) { this.sent++; if (r.bad) this.lost++; }
          if (!r.bad && js < 0) js = l.i;
        }
        if (js < 0) continue;
        if (r.lead && js < r.i) { r.lead = false; this.yields++; }
        if (r.lead) continue;
        if (js <= r.bel || r.dead[r.bel] || r.cand < Infinity) { r.bel = js; r.dead[js] = false; r.cand = Infinity; }
        if (js === r.bel) { const l = rs[js]; r.pkt = [l.ex, l.ey, l.eth, l.v, l.w]; r.form = this.formCmd; r.lastRx = this.t; }
      }
      for (const r of rs) if (r.alive && !r.lead) { const l = rs[r.bel]; if (!l.bad && l.lead) { r.statusErr = r.myErr; r.statusT = this.t; } }
    }

    /* Im 1,5 giây thì coi trưởng nhóm đã hỏng; xe số nhỏ nhất còn lại lên thay */
    elect() {
      if (!this.election) return;
      for (const r of this.robots) {
        if (!r.alive || r.lead) continue;
        if (this.t - r.lastRx > C.tauElect && r.cand === Infinity) {
          r.dead[r.bel] = true;
          let k = 0; for (let j = 0; j < r.i; j++) if (!r.dead[j]) k++;
          r.cand = this.t + k * C.backoff;
        }
        if (this.t >= r.cand) {
          r.lead = true; r.bel = r.i; r.cand = Infinity;
          let b = Infinity; this.path.forEach((p, k) => { const d = (p[0] - r.ex) ** 2 + (p[1] - r.ey) ** 2; if (d < b) { b = d; r.prog = k; } });
        }
      }
    }

    leaderCmd(r) {
      const P = this.path, D = k => hypot(P[k][0] - r.ex, P[k][1] - r.ey);
      let k = r.prog; while (k < P.length - 1 && D(k) > D(k + 1)) k++;
      r.prog = k;
      let j = k; while (j < P.length - 1 && D(j) < 0.5) j++;
      const dg = hypot(this.goal[0] - r.ex, this.goal[1] - r.ey);
      if (dg < 0.15 && k >= P.length - 3) return [0, 0, true];
      const a = r.a = wrap(Math.atan2(P[j][1] - r.ey, P[j][0] - r.ex) - r.eth);
      let v = abs(a) < Math.PI / 2 ? C.vCruise * max(0, cos(a)) : 0;
      v = min(v, 0.5 * dg + 0.05);
      const fresh = this.robots.filter(q => q !== r && this.t - q.statusT < C.statusTimeout);
      if (fresh.length) v *= clip(1 - (max(...fresh.map(q => q.statusErr)) - C.paceE0) / C.paceE1, C.paceMin, 1);
      let w = 2 * max(v, 0.08) * sin(a) / max(D(j), 0.2);
      if (abs(a) > Math.PI / 3) w = 1.2 * Math.sign(a);
      return [v, w, false];
    }

    /* Giới hạn tốc độ theo khoảng cách cảm biến đo được */
    limit(v, r) {
      const vmax = min(C.lam * (r.r[0] - C.safe) / C.dt, C.lam * (min(r.r[1], r.r[2]) - C.safe) / (C.dt * cos(C.rays[3])));
      return min(max(min(v, vmax), C.vMin), C.vMax);
    }

    control() {
      const cmds = [], t = this.t;
      let arrived = false;
      for (const r of this.robots) {
        if (!r.alive) { cmds.push([0, 0]); continue; }
        const age = t - r.lastRx, stale = r.stale = age > C.tauStop, tau = this.predict ? min(age, C.tauStop) : 0;
        /* Đoán trưởng nhóm đang ở đâu từ tin cuối cùng nghe được */
        let [xL, yL, thL, vL, wL] = r.pkt;
        if (this.predict) {
          const th1 = thL + wL * tau;
          if (abs(wL) < 1e-3) { xL += vL * tau * cos(thL); yL += vL * tau * sin(thL); }
          else { xL += vL / wL * (sin(th1) - sin(thL)); yL -= vL / wL * (cos(th1) - cos(thL)); }
          thL = wrap(th1);
        }
        const [fx, fy] = this.slot(r), cL = cos(thL), sL = sin(thL), ox = fx + C.d, ci = cos(r.eth), si = sin(r.eth);
        const px = xL + cL * ox - sL * fy, py = yL + sL * ox + cL * fy;
        const ex = px - (r.ex + C.d * ci), ey = py - (r.ey + C.d * si);
        const ux = vL * cL + wL * (-sL * ox - cL * fy) + C.K * ex, uy = vL * sL + wL * (cL * ox - sL * fy) + C.K * ey;
        r.tx = px - C.d * cL; r.ty = py - C.d * sL;
        r.myErr = hypot(r.tx - r.ex, r.ty - r.ey);
        let v0 = stale ? 0 : clip(ci * ux + si * uy, C.vMin, C.vMax), w = stale ? 0 : clip((-si * ux + ci * uy) / C.d, -C.wMax, C.wMax);
        if (r.lead) { let done; [v0, w, done] = this.leaderCmd(r); arrived = arrived || done; w = clip(w, -C.wMax, C.wMax); }
        let v = this.limit(v0, r);
        r.limited = abs(v - v0) > 1e-3;
        const blocked = v < 0.03 && v0 > 0.05, open = r.r[1] >= r.r[2] ? 1 : -1;
        /* Trưởng nhóm bị chặn: xoay tại chỗ về phía đường đi */
        const lb = r.lead && blocked;
        if (lb && r.rot === 0) r.rot = abs(r.a) > 0.05 ? Math.sign(r.a) : open;
        if (!(lb || r.r[0] < 0.25)) r.rot = 0;
        if (lb) w = r.rot * 0.8;
        /* Xe theo bị chặn: xoay ra rồi tiến một đoạn ngắn */
        const F = !r.lead && !stale, fb = F && blocked, recent = t - r.bypLast < 2;
        if (fb) {
          if (!recent) { const s = -si * ex + ci * ey; r.bypDir = abs(s) > 0.05 ? Math.sign(s) : open; }
          r.bypLast = t; w = r.bypDir * 0.8;
        }
        if (F && !fb && recent && r.bypAdv <= 0 && t - r.bypLast < C.dt * 1.5) r.bypAdv = 0.8;
        if (F && r.bypAdv > 0 && !fb) { v = min(0.15, this.limit(0.15, r)); w = 0; }
        r.bypAdv = max(r.bypAdv - C.dt, 0);
        cmds.push([v, w]);
      }
      if (arrived && this.goalTime === Infinity) this.goalTime = t + C.dt;
      return cmds;
    }

    physics(cmds) {
      const rs = this.robots, g = this.rng, k = C.dt / C.tauM, N = rs.length;
      const nv = [], nw = [], nc = [];
      for (let i = 0; i < N; i++) nv.push(g.n());
      for (let i = 0; i < N; i++) nw.push(g.n());
      for (let i = 0; i < N; i++) nc.push(g.n());
      const nx = rs.map((r, i) => {
        r.v += (clip(cmds[i][0], C.vMin, C.vMax) - r.v) * k; r.w += (clip(cmds[i][1], -C.wMax, C.wMax) - r.w) * k;
        const v = r.v * r.sv * (1 + 0.03 * nv[i]), w = r.w * r.sw * (1 + 0.05 * nw[i]), m = r.th + 0.5 * w * C.dt;
        return [r.x + v * C.dt * cos(m), r.y + v * C.dt * sin(m), wrap(r.th + w * C.dt)];
      });
      rs.forEach((r, i) => {
        if (!r.alive) return;
        const [x, y, th] = nx[i], R = C.R;
        const hit = rs.some((q, j) => j !== i && q.alive && hypot(x - nx[j][0], y - nx[j][1]) < 2 * R) || this.all.some(o => hypot(x - o[0], y - o[1]) < R + o[2])
          || x < R || x > this.W - R || y < R || y > this.H - R;
        if (hit && !r.contact) this.collisions++;
        r.contact = hit;
        if (!hit) { r.x = x; r.y = y; r.th = th; }
        /* Xe tự ước vị trí bằng bộ đếm vòng bánh và la bàn */
        const cm = wrap(r.th + r.bias + C.compassStd * nc[i]), mid = r.eth + 0.5 * wrap(cm - r.eth), ve = hit ? 0 : r.v;
        r.ex += ve * C.dt * cos(mid); r.ey += ve * C.dt * sin(mid); r.eth = cm;
      });
      this.t += C.dt;
    }

    /* Một bước 0,05 giây. before(): việc xảy ra giữa bước, dùng khi đối chiếu */
    tick(before) {
      if (this.step % C.commEvery === 0) this.comm(); else this.links = [];
      this.elect(); this.sense();
      const cmds = this.control();
      if (before) before();
      this.physics(cmds); this.step++;
    }

    kill(i) { const r = this.robots[i]; if (!r.alive) return; r.goneX = r.x; r.goneY = r.y; r.alive = false; r.lead = false; r.v = r.w = 0; }
    setForm(name) { this.formCmd = FORMS.indexOf(name); for (const r of this.robots) if (r.lead && r.alive) r.form = this.formCmd; }
    leader() { return this.robots.find(r => r.alive && r.lead) || null; }
    /* Lệch thật của từng xe theo so với chỗ được giao */
    errors() {
      return this.robots.filter(r => r.alive && !r.lead).map(r => {
        const l = this.robots[r.bel];
        if (!l.alive) return null;
        const [a, b] = this.slot(r), c = cos(l.th), s = sin(l.th);
        return hypot(r.x - (l.x + c * a - s * b), r.y - (l.y + s * a + c * b));
      });
    }
    recovered() {
      const A = this.robots.filter(r => r.alive), e = this.errors();
      return A.some(r => r.lead) && A.every(r => r.bel === A[0].bel) && e.every(x => x !== null && x < 0.30);
    }
    formed() { return this.robots.every(r => !r.alive || r.lead || (r.form === this.formCmd && r.myErr < 0.10)); }
  }

  /* Chạy trọn một lượt không vẽ, đo như runner.py */
  function mission(o, failAt = null, maxTime = 90) {
    const s = new Swarm(o);
    let sq = 0, n = 0, rec = null, dead = false;
    while (s.t < maxTime && s.t < s.goalTime + 15) {
      s.tick(() => { if (failAt !== null && !dead && s.t >= failAt) { s.kill(0); dead = true; } });
      if (s.t > 3) for (const e of s.errors()) if (e !== null) { sq += e * e; n++; }
      if (dead && rec === null && s.t > failAt + 0.2 && s.recovered()) rec = s.t - failAt;
    }
    const last = s.errors();
    return { reached: s.goalTime < Infinity, rmse: sqrt(sq / max(n, 1)), recover: rec, collisions: s.collisions, final: last.length ? max(...last.map(e => e === null ? Infinity : e)) : 0, loss: s.sent ? s.lost / s.sent : 0 };
  }

  const api = { C, Rng, formation, astar, Swarm, mission, FORMS };
  if (typeof module !== "undefined") module.exports = api; else root.BayXe = api;
})(typeof self !== "undefined" ? self : this);
