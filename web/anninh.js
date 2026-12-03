/* =====================================================================
 * KỊCH BẢN AN NINH: người lạ đột nhập + phản ứng của bầy robot
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Người lạ (điều khiển ở đây, không theo lộ trình cố định):
 *   vào  → đi tới đồ có giá trị → lục lọi vài giây → sang chỗ khác …
 *   đuổi → khi có robot lại gần (< 1,3 m) có thể quay sang đuổi robot 4–5 s
 *   trốn → khi bị báo động lâu hoặc lục đủ 3 chỗ thì quay ra lối vào và biến mất
 *
 * Bầy robot (chỉ quan sát – báo – ghi hình, KHÔNG chạm vào người):
 *   phát hiện: camera (3 m, ±31°) hoặc lidar thấy vật lạ chuyển động (2,5 m, có tầm nhìn)
 *   chế độ "bám 2 m":  robot gần nhất đi theo, luôn giữ cách 2 m; 1 robot đứng xa (≤ 10 m) quay video;
 *                       robot còn lại canh lối ra (chỗ người lạ vào)
 *   chế độ "áp sát":   mọi robot (trừ robot quay video) vây quanh ở 1 m, bật còi + đèn
 *   bị đuổi:           robot bị đuổi chạy về trạm gần nhất, khi an toàn thì quay lại vai trò cũ
 * ===================================================================== */
(function (root) {
  "use strict";
  const LOOK = { shirt: 0x1D1F24, pants: 0x2E3138, hair: 0x111111 };
  const SPEED = { walk: 0.32, chase: 0.42, run: 0.5 };
  const D = { follow: 2.0, close: 1.0, watch: 10, chase: 1.3, flee: 1.6, safe: 3.0 };
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  function segBox(ax, ay, bx, by, o) {                 // đoạn AB có cắt hộp tường o không
    const dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - (o.x - o.hx)], [dx, (o.x + o.hx) - ax], [-dy, ay - (o.y - o.hy)], [dy, (o.y + o.hy) - ay]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
      const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t1 - t0 > 0.02;
  }

  class Security {
    constructor(H, sw, hooks) {
      this.H = H; this.sw = sw; this.hooks = hooks || {};
      this.I = null; this.mode = "bam"; this.canChase = true; this.sound = true;
      this.active = false; this.alarm = false; this.t = 0; this.recT = 0; this.shots = 0; this.shotT = 0; this.log = [];
    }
    say(msg, kind = "warn") { this.log.push({ t: this.t, msg }); if (this.log.length > 40) this.log.shift(); this.hooks.say && this.hooks.say(msg, kind); }
    get walls() { return this.sw.robots[0].sim.allObstacles().filter(o => o.kind === "wall"); }
    los(a, b) { return !this.walls.some(w => segBox(a.x, a.y, b.x, b.y, w)); }
    roomAt(p) { return this.H.roomAt(p.x, p.y); }
    free(p, m = 0.28) {                                   // điểm không nằm trong tường/đồ đạc
      const R = this.roomAt(p); if (!R) return false;
      return this.sw.robots[0].sim.allObstacles().every(o => o.kind === "mover" || o.proxy || (o.kind === "cyl"
        ? Math.hypot(p.x - o.x, p.y - o.y) > o.r + m : Math.abs(p.x - o.x) > o.hx + m || Math.abs(p.y - o.y) > o.hy + m));
    }
    clampRoom(p, room, m = 0.3) {
      const R = this.H.ROOMS[room]; if (!R) return p; const [x0, x1, y0, y1] = R.rect;
      return { x: Math.min(x1 - m, Math.max(x0 + m, p.x)), y: Math.min(y1 - m, Math.max(y0 + m, p.y)) };
    }
    /** đường đi qua các cửa: các điểm hai bên cửa rồi tới điểm đích */
    route(from, to) {
      const a = this.roomAt(from), b = this.roomAt(to); const legs = a && b ? this.H.planRooms(a, b) : [];
      return (legs || []).flatMap(L => [L.door.side[L.from], L.door.side[L.to]]).map(p => ({ x: p.x, y: p.y })).concat([{ x: to.x, y: to.y }]);
    }

    // ------------------------------------------------------------ người lạ
    spawn() {
      if (this.I) this.remove(true);
      const R = this.sw.robots, base = this.H.START, rooms = Object.keys(this.H.ROOMS).filter(k => !this.H.ROOMS[k].outdoor || true);
      let best = null, bs = -1;                             // vào từ cửa xa trạm và xa các robot nhất
      for (const d of this.H.DOORS) for (const k of Object.keys(d.side)) {
        const p = d.side[k], s = Math.min(dist(p, base), ...R.map(r => dist(p, r.sim)));
        if (s > bs && this.free(p, 0.2)) { bs = s; best = { x: p.x, y: p.y }; }
      }
      if (!best) { const k = rooms[rooms.length - 1]; best = Object.assign({}, this.H.ROOMS[k].center); }
      const I = this.I = { id: "nguoi_la", kind: "mover", model: "person", label: "Người lạ", r: 0.2, ext: true, look: LOOK,
        x: best.x, y: best.y, vx: 0, vy: 0, walk: 0, moving: false, entry: Object.assign({}, best), st: "vao", path: [], wait: 0, visits: 0, chase: null, chaseT: 0, cool: 0, heading: 0, alarmT: 0 };
      for (const r of R) r.sim.sc.obstacles.push(I);
      this.pickTarget();
      this.t = 0; this.recT = 0; this.shots = 0; this.shotT = 0; this.active = false; this.alarm = false; this.seenBy = null; this.log = [];
      for (const r of R) { r.sec = null; }
      this.say("🕵️ Người lạ đã đột nhập (mô phỏng) – bầy robot chưa biết, đang làm việc bình thường.", "info");
      this.hooks.rebuild && this.hooks.rebuild();
    }
    remove(silent) {
      if (!this.I) return;
      for (const r of this.sw.robots) { const L = r.sim.sc.obstacles, k = L.indexOf(this.I); if (k >= 0) L.splice(k, 1); r.sec = null; }
      this.I = null; this.active = false; this.alarm = false; this.beep(false);
      if (!silent) { this.say(`✅ Người lạ đã rời đi. Lưu ${this.shots} ảnh, ${Math.round(this.recT)} s video làm bằng chứng. Bầy robot về chỗ đỗ.`, "ok"); for (const r of this.sw.robots) if (!r.failed) this.sw.goHome(r); }
      this.hooks.rebuild && this.hooks.rebuild();
    }
    pickTarget() {
      const I = this.I, F = this.H.FURNITURE.filter(f => f.label && f.model !== "chair" && this.H.ROOMS[f.room]);
      for (let k = 0; k < 12; k++) {
        const f = F[Math.floor(Math.random() * F.length)], c = this.H.ROOMS[f.room].center, L = Math.hypot(c.x - f.x, c.y - f.y) || 1;
        const off = Math.max(f.hx || f.r || 0.3, f.hy || f.r || 0.3) + 0.35, p = { x: f.x + (c.x - f.x) / L * off, y: f.y + (c.y - f.y) / L * off };
        if (this.free(p, 0.18) && dist(p, I) > 1.2) { I.goal = f; I.path = this.route(I, p); I.st = I.st === "vao" ? "vao" : "di"; return; }
      }
      I.path = this.route(I, this.H.ROOMS[this.roomAt(I) || Object.keys(this.H.ROOMS)[0]].center); I.goal = null;
    }
    moveI(dt, sp) {
      const I = this.I, p = I.path[0]; if (!p) { I.moving = false; return true; }
      const dx = p.x - I.x, dy = p.y - I.y, d = Math.hypot(dx, dy);
      I.moving = true; I.walk += sp * dt; I.heading = Math.atan2(dy, dx);
      if (d < sp * dt + 0.02) { I.x = p.x; I.y = p.y; I.path.shift(); return !I.path.length; }
      I.x += dx / d * sp * dt; I.y += dy / d * sp * dt; return false;
    }
    stepIntruder(dt) {
      const I = this.I, R = this.sw.robots.filter(r => !r.failed);
      I.cool = Math.max(0, I.cool - dt); if (this.alarm) I.alarmT += dt;
      if (I.st !== "tron" && I.st !== "duoi" && (I.alarmT > 14 || I.visits >= 3)) {
        I.st = "tron"; I.path = this.route(I, I.entry); this.say(this.alarm ? "🏃 Người lạ bị còi báo động, bỏ chạy ra lối vào." : "🏃 Người lạ lục xong, đi ra lối vào.");
      }
      if (this.canChase && I.cool <= 0 && (I.st === "di" || I.st === "luc" || I.st === "vao")) {   // quay sang đuổi robot ở quá gần
        const near = R.filter(r => dist(r.sim, I) < D.chase && this.los(I, r.sim)).sort((a, b) => dist(a.sim, I) - dist(b.sim, I))[0];
        if (near && Math.random() < (this.alarm ? 0.6 : 0.35)) { I.st = "duoi"; I.chase = near; I.chaseT = 4 + Math.random() * 1.5; I.resume = I.goal; this.say(`⚠️ Người lạ quay sang đuổi ${near.name}!`); }
        else I.cool = 1.0;
      }
      switch (I.st) {
        case "vao": case "di":
          if (this.moveI(dt, SPEED.walk)) { I.st = "luc"; I.wait = 3 + Math.random() * 3; I.visits++; I.moving = false;
            if (I.goal && this.active) this.say(`👁️ Người lạ đang lục ${I.goal.label.toLowerCase()} (${this.H.ROOMS[I.goal.room].name.toLowerCase()}).`, "info"); }
          break;
        case "luc": I.moving = false; if ((I.wait -= dt) <= 0) this.pickTarget(); break;
        case "duoi": {
          const r = I.chase; I.chaseT -= dt;
          if (!r || r.failed || I.chaseT <= 0 || !this.los(I, r.sim)) { I.st = "di"; I.chase = null; I.cool = 6; this.pickTarget(); this.say("Người lạ thôi đuổi."); break; }
          const dx = r.sim.x - I.x, dy = r.sim.y - I.y, d = Math.hypot(dx, dy);
          I.moving = true; I.walk += SPEED.chase * dt; I.heading = Math.atan2(dy, dx);
          if (d > 0.42) { const p = { x: I.x + dx / d * SPEED.chase * dt, y: I.y + dy / d * SPEED.chase * dt }; if (this.roomAt(p)) { I.x = p.x; I.y = p.y; } }
          break;
        }
        case "tron":
          if (this.moveI(dt, SPEED.run)) { this.remove(false); return; }
          break;
      }
    }

    // ------------------------------------------------------------ bầy robot
    detect() {
      const I = this.I;
      for (const r of this.sw.robots) {
        if (r.failed) continue; const d = dist(r.sim, I);
        const cam = r.sim.sees(I.x, I.y, r.sim.cfg.cam_range), lid = d < 2.5 && this.los(r.sim, I);
        if (cam || lid) return { r, how: cam ? "camera + YOLO nhận ra “người”" : "lidar thấy vật chuyển động lạ", d };
      }
      return null;
    }
    engage(by) {
      this.active = true; this.seenBy = by.r.name;
      const room = this.H.ROOMS[this.roomAt(this.I)];
      this.say(`🚨 ${by.r.name} phát hiện NGƯỜI LẠ ở ${room ? room.name.toLowerCase() : "ngoài trời"} (${by.how}, cách ${by.d.toFixed(1)} m), không có thẻ UWB nhân viên.`, "bad");
      this.say("📨 Gửi ảnh + vị trí cho bảo vệ trực. Cả bầy dừng việc đang làm, chuyển sang chế độ an ninh.", "warn");
      const sw = this.sw; sw.mission = null; for (const c of sw.cmds || []) c.done = true;
      for (const r of sw.robots) if (!r.failed) r.nav.reset();
      this.setMode(this.mode, true);
    }
    setMode(m, quiet) {
      this.mode = m; this.alarm = m === "ap_sat" && !!this.I && this.active; this.beep(this.alarm);
      if (!quiet || this.active) this.say(m === "ap_sat" ? "📢 Chế độ ÁP SÁT: các robot vây quanh ở 1 m, bật còi + đèn; 1 robot đứng xa quay video." : "👣 Chế độ BÁM 2 m: 1 robot đi theo giữ 2 m, 1 robot đứng xa quay video, robot còn lại canh lối ra.", "info");
      for (const r of this.sw.robots) if (r.sec) r.sec.role = null;
    }
    /** chọn chỗ đứng xa nhất (≤ 10 m) mà vẫn nhìn thấy người lạ để quay video */
    watchPoint(r) {
      const I = this.I, now = this.t; if (r.sec.wp && now - r.sec.wpT < 1.5) return r.sec.wp;
      let best = null, bs = -1e9;
      for (const k of Object.keys(this.H.ROOMS)) {
        const [x0, x1, y0, y1] = this.H.ROOMS[k].rect;
        for (let x = x0 + 0.4; x <= x1 - 0.4; x += 0.5) for (let y = y0 + 0.4; y <= y1 - 0.4; y += 0.5) {
          const p = { x, y }, d = dist(p, I); if (d < 3 || !this.los(p, I) || !this.free(p)) continue;
          const s = Math.min(d, D.watch) - 0.25 * dist(p, r.sim);   // xa người lạ, nhưng không bắt robot đi quá xa
          if (s > bs) { bs = s; best = p; }
        }
      }
      r.sec.wp = best || { x: r.sim.x, y: r.sim.y }; r.sec.wpT = now; return r.sec.wp;
    }
    stations() {
      const sw = this.sw, L = [{ name: "trạm sạc", x: this.H.START.x, y: this.H.START.y }];
      if (sw.dock) L.push({ name: "đế sạc", x: sw.dock.x, y: sw.dock.y });
      for (const r of sw.robots) if (r.home) L.push({ name: "chỗ đỗ " + r.name, x: r.home.x, y: r.home.y });
      return L;
    }
    assign() {
      const I = this.I, R = this.sw.robots.filter(r => !r.failed);
      for (const r of R) r.sec = r.sec || { role: null };
      // bị đuổi → chạy về trạm gần nhất (ưu tiên trạm không nằm phía người lạ)
      for (const r of R) {
        const chased = I.st === "duoi" && I.chase === r && dist(r.sim, I) < D.flee + 1;
        if (chased && r.sec.role !== "chay") {
          const st = this.stations().map(s => ({ s, c: dist(s, r.sim) + (dist(s, I) < dist(r.sim, I) ? 3 : 0) })).sort((a, b) => a.c - b.c)[0].s;
          r.sec.prev = r.sec.role; r.sec.role = "chay"; r.sec.st = st; r.sec.safeT = 0;
          this.say(`↩️ ${r.name} bị đuổi → chạy về ${st.name} gần nhất (không chống trả). Ảnh và vị trí đã gửi đi trước.`, "warn");
        }
        if (r.sec.role === "chay") {
          r.sec.safeT = dist(r.sim, I) > D.safe && I.chase !== r ? r.sec.safeT + 0.5 : 0;
          if (r.sec.safeT >= 3) { r.sec.role = null; this.say(`${r.name} đã an toàn, quay lại nhiệm vụ.`, "info"); }
        }
      }
      const free = R.filter(r => r.sec.role !== "chay");
      if (!free.length) return;
      const byNear = free.slice().sort((a, b) => dist(a.sim, I) - dist(b.sim, I));
      let watcher = null;
      if (free.length >= 2) {                                // robot quay video: giữ người cũ nếu còn, không thì xe xa nhất
        watcher = free.find(r => r.sec.role === "quay") || byNear[byNear.length - 1];
      }
      for (const r of free) if (r !== watcher && r.sec.role === "quay") r.sec.role = null;
      if (watcher) watcher.sec.role = "quay";
      const rest = free.filter(r => r !== watcher);
      if (this.mode === "ap_sat") rest.forEach((r, k) => { r.sec.role = "vay"; r.sec.k = k; r.sec.n = rest.length; });
      else rest.forEach((r, k) => { r.sec.role = k === 0 ? "bam" : "chan"; });
    }
    desired(r) {
      const I = this.I, s = r.sec, room = this.roomAt(I);
      if (s.role === "chay") return { p: s.st, label: "Chạy về " + s.st.name };
      if (s.role === "quay") return { p: this.watchPoint(r), label: "Đứng xa quay video" };
      if (s.role === "chan") { const e = I.entry, a = Math.atan2(r.sim.y - e.y, r.sim.x - e.x); return { p: this.clampRoom({ x: e.x + 0.9 * Math.cos(a), y: e.y + 0.9 * Math.sin(a) }, this.roomAt(e) || room), label: "Canh lối ra" }; }
      const want = s.role === "vay" ? D.close : D.follow;
      let a = Math.atan2(r.sim.y - I.y, r.sim.x - I.x);
      if (s.role === "vay" && s.n > 1) {                      // chia đều vòng tròn quanh người lạ
        const lead = this.sw.robots.find(o => o.sec && o.sec.role === "vay" && o.sec.k === 0) || r;
        a = Math.atan2(lead.sim.y - I.y, lead.sim.x - I.x) + s.k * 2 * Math.PI / s.n;
      }
      let p = { x: I.x + want * Math.cos(a), y: I.y + want * Math.sin(a) };
      if (this.roomAt(p) !== room || !this.free(p, 0.22) || !this.los(p, I)) {   // điểm bị tường/đồ chắn: thử các hướng khác
        for (let k = 1; k <= 8; k++) for (const sg of [1, -1]) {
          const b = a + sg * k * Math.PI / 8, q = this.clampRoom({ x: I.x + want * Math.cos(b), y: I.y + want * Math.sin(b) }, room);
          if (this.free(q, 0.22) && this.los(q, I)) { p = q; k = 99; break; }
        }
      }
      return { p, label: s.role === "vay" ? "Áp sát 1 m + còi" : "Bám theo, giữ 2 m" };
    }
    goPoint(r, P, label) {
      const n = r.nav, here = this.roomAt(r.sim), there = this.roomAt(P); if (!here || !there) return;
      const bad = ["xong", "that_bai", "va_cham", "rong"].includes(n.phase);
      if (dist(r.sim, P) < 0.3) { if (n.busy && n.target && n.target.id === "an_ninh" && here === there) { n.phase = "xong"; } return; }
      if (here === there) {
        if (!n.target || n.target.id !== "an_ninh" || n.target.room !== there || n.phase !== "toi_vat") {
          n.room = here; n.target = { id: "an_ninh", isRoom: true, label, room: there, approach: P }; n.legs = []; n.setGoal(r.sim, P); n.set("toi_vat");
        } else if (dist(n.goal, P) > 0.15) { n.target.approach = P; n.target.label = label; n.setGoal(r.sim, P); }
        return;
      }
      if (!n.target || n.target.id !== "an_ninh" || n.target.room !== there || bad) {
        n.reset(); n.room = here; n.target = { id: "an_ninh", isRoom: true, label, room: there, approach: P };
        n.retries = 0; n.seen = []; n.searched = new Set(); n.avoid = new Set(); n.traps = []; n.side = 0; n.fallbackN = 0; n.legStuck = 0;
        n.set("plan", r.sim);
      } else { n.target.approach = P; n.target.label = label; if (n.phase === "toi_vat") n.setGoal(r.sim, P); }
    }
    /** gọi mỗi 0,1 s mô phỏng */
    tick(dt) {
      if (!this.I) return;
      this.t += dt; this.stepIntruder(dt); if (!this.I) return;
      if (!this.active) { const by = this.detect(); if (by) this.engage(by); else return; }
      if (Math.round(this.t * 10) % 5 === 0) this.assign();
      for (const r of this.sw.robots) {
        if (r.failed || !r.sec || !r.sec.role) continue;
        const g = this.desired(r); r.sec.goal = g.p; r.sec.label = g.label; this.goPoint(r, g.p, g.label);
      }
      const w = this.sw.robots.find(r => r.sec && r.sec.role === "quay");
      if (w && dist(w.sim, this.I) <= D.watch && this.los(w.sim, this.I)) { this.recT += dt; if (w.sim.sees(this.I.x, this.I.y, D.watch, Math.PI / 3)) { this.shotT = (this.shotT || 0) + dt; this.shots = Math.floor(this.shotT); } }   // 1 ảnh/giây khi người lạ nằm trong khung hình
    }
    /** robot đang đứng yên trong vai trò an ninh: quay mặt (camera) về phía người lạ */
    face(r) {
      if (!this.I || !this.active || !r.sec || !r.sec.role || r.sec.role === "chay") return [0, 0];
      const a = wrap(Math.atan2(this.I.y - r.sim.y, this.I.x - r.sim.x) - r.sim.yaw);
      return Math.abs(a) < 0.12 ? [0, 0] : [0, Math.sign(a) * Math.min(0.7, Math.abs(a) * 1.2)];
    }
    command(t) {
      t = norm(t);
      if (/\b(dung an ninh|ket thuc an ninh|go nguoi la|xoa nguoi la|het dot nhap)\b/.test(t)) { this.remove(false); return true; }
      if (/\b(co dot nhap|tha nguoi la|co nguoi la)\b/.test(t)) { this.spawn(); return true; }
      if (!this.I) return false;                            // chỉ khi đang có người lạ mới bắt các lệnh chế độ, không đụng lệnh cũ
      if (/\b(ap sat nguoi la|ap sat|bat coi)\b/.test(t)) { this.setMode("ap_sat"); return true; }
      if (/\b(bam theo nguoi la|bam theo|tat coi)\b/.test(t)) { this.setMode("bam"); return true; }
      return false;
    }

    // ------------------------------------------------------------ còi (WebAudio, tự tắt khi hết báo động)
    beep(on) {
      if (!on || !this.sound) { if (this.osc) { try { this.osc.stop(); } catch (e) { } this.osc = null; } return; }
      if (this.osc) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const ac = this.ac || (this.ac = new AC()), o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
        o.type = "square"; o.frequency.value = 880; lfo.frequency.value = 2.5; lg.gain.value = 260; lfo.connect(lg); lg.connect(o.frequency);
        g.gain.value = 0.035; o.connect(g); g.connect(ac.destination); o.start(); lfo.start(); this.osc = o; o.onended = () => lfo.stop();
      } catch (e) { }
    }

    // ------------------------------------------------------------ vẽ 2D
    draw2d(g, sx, sy, sl) {
      const I = this.I; if (!I) return;
      const now = Date.now() / 1000, pulse = 0.5 + 0.5 * Math.sin(now * 6), X = sx(I.x), Y = sy(I.y);
      g.save();
      if (this.active) {                                    // vòng 2 m / 1 m quanh người lạ
        g.setLineDash([5, 5]); g.lineWidth = 1.5; g.strokeStyle = "rgba(214,40,57,.55)";
        g.beginPath(); g.arc(X, Y, sl(this.mode === "ap_sat" ? D.close : D.follow), 0, 7); g.stroke(); g.setLineDash([]);
      }
      g.fillStyle = `rgba(214,40,57,${this.active ? 0.15 + 0.2 * pulse : 0.08})`; g.beginPath(); g.arc(X, Y, Math.max(10, sl(0.45)), 0, 7); g.fill();
      g.strokeStyle = "#D62839"; g.lineWidth = 2; g.beginPath(); g.arc(X, Y, Math.max(7, sl(0.22)), 0, 7); g.stroke();
      g.fillStyle = "#1D1F24"; g.beginPath(); g.arc(X, Y, Math.max(5, sl(0.16)), 0, 7); g.fill();
      g.font = "700 11px 'Be Vietnam Pro',system-ui,sans-serif"; g.textAlign = "center";
      const tag = I.st === "duoi" ? "Người lạ – đang đuổi!" : I.st === "tron" ? "Người lạ – bỏ chạy" : I.st === "luc" ? "Người lạ – lục đồ" : "Người lạ";
      const w = g.measureText(tag).width + 10; g.fillStyle = "rgba(255,255,255,.92)"; g.fillRect(X - w / 2, Y - sl(0.45) - 20, w, 16);
      g.fillStyle = "#D62839"; g.fillText(tag, X, Y - sl(0.45) - 8);
      if (this.active) for (const r of this.sw.robots) {
        if (r.failed || !r.sec || !r.sec.role) continue;
        const rx = sx(r.sim.x), ry = sy(r.sim.y), role = r.sec.role;
        if (role === "quay") { g.strokeStyle = "rgba(30,123,79,.8)"; g.lineWidth = 1.5; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(rx, ry); g.lineTo(X, Y); g.stroke(); g.setLineDash([]); }
        else if (role !== "chay") { g.strokeStyle = r.color; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.beginPath(); g.moveTo(rx, ry); g.lineTo(X, Y); g.stroke(); g.globalAlpha = 1; }
        if (role === "vay" && this.alarm) { g.strokeStyle = `rgba(214,40,57,${0.3 + 0.7 * pulse})`; g.lineWidth = 3; g.beginPath(); g.arc(rx, ry, Math.max(10, sl(0.28)) + 4 * pulse, 0, 7); g.stroke(); }
        const lab = role === "quay" ? `● REC ${Math.round(dist(r.sim, I) * 10) / 10} m` : role === "bam" ? `bám ${dist(r.sim, I).toFixed(1)} m` : role === "vay" ? "áp sát + còi" : role === "chan" ? "canh lối ra" : "↩ về trạm";
        g.font = "700 10px 'Be Vietnam Pro',system-ui,sans-serif"; const lw = g.measureText(lab).width + 8;
        g.fillStyle = "rgba(255,255,255,.92)"; g.fillRect(rx - lw / 2, ry + 12, lw, 14);
        g.fillStyle = role === "quay" ? "#1E7B4F" : role === "chay" ? "#B26B00" : "#0E1A2B"; g.fillText(lab, rx, ry + 23);
      }
      g.restore();
    }
    status() {
      if (!this.I) return "Chưa có người lạ.";
      if (!this.active) return "Người lạ đã vào nhà – bầy robot <b>chưa phát hiện</b>.";
      const R = this.sw.robots.filter(r => r.sec && r.sec.role).map(r => `<b style="color:${r.color}">${r.name}</b>: ${r.sec.label || ""}`);
      return `🚨 Phát hiện bởi ${this.seenBy} · ${this.mode === "ap_sat" ? "ÁP SÁT + còi" : "BÁM 2 m"}<br>${R.join("<br>")}<br>Bằng chứng: ${this.shots} ảnh, ${Math.round(this.recT)} s video`;
    }
  }
  root.SEC = { Security };
})(typeof self !== "undefined" ? self : this);
