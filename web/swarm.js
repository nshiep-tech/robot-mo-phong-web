/* =====================================================================
 * BẦY ROBOT TRONG NHÀ ẢO – nhiều xe, mỗi xe một bộ não PPO + bộ điều phối riêng
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Lớp 6 (phối hợp bầy):  giữ chỗ cửa hẹp + nhường đường theo số hiệu
 * Lớp 8 (liên lạc mesh): sóng suy giảm qua tường, không cần Wi-Fi;
 *                        trí nhớ đồ vật lan truyền qua các xe (gossip, nhiều bước)
 * Mỗi xe thấy các xe khác như vật cản di động (siêu âm, va chạm) – giống cấp 5.
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RobotSwarm = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const COLORS = ["#0B2545", "#D62839", "#1E7B4F", "#8A4FC9"];
  const NAMES = ["R1", "R2", "R3", "R4"];
  const R_PROXY = 0.17, LINK_DBM = -82, WALL_DB = 8;
  const NEAR_DOOR = 1.4, HOLD_MAX = 5, YIELD_D = 0.8;

  // Điểm xuất phát thêm cho R2..R4 theo từng bản đồ
  const STARTS = {
    nha3: [{ x: -3.0, y: -2.2, yaw: 0.8 }, { x: -3.0, y: 2.1, yaw: -0.8 }, { x: -0.9, y: 2.2, yaw: -2 }],
    nha5: [{ x: -5.6, y: 3.2, yaw: -0.6 }, { x: -3.9, y: -2.9, yaw: 0.6 }, { x: -1.6, y: 3.8, yaw: -1.6 }],
  };

  // Tín hiệu giữa 2 điểm: suy hao theo khoảng cách + mỗi tường 8 dB
  function segHitsBox(ax, ay, bx, by, o) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
    for (const [p, q] of [[-dx, ax - (o.x - o.hx)], [dx, o.x + o.hx - ax], [-dy, ay - (o.y - o.hy)], [dy, o.y + o.hy - ay]]) {
      if (p === 0) { if (q < 0) return false; continue; }
      const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return true;
  }
  function rssi(a, b, walls) {
    const d = Math.max(0.3, Math.hypot(a.x - b.x, a.y - b.y));
    let n = 0, att = 0; for (const w of walls) if (segHitsBox(a.x, a.y, b.x, b.y, w)) { n++; att += w.db || WALL_DB; }
    return { dbm: -40 - 30 * Math.log10(d) - att, walls: n };
  }

  class Swarm {
    constructor(H) { this.gridOn = true; this.radioOn = true; this.mission = null; this.env = { rooms: {} }; this.relayOn = true; this.cmds = []; this.cmdN = 0; this.pulses = []; this.beatT = 0; this.H = H; this.robots = []; this.base = null; this.links = []; this.doorLock = {}; this.events = []; this.t = 0; }

    /** primary = {sim, nav}: robot R1 có sẵn của lab; extras = [{sim, nav}] */
    setup(primary, extras) {
      this.robots = [primary].concat(extras).map((r, i) => Object.assign(r, {
        i, name: NAMES[i], color: COLORS[i], home: { x: r.sim.x, y: r.sim.y }, hold: 0, holdFor: 0, why: "", memT: {}, memSnap: JSON.stringify(r.nav.mem),
        bat: 100, batMode: null, batWait: false, odo: null,
      }));
      const s = this.H.START; this.base = { name: "Trạm", x: s.x - 0.5, y: s.y, memT: {}, mem: {} };
      this.dock = this.findDock(); this.qSpot = this.findDock(this.dock, 1.8, this.dock);
      for (const r of this.robots) if ((this.H.DOORS || []).some(d => Math.hypot(d.x - r.home.x, d.y - r.home.y) < 1.3)) {   // chỗ đỗ nằm ngay cửa → dời đi, không chắn lối đi chung
        const p = this.findDock(this.dock, 1.6, this.base); if (p && !(p.x === this.base.x && p.y === this.base.y)) r.home = p; } this.dockBy = null;
      this.doorLock = {}; this.links = []; this.events = []; this.t = 0; this.cmds = [];
      for (const r of this.robots) {                       // mỗi xe thấy các xe khác như vật cản di động
        r.sim.sc.obstacles = r.sim.sc.obstacles.filter(o => !o.proxy);
        r.proxies = this.robots.filter(o => o !== r).map(o => ({ kind: "mover", proxy: true, of: o.i, label: o.name, x: o.sim.x, y: o.sim.y, r: R_PROXY, vx: 0, vy: 0 }));
        r.sim.sc.obstacles.push(...r.proxies);
      }
    }
    get n() { return this.robots.length; }
    goHome(r) { if (r.home) this.goTo(r, r.home); else r.nav.command("quay về trạm", r.sim); }   // mỗi robot về chỗ đỗ riêng cạnh trạm
    /** về khu trạm và dừng đúng điểm p (chỗ đỗ, đế sạc, ô chờ) – kể cả khi đang đứng sẵn trong phòng có trạm */
    goTo(r, p) {
      if (!r.nav.command("quay về trạm", r.sim) || !r.nav.target) return false;
      r.nav.target.approach = { x: p.x, y: p.y }; if (r.nav.phase === "toi_vat") r.nav.setGoal(r.sim, r.nav.target.approach); return true;
    }
    say(msg) { this.events.push({ t: this.t, msg }); if (this.events.length > 60) this.events.shift(); }

    // Đồng bộ vị trí xe-đại-diện và người/mèo (người do R1 điều khiển)
    sync() {
      const main = this.robots[0].sim.sc.obstacles.filter(o => o.kind === "mover" && !o.proxy);
      for (const r of this.robots) {
        for (const p of r.proxies) { const o = this.robots[p.of].sim; p.x = o.x; p.y = o.y; p.vx = Math.cos(o.yaw) * 0.01; p.vy = Math.sin(o.yaw) * 0.01; }
        if (r.i === 0) continue;
        const mine = r.sim.sc.obstacles.filter(o => o.kind === "mover" && !o.proxy);
        mine.forEach((o, k) => { const m = main[k]; if (m) Object.assign(o, { x: m.x, y: m.y, vx: m.vx, vy: m.vy, pi: m.pi, walk: m.walk, moving: m.moving }); });
      }
    }

    doorOf(r) {
      const n = r.nav; if (!["toi_moc", "qua_cua", "tim_moc"].includes(n.phase)) return null;
      const L = n.legs && n.legs[n.leg]; return L ? L.door : null;
    }

    // Lớp 6: giữ chỗ cửa + nhường đường. Trả về true nếu xe r phải đứng chờ ở bước này
    coordinate(dt) {
      this.t += dt;
      for (const [id, k] of Object.entries(this.doorLock)) {          // nhả chỗ khi xe đã đi xa cửa
        const r = this.robots[k], d = this.H.DOORS.find(x => x.id === id);
        if (!r || !d || this.doorOf(r) !== d && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) > NEAR_DOOR) { delete this.doorLock[id]; if (r) this.say(`${r.name} đã qua ${d ? d.name : "cửa"}, nhả chỗ.`); continue; }
        if (!r.lp || r.lp.id !== id || Math.hypot(r.sim.x - r.lp.x, r.sim.y - r.lp.y) > 0.3) r.lp = { id, x: r.sim.x, y: r.sim.y, t: this.t };
        else if (this.t - r.lp.t > 8 || r.failed) {                     // QUY TẮC: xe giữ chỗ cửa mà 8 s không nhúc nhích (lạc, kẹt, hỏng) → mất chỗ, xe khác được qua
          delete this.doorLock[id]; r.lp = null; r.lockBanUntil = this.t + 12;
          this.say(`🚪 ${r.name} giữ chỗ ${d.name} nhưng 8 s không đi được → nhả chỗ cho xe khác qua trước.`); }
      }
      for (const r of this.robots) {
        r.why = ""; let wait = false;
        if (r.failed) { r.hold = false; r.why = "Hỏng"; continue; }
        if (r.gp) { r.hold = false; r.holdFor = 0; continue; }          // xe đang đi theo lưới: luật lưới tự xử lý (một nguồn lệnh, không đá nhau)
        const d = this.doorOf(r);
        if (d && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) < NEAR_DOOR + 0.4) {
          const k = this.doorLock[d.id];
          if (k === undefined && (r.lockBanUntil || 0) > this.t) { /* vừa bị tước chỗ: đứng ngoài, không giành lại ngay */ }
          else if (k === undefined) { this.doorLock[d.id] = r.i; this.say(`${r.name} giữ chỗ ${d.name} (mốc ${d.marker}).`); }
          else if (k !== r.i && r.batMode === "ve" && !this.robots[k].batMode && Math.hypot(this.robots[k].sim.x - d.x, this.robots[k].sim.y - d.y) > 0.5) {   // QUY TẮC: xe đang về sạc được ưu tiên qua cửa
            this.doorLock[d.id] = r.i; this.say(`🔋 ${r.name} đang về sạc → được ưu tiên qua ${d.name}, ${this.robots[k].name} chờ.`); }
          else if (k !== r.i) { wait = true; r.why = `Chờ ${this.robots[k].name} qua ${d.name}`; }
        }
        if (!wait) for (const o of this.robots) {                      // xe số nhỏ đi trước
          const oBat = o.batMode === "ve" && !r.batMode, rBat = r.batMode === "ve" && !o.batMode;   // xe về sạc: không nhường xe tuần tra; xe tuần tra nhường xe về sạc
          if (o === r || rBat || (o.i > r.i && !oBat) || !o.nav.busy || o.hold || o.failed) continue;   // không nhường robot đang đứng chờ (tránh kẹt chéo)
          const dx = o.sim.x - r.sim.x, dy = o.sim.y - r.sim.y, dd = Math.hypot(dx, dy);
          if (dd < YIELD_D && (dx * Math.cos(r.sim.yaw) + dy * Math.sin(r.sim.yaw)) / dd > 0.3) { wait = true; r.why = `Nhường đường cho ${o.name}`; break; }
        }
        if (wait) { r.holdFor += dt; if (r.holdFor > HOLD_MAX) { wait = false; r.why = "Chờ lâu: tự lách qua"; if (r.holdFor > HOLD_MAX + 3) r.holdFor = 0; } }
        else r.holdFor = 0;
        r.hold = wait;
      }
    }

    // Lớp 8: mạng mesh + lan truyền trí nhớ đồ vật (mỗi lần chỉ đi 1 bước nhảy)
    mesh() {
      const walls = this.H.WALLS, nodes = [this.base].concat(this.robots.filter(r => !r.failed && !r.radioDead).map(r => ({ r, name: r.name, x: r.sim.x, y: r.sim.y })));
      for (const r of this.robots) {                                    // ghi lại thời điểm xe tự cập nhật trí nhớ
        const snap = JSON.stringify(r.nav.mem);
        if (snap !== r.memSnap) { const old = JSON.parse(r.memSnap); for (const [id, v] of Object.entries(r.nav.mem)) if (old[id] !== v) r.memT[id] = this.t; r.memSnap = snap; }
      }
      this.links = [];
      if (this.radioOn !== false) for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
        const q = rssi(nodes[a], nodes[b], walls); if (q.dbm >= LINK_DBM) this.links.push([nodes[a], nodes[b], q.dbm]);
      }
      if (this.t - this.beatT > 1.5) { this.beatT = this.t; for (const [a, b] of this.links) this.pulses.push({ a, b, t0: this.t, dur: 0.9, kind: "pos" }); }
      this.pulses = this.pulses.filter(p => this.t - p.t0 < p.dur);
      const memOf = n => n.r ? n.r.nav.mem : n.mem, tOf = n => n.r ? n.r.memT : n.memT, upd = [];
      for (const [a, b] of this.links) for (const [x, y] of [[a, b], [b, a]]) {
        const tx = tOf(x), ty = tOf(y);
        for (const [id, t] of Object.entries(tx)) if (t > (ty[id] ?? -1)) upd.push([y, x, id, memOf(x)[id], t]);
      }
      this.deliver();
      if (this.mission && this.mission.mode === "kien") for (const [a, b] of this.links) if (a.r && b.r)   // kiến trao đổi bản đồ mùi khi gặp sóng
        for (const [x, y] of [[a.r, b.r], [b.r, a.r]]) for (const [q, t] of Object.entries(x.know || {})) if ((y.know[q] ?? -1) < t) y.know[q] = t;
      for (const [y, x, id, v, t] of upd) {
        const ty = tOf(y); if (t <= (ty[id] ?? -1)) continue;
        const mem = memOf(y), changed = mem[id] !== v; mem[id] = v; ty[id] = t;
        if (y.r) y.r.memSnap = JSON.stringify(mem);
        this.pulses.push({ a: x, b: y, t0: this.t, dur: 1.2, kind: "mem" });
        if (changed) {
          const f = this.H.FURNITURE.find(o => o.id === id), room = this.H.ROOMS[v];
          this.say(`${y.name} nhận tin qua ${x.name}: ${f ? f.label : id} giờ ở ${room ? room.name.toLowerCase() : v}.`);
        }
      }
    }
    /* Robot rảnh tự làm trạm tiếp sóng: khi một robot đang làm nhiệm vụ bị cắt khỏi trạm (không còn đường sóng
       nào, kể cả qua robot khác), một robot rảnh còn nối được với trạm sẽ tự đi tới phòng ở giữa đường. */
    relay() {
      if (this.n < 2) return;
      const adj = new Map(); for (const [a, b] of this.links) { (adj.get(a.name) || adj.set(a.name, []).get(a.name)).push(b.name); (adj.get(b.name) || adj.set(b.name, []).get(b.name)).push(a.name); }
      const seen = new Set([this.base.name]), q = [this.base.name];
      while (q.length) { const u = q.shift(); for (const v of adj.get(u) || []) if (!seen.has(v)) { seen.add(v); q.push(v); } }
      for (const r of this.robots) r.online = seen.has(r.name);
      if (!this.relayOn) return;
      for (const B of this.robots) {
        if (!(B.nav.busy || this.pending(B.i)) || B.online || this.robots.some(o => o.relayFor === B.i && o.nav.busy)) continue;   // đang có robot trên đường đi làm cầu
        const I = this.robots.filter(o => o !== B && !o.nav.busy && o.online && o.relayFor == null)
          .sort((a, b) => Math.hypot(a.sim.x - B.sim.x, a.sim.y - B.sim.y) - Math.hypot(b.sim.x - B.sim.x, b.sim.y - B.sim.y))[0];
        if (!I) continue;
        const home = this.H.roomAt(this.base.x, this.base.y), to = this.H.roomAt(B.sim.x, B.sim.y), legs = home && to ? this.H.planRooms(home, to) : null;
        if (!legs || !legs.length) continue;
        const rooms = [home].concat(legs.map(l => l.to));          // các phòng từ trạm tới robot mất sóng
        const used = this.robots.filter(o => o.relayFor === B.i && o.relayAt).map(o => rooms.indexOf(o.relayAt));
        const k = used.length ? Math.max(...used) + 1 : Math.max(1, Math.floor((rooms.length - 1) / 2));
        if (k >= rooms.length - 1 && used.length) continue;           // đã nối tới sát phòng robot đó
        const mid = rooms[Math.min(k, rooms.length - 1)], R = this.H.ROOMS[mid];
        if (I.nav.command("vào " + R.name.toLowerCase(), I.sim)) {
          I.relayFor = B.i; I.relayAt = mid; I.nav.target.approach = this.parkSpot(mid, I);   // đỗ sát tường, tránh cửa và lối đi
          this.say(`${B.name} mất sóng với trạm → ${I.name} tự đi tới ${R.name.toLowerCase()} làm trạm tiếp sóng (đỗ sát tường, không chắn lối).`);
        }
      }
      for (const I of this.robots) if (I.relayFor != null && !I.nav.busy && this.robots[I.relayFor] && !this.robots[I.relayFor].nav.busy && !this.pending(I.relayFor)) { I.relayFor = null; I.relayAt = null; }
    }
    /** Chỗ đỗ cho robot làm trạm tiếp sóng: trong phòng, cách tường 0,45 m, xa các cửa và đồ đạc nhất */
    parkSpot(room, I) {
      const R = this.H.ROOMS[room], [x0, x1, y0, y1] = R.rect, obs = I.sim.sc.obstacles.filter(o => o.kind !== "mover"), m = 0.45;
      const doors = this.H.DOORS.flatMap(d => [d, ...Object.values(d.side)]);
      let best = R.center, bs = -1;
      for (let x = x0 + m; x <= x1 - m + 1e-6; x += 0.15) for (let y = y0 + m; y <= y1 - m + 1e-6; y += 0.15) {
        const edge = Math.min(x - x0, x1 - x, y - y0, y1 - y); if (edge > m + 0.2) continue;            // chỉ xét chỗ sát tường
        if (obs.some(o => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) < o.r + 0.3 : Math.abs(x - o.x) < o.hx + 0.3 && Math.abs(y - o.y) < o.hy + 0.3)) continue;
        if (this.robots.some(o => o !== I && (Math.hypot(x - o.sim.x, y - o.sim.y) < 0.8 || (o.relayAt && o.nav.target && o.nav.target.approach && Math.hypot(x - o.nav.target.approach.x, y - o.nav.target.approach.y) < 0.8)))) continue;   // không đỗ trùng robot khác
        const dd = Math.min(...doors.map(d => Math.hypot(x - d.x, y - d.y))); if (dd > bs) { bs = dd; best = { x, y }; }
      }
      return best;
    }
    /* KHÁM PHÁ NHANH: chia các phòng cho cả bầy theo kiểu “đấu giá”. Mỗi vòng, cặp (robot, phòng) có
       tổng quãng đường nhỏ nhất được chọn → các robot tỏa ra các hướng khác nhau, không đi trùng.
       Mỗi phòng: vào → quét 360° (lidar vẽ bản đồ chung). Cuối cùng quay về trạm.
       Trả về [{k, text}] để gửi cho từng robot (đi qua mạng mesh hoặc trực tiếp). */
    explorePlan(back = true) {
      const H = this.H, rooms = Object.keys(H.ROOMS), cost = (a, b) => { if (a === b) return 0; const L = H.planRooms(a, b); return L ? L.reduce((s, l) => s + 1 + Math.hypot(H.ROOMS[l.to].center.x - l.door.x, H.ROOMS[l.to].center.y - l.door.y), 0) : 99; };
      const st = this.robots.map(r => ({ r, at: H.roomAt(r.sim.x, r.sim.y), used: 0, list: [] })), left = new Set(rooms);
      for (const s0 of st) if (left.has(s0.at)) { left.delete(s0.at); s0.list.push(s0.at); }   // phòng đang đứng: quét luôn
      while (left.size) {
        let best = null;
        for (const s0 of st) for (const q of left) { const c = s0.used + cost(s0.at, q); if (!best || c < best.c) best = { s0, q, c }; }
        best.s0.used = best.c; best.s0.at = best.q; best.s0.list.push(best.q); left.delete(best.q);
      }
      return st.filter(s0 => s0.list.length).map(s0 => ({ k: s0.r.i, rooms: s0.list,
        text: s0.list.map(q => `vào ${H.ROOMS[q].name.toLowerCase()}, quét`).join(", ") + (back ? ", quay về trạm" : "") }));
    }
    /* ================= NHIỆM VỤ KHÁM PHÁ: 2 cách tổ chức =================
       "tram": trạm chia phòng một lần (đấu giá); có sóng thì trạm chia lại phần của robot hỏng.
       "kien": không ai chỉ huy. Quét xong phòng nào, robot để lại "mùi" (dấu thời gian) ở phòng đó.
               Robot chỉ đọc được mùi của phòng mình đang đứng (như kiến ngửi mặt đất); có sóng thì
               trao đổi thêm những gì đã biết + phòng đang định tới. Rảnh thì tự chọn phòng "chưa có mùi"
               gần nhất (mỗi con lệch ngưỡng một chút để tỏa ra các hướng). Tới nơi thấy mùi mới → đổi việc. */
    /* ================= DO THÁM + TẬP TRUNG =================
       Cả bầy tỏa đi khám phá kiểu kiến để tìm 1 đồ vật (vị trí có thể đã bị dời, trí nhớ cũ không chắc đúng).
       Ai thấy trước (YOLO) thì báo; tin lan qua mạng mesh (hoặc khi gặp nhau nếu mất sóng). Robot biết tin
       thì bỏ việc, tới đứng quanh đồ vật (mỗi con một chỗ). Đủ người thì chờ N giây rồi cả bầy về trạm. */
    huntStart(objId, waitS = 10, back = true) {
      const f = this.H.FURNITURE.find(o => o.id === objId); this.missionStart("kien", back, true);
      this.mission.hunt = { id: objId, label: f ? f.label : objId, found: null, waitS, rallyT: null, spots: {}, endT: null };
      for (const r of this.robots) { r.knowHunt = false; r.rallied = false; }
      this.say(`🔎 Cả bầy đi do thám tìm ${this.mission.hunt.label}. Ai thấy trước sẽ gọi cả bầy tập trung, chờ ${waitS} s${back ? " rồi về trạm" : ""}.`);
    }
    rallySpot(r, o) {                                 // chỗ đứng quanh đồ vật: cách mép 0,5–1,3 m, không trùng robot khác
      const obs = r.sim.sc.obstacles.filter(x => x.kind !== "mover" && !x.proxy), taken = Object.values(this.mission.hunt.spots);
      let best = null, bs = 1e9;
      for (let k = 0; k < 24; k++) for (const d of [0.55, 0.85, 1.15]) {
        const a = k * Math.PI / 12, ex = (o.hx || o.r || 0.3) + d, ey = (o.hy || o.r || 0.3) + d, x = o.x + ex * Math.cos(a), y = o.y + ey * Math.sin(a);
        const RR = this.H.ROOMS[this.H.roomAt(o.x, o.y)].rect; if (x < RR[0] + 0.4 || x > RR[1] - 0.4 || y < RR[2] + 0.4 || y > RR[3] - 0.4) continue;   // cách tường ≥ 0,4 m
        if (this.H.roomAt(x, y) !== this.H.roomAt(o.x, o.y) || obs.some(q => q.kind === "cyl" ? Math.hypot(x - q.x, y - q.y) < q.r + 0.28 : Math.abs(x - q.x) < q.hx + 0.28 && Math.abs(y - q.y) < q.hy + 0.28)) continue;
        if (taken.some(p => Math.hypot(p.x - x, p.y - y) < 0.55)) continue;
        const c = Math.hypot(x - r.sim.x, y - r.sim.y) * 0.1 + d; if (c < bs) { bs = c; best = { x, y }; }
      }
      return best;
    }
    goRally(r) {
      const h = this.mission.hunt, o = r.sim.sc.obstacles.find(x => x.id === h.id); if (!o) return;
      if (this.gridOn && this.gridGo) {               // LƯỚI: chỗ đứng chừa lối đi (luật ong), đi theo đường lưới tránh xe khác
        const sp = this.gridRallySpot(r, o); r.knowHunt = true; r.antDone = true; r.antGoal = r.claim = null;
        if (sp) { h.spots[r.name] = sp; h.rk = (h.rk || 0) + 1; if (sp.outside) this.say(`🐝 Quanh ${h.label} đã chật → ${r.name} đứng chờ ngoài cửa, chừa lối đi.`);
          if (this.gridGo(r, sp, { why: sp.outside ? "Chờ ngoài cửa (phòng chật)" : "Tới chỗ tập trung", rank: h.rk })) return; delete h.spots[r.name]; }
      }
      const spot = this.rallySpot(r, o); r.knowHunt = true; r.antDone = true; r.antGoal = r.claim = null;
      if (!spot) { r.nav.command("tới " + h.label.toLowerCase(), r.sim); return; }
      h.spots[r.name] = spot; const room = this.H.roomAt(o.x, o.y);
      r.nav.reset(); if (r.nav.command("vào " + this.H.ROOMS[room].name.toLowerCase(), r.sim)) r.nav.target.approach = spot;
    }
    huntTick() {
      const M = this.mission, h = M && M.hunt; if (!h || h.endT != null) return;
      const live = this.robots.filter(r => !r.failed && !r.batMode);
      if (!h.found) for (const r of live) {
        const o = r.sim.sc.obstacles.find(x => x.id === h.id);
        if (o && r.sim.sees(o.x, o.y, 5)) {
          h.found = { by: r.name, t: this.t, room: this.H.roomAt(o.x, o.y) };
          this.say(`🎯 ${r.name} thấy ${h.label} ở ${this.H.ROOMS[h.found.room].name.toLowerCase()} sau ${(this.t - M.t0).toFixed(0)} s → gọi cả bầy tập trung.`);
          this.goRally(r); break;
        }
      }
      if (!h.found) {
        const all = Object.keys(this.H.ROOMS).every(q => this.env.rooms[q] && this.env.rooms[q].t >= M.t0);
        if (all || this.t - M.t0 > (this.limit || 300)) {        // quét hết / quá hạn mà không thấy → đồ không còn hoặc đã bị mang đi
          h.endT = this.t; this.say(`❓ ${all ? "Đã quét hết mọi khu" : "Quá thời hạn"} mà không thấy ${h.label} – có thể đồ đã bị lấy đi hoặc không còn. Cả bầy về trạm.`);
          if (this.gridOn && this.gridReturn) this.gridReturn(live); else { for (const r of live) { r.homeTry = 0; this.goHome(r); } this.homing = live.slice(); } this.mission = null;
        }
        return;
      }
      for (const r of live) if (!r.knowHunt) {                 // tự nhìn thấy đồ vật (không cần tin)
        const o = r.sim.sc.obstacles.find(x => x.id === h.id);
        if (o && r.sim.sees(o.x, o.y, 5)) { this.goRally(r); this.say(`👀 ${r.name} tự thấy ${h.label} → tới tập trung.`); }
      }
      for (const r of live) if (!r.knowHunt && live.some(o => o.knowHunt && this.linked(r, o))) {   // tin lan qua mạng; mất sóng thì phải gặp nhau
        this.goRally(r); this.say(`📣 ${r.name} nhận tin “${h.label} ở ${this.H.ROOMS[h.found.room].name.toLowerCase()}” → tới tập trung.`);
      }
      for (const r of live) if (r.knowHunt && !r.rallied && !r.nav.busy && !r.gp) { r.rallied = true; this.say(`🤝 ${r.name} đã tới chỗ tập trung.`); }
      const late = this.t - h.found.t > 180;                 // quá 3 phút không liên lạc được ai thì không chờ thêm
      if (h.rallyT == null && (live.every(r => r.rallied) || (late && live.some(r => r.rallied)))) {
        const miss = live.filter(r => !r.rallied).map(r => r.name); if (miss.length) this.say(`⏱ Quá 3 phút vẫn chưa liên lạc được ${miss.join(", ")} → bắt đầu chờ với ${live.length - miss.length} robot.`); h.rallyT = this.t; this.say(`🤝 Cả bầy (${live.length} robot) đã tập trung quanh ${h.label} sau ${(this.t - M.t0).toFixed(0)} s. Chờ ${h.waitS} s.`); }
      if (h.rallyT != null && this.t - h.rallyT >= h.waitS) {
        h.endT = this.t; this.say(`🏁 Hết ${h.waitS} s${M.back ? " → cả bầy quay về trạm" : ""}. Tổng thời gian ${(this.t - M.t0).toFixed(0)} s.`);
        if (M.back) { if (this.gridOn && this.gridReturn) this.gridReturn(live); else { for (const r of live) { r.homeTry = 0; this.goHome(r); } this.homing = live.slice(); } }
        this.mission = null;
      }
    }
    /* ================= CẢNH GIỚI =================
       Chia vùng (các phòng) cho từng robot. Mỗi robot tuần tra vùng mình: vào từng phòng, quét 360°, hết vòng thì
       nghỉ `period` giây rồi rà soát lại. Robot gửi “nhịp tim” qua mạng mesh. Robot hỏng / mất liên lạc quá 20 s /
       bị kẹt → robot còn sống ở gần nhất tự nhận thêm vùng đó (tuần tra 2 vùng). Robot quay lại được thì trả vùng. */
    guardStart(rooms, period = 30, adapt = true) {
      const H = this.H; rooms = rooms && rooms.length ? rooms : Object.keys(H.ROOMS);
      this.missionStart("tram", false, true); for (const r of this.robots) if (!r.failed) r.nav.reset();
      const live = this.robots.filter(r => !r.failed), st = live.map(r => ({ r, at: H.roomAt(r.sim.x, r.sim.y), used: 0, list: [] })), left = new Set(rooms);
      while (left.size) { let best = null; for (const s0 of st) for (const q of left) { const c = s0.used + this.roomCost(s0.at, q) + s0.list.length * 2; if (!best || c < best.c) best = { s0, q, c }; } best.s0.used = best.c; best.s0.at = best.q; best.s0.list.push(best.q); left.delete(best.q); }
      this.mission = { mode: "canh", adapt, t0: this.t, period, rooms, zones: {}, owner: {}, scans: 0, dup: 0, handled: new Set(), vps: [], vpT: {} };
      for (const q of rooms) this.viewpoints(q, live[0] || this.robots[0]).forEach((p, j) => this.mission.vps.push({ key: q + "#" + j, q, p }));
      for (const r of this.robots) { r.vpKnow = {}; r.vpClaim = null; }
      for (const s0 of st) { const r = s0.r; this.mission.zones[r.i] = s0.list.slice(); r.zone = s0.list.slice(); r.gi = 0; r.restUntil = 0; r.lost = false; r.lastLink = this.t; r.lastPhase = r.nav.phase; r.cover = [];
        for (const q of r.zone) this.mission.owner[q] = r.i; }
      this.say(`🛡 Cảnh giới ${rooms.length} khu (${this.mission.vps.length} điểm quan sát), rà lại mỗi ${period} s, chia việc ${adapt ? "THÍCH NGHI: robot tự chọn điểm lâu chưa ai xem nhất, vùng ban đầu chỉ là ưu tiên" : "CỐ ĐỊNH theo vùng"}: ` + st.map(s0 => `${s0.r.name}: ${s0.list.map(q => H.ROOMS[q].name).join(", ")}`).join(" · "));
    }
    guardTick() {
      const M = this.mission; if (!M || M.mode !== "canh") return; const H = this.H;
      const anyLink = this.links.length > 0;
      const reach = this.reachable();                                   // nghe được nhịp tim (nhiều bước) từ trạm hoặc từ đồng đội
      for (const r of this.robots) if (!r.failed && !r.radioDead && (reach.has(r.name) || this.links.some(([a, b]) => a.r === r || b.r === r))) r.lastLink = this.t;
      for (const r of this.robots) {                                   // ai mất nhịp tim?
        // chỉ coi là sự cố khi: hỏng, kẹt, hỏng bộ phát sóng; hoặc (nếu bật) mất liên lạc tự nhiên quá 60 s.
        // Robot chỉ khuất sóng sau tường vẫn sống và vẫn tự làm việc của mình → không giao việc của nó cho người khác.
        const gone = r.failed || r.stuck || r.radioDead || !!r.batMode || (this.offlineTakeover && anyLink && this.t - (r.lastLink ?? this.t) > 60);
        if (gone && !r.lost && M.adapt) { r.lost = true; r.vpClaim = null; this.say(`🛡 ${r.name} ${r.batMode ? "đi sạc pin" : r.failed ? "hỏng" : r.stuck ? "bị kẹt" : r.radioDead ? "hỏng bộ phát sóng" : "mất liên lạc quá 60 s"} → các robot còn lại tự dàn ra phủ phần của nó (không cần chia lại).`); }
        if (M.adapt) { if (r.lost && !gone) { r.lost = false; this.say(`🛡 ${r.name} đã quay lại → tham gia tuần tra tiếp.`); } continue; }
        if (gone && !r.lost && r.zone && r.zone.length) {
          r.lost = true;
          const takers = this.robots.filter(o => o !== r && !o.failed && !o.lost && !o.stuck && !o.batMode && o.online !== false && o.zone);
          const key = o => (o.zone.length ? 100 : 0) + Math.hypot(o.sim.x - r.sim.x, o.sim.y - r.sim.y);   // ưu tiên robot đang rảnh, rồi robot gần nhất
          const w = takers.sort((a, b) => key(a) - key(b))[0];
          const why = r.batMode ? "đi sạc pin" : r.failed ? "hỏng" : r.stuck ? "bị kẹt" : r.radioDead ? "hỏng bộ phát sóng" : "mất liên lạc quá 60 s";
          if (w) { const tag = w.zone.length ? "gần nhất" : "đang rảnh"; this.flash(r.zone, w, r); w.cover = w.cover.concat([{ from: r.i, rooms: r.zone.slice() }]); w.zone = w.zone.concat(r.zone); for (const q of r.zone) M.owner[q] = w.i;
            this.say(`🛡 ${r.name} ${why} → ${w.name} (${tag}) tiếp quản thêm vùng ${r.zone.map(q => H.ROOMS[q].name).join(", ")}, giờ canh ${w.zone.length} khu.`); r.zone = []; }
          else this.say(`⚠ ${r.name} ${why}, không còn robot nào tiếp quản được.`);
        }
        if (r.lost && !gone) {          // quay lại được → nhận lại vùng cũ
          const w = this.robots.find(o => o.cover && o.cover.some(c => c.from === r.i));
          if (w) { const c = w.cover.find(c => c.from === r.i); w.cover = w.cover.filter(x => x !== c); w.zone = w.zone.filter(q => !c.rooms.includes(q)); w.gi = 0;
            r.zone = c.rooms; for (const q of r.zone) M.owner[q] = r.i; this.say(`🛡 ${r.name} đã liên lạc lại → nhận lại vùng ${c.rooms.map(q => H.ROOMS[q].name).join(", ")} từ ${w.name}.`); }
          r.lost = false; r.gi = 0;
        }
      }
      if (M.adapt) return this.adaptTick();
      for (const r of this.robots) {                                    // tuần tra
        if (r.failed || r.stuck || r.batMode || !r.zone || !r.zone.length) continue;
        const room = H.roomAt(r.sim.x, r.sim.y);
        if (r.lastPhase === "quet" && r.nav.phase !== "quet" && room) this.markScan(r, room);
        r.lastPhase = r.nav.phase;
        if (r.nav.busy || this.t < (r.restUntil || 0)) continue;
        if (r.gi >= r.zone.length && !(r.vps && r.vps.length) && !r.scanNext) { r.gi = 0; r.restUntil = this.t + M.period; this.say(`🛡 ${r.name} rà xong ${r.zone.length} khu, nghỉ ${M.period} s rồi rà lại.`); continue; }
        if (r.scanNext) { r.scanNext = false; r.nav.command("quét", r.sim); continue; }   // tới điểm quan sát rồi mới quét
        if (!r.vps || !r.vps.length) { if (r.gi >= r.zone.length) continue; const q = r.zone[r.gi++]; r.vps = this.viewpoints(q, r).map(p => ({ q, p })); }
        const v = r.vps.shift(); if (r.nav.command(`vào ${H.ROOMS[v.q].name.toLowerCase()}`, r.sim)) { r.nav.target.approach = v.p; r.scanNext = true; }
      }
    }
    /* CẢNH GIỚI THÍCH NGHI – dùng được cho mọi bản đồ, mọi kiểu sự cố:
       mỗi điểm quan sát có "tuổi" = thời gian chưa ai xem. Robot rảnh chọn điểm có điểm số cao nhất
         điểm = tuổi − 8 × (quãng đường tới đó, m) + 40 nếu thuộc vùng ưu tiên của mình
       bỏ qua điểm robot khác (liên lạc được) đã nhận; nếu mọi điểm đều "trẻ" hơn chu kỳ rà soát thì đứng nghỉ.
       Robot biết tuổi các điểm qua lần quét của chính mình + trao đổi qua mạng mesh (mất sóng thì chỉ biết phần mình).
       → hành lang dài, phòng xa, robot hỏng… đều được xử lý chung bởi một luật: chỗ nào lâu chưa xem thì hút robot tới. */
    adaptTick() {
      const M = this.mission, H = this.H;
      for (const [a, b] of this.links) if (a.r && b.r) for (const [x, y] of [[a.r, b.r], [b.r, a.r]]) for (const [k, t] of Object.entries(x.vpKnow || {})) if ((y.vpKnow[k] ?? -1) < t) y.vpKnow[k] = t;
      for (const r of this.robots) {
        if (r.failed || r.stuck || r.batMode) continue;
        if (r.lastPhase === "quet" && r.nav.phase !== "quet" && r.vpClaim) {         // vừa quét xong 1 điểm
          const v = r.vpClaim; r.vpKnow[v.key] = this.t; M.vpT[v.key] = this.t; const room = H.roomAt(r.sim.x, r.sim.y); if (room) this.markScan(r, room); r.vpClaim = null;
        }
        r.lastPhase = r.nav.phase;
        if (r.nav.busy) continue;
        if (r.scanNext) { r.scanNext = false; r.nav.command("quét", r.sim); continue; }
        const mine = new Set(M.zones[r.i] || []), here = H.roomAt(r.sim.x, r.sim.y);
        const taken = new Set(this.robots.filter(o => o !== r && o.vpClaim && !o.failed && this.linked(r, o)).map(o => o.vpClaim.key));
        let best = null, bs = -1e9;
        for (const v of M.vps) {
          if (taken.has(v.key)) continue;
          const age = this.t - (r.vpKnow[v.key] ?? M.t0 - 60), cost = this.roomCost(here, v.q) + Math.hypot(v.p.x - r.sim.x, v.p.y - r.sim.y) * (v.q === here ? 1 : 0.3);
          const sc = age - 8 * cost + (mine.has(v.q) ? 40 : 0); if (sc > bs) { bs = sc; best = v; }
        }
        if (!best || this.t - (r.vpKnow[best.key] ?? M.t0 - 60) < M.period) { if (!r.resting) { r.resting = true; } continue; }   // mọi chỗ còn "mới" → nghỉ
        r.resting = false; r.vpClaim = best;
        const own = Object.entries(M.zones).find(([k, z]) => z.includes(best.q)), ok = own && this.robots[+own[0]];
        if (ok && ok !== r && (ok.failed || ok.lost || ok.stuck)) this.flash([best.q], r, ok);
        if (r.nav.command(`vào ${H.ROOMS[best.q].name.toLowerCase()}`, r.sim)) { r.nav.target.approach = best.p; r.scanNext = true; } else r.vpClaim = null;
      }
    }
    reachable() {                                     // tên các nút nối được (nhiều bước) với trạm
      const adj = new Map(); for (const [x, y] of this.links) { (adj.get(x.name) || adj.set(x.name, []).get(x.name)).push(y.name); (adj.get(y.name) || adj.set(y.name, []).get(y.name)).push(x.name); }
      const seen = new Set([this.base.name]), q = [this.base.name]; while (q.length) { const u = q.shift(); for (const v of adj.get(u) || []) if (!seen.has(v)) { seen.add(v); q.push(v); } } return seen;
    }
    /** ghi lại một lần chuyển giao việc để vẽ nổi bật trên bản đồ (6 s) */
    flash(rooms, to, from) { this.flashes = (this.flashes || []).filter(f => this.t - f.t < 6).concat(rooms.map(q => ({ q, to: to.i, from: from.i, t: this.t }))); to.changedT = this.t; }
    /** Mô tả việc hiện tại của 1 robot (cho bảng phân công) */
    taskOf(r) {
      const H = this.H, M = this.mission, n = r.nav;
      if (r.deadBat) return { txt: "🪫 Hết pin – đứng im", sub: "cần thay pin / kéo về trạm", bad: true };
      if (r.failed) return { txt: "💥 Hỏng – đứng yên", sub: "", bad: true };
      if (r.radioDead) return { txt: "📵 Hỏng sóng – vẫn chạy, không liên lạc được", sub: n.target ? "đang: " + (n.target.label || "") : "", bad: true };
      if (r.stuck) return { txt: "🪤 Bị kẹt – đang nghỉ", sub: "", bad: true };
      const B = this.batInfo(r); if (B && (r.batMode || r.batWait || B.txt[0] === "↪")) return { txt: B.txt, sub: r.batWait ? "về gấp khi pin ≤ " + this.batNeed(r).toFixed(1) + " %" : "", bad: B.bad };
      let sub = "";
      if (r.gp) return { txt: "🧭 " + (r.gp.why2 || (r.gp.wait && r.gp.wait.kind === "aside" ? r.gp.why : "") || r.gp.why), sub: "đi theo lưới (kiến/ong)" };
      if (this.gridQ && this.gridQ.list.includes(r)) return { txt: "⏳ Chờ lượt về trạm (" + (this.gridQ.n - this.gridQ.list.length + this.gridQ.list.indexOf(r) + 1) + "/" + this.gridQ.n + ")", sub: "luật kiến: một làn" };
      if (M && M.mode === "canh") {
        const zone = (M.adapt ? M.zones[r.i] : r.zone) || [];
        sub = (M.adapt ? "ưu tiên: " : "vùng: ") + (zone.map(q => H.ROOMS[q].name).join(", ") || "—") + (!M.adapt && r.cover && r.cover.length ? " (gồm vùng của " + r.cover.map(c => this.robots[c.from].name).join(", ") + ")" : "");
        if (r.vpClaim) return { txt: `→ ${H.ROOMS[r.vpClaim.q].name}${this.t - (r.vpKnow[r.vpClaim.key] ?? M.t0 - 60) > 0 ? ` (chưa xem ${Math.round(this.t - (r.vpKnow[r.vpClaim.key] ?? M.t0))} s)` : ""}`, sub };
        if (r.resting) return { txt: "Nghỉ – mọi chỗ còn mới", sub };
      }
      if (M && M.hunt) sub = "do thám: " + M.hunt.label;
      if (M && M.mode === "kien" && r.antGoal) return { txt: `🐜 → ${H.ROOMS[r.antGoal].name}`, sub };
      return { txt: (r.why ? r.why + " · " : "") + (n.target && n.busy ? (n.target.label || "") + " · " : "") + (H.PHASE[n.phase] || n.phase), sub };
    }
    /** Độ "cũ" của thông tin: tuổi lớn nhất và trung bình của các điểm quan sát (theo lần quét thật) */
    staleness() { const M = this.mission; if (!M || !M.vps) return null; const a = M.vps.map(v => this.t - (M.vpT[v.key] ?? M.t0)); return { max: Math.max(...a), avg: a.reduce((x, y) => x + y, 0) / a.length }; }
    /* Điểm quan sát trong 1 phòng để lidar/camera thấy hết: phòng nhỏ → giữa phòng; phòng dài > 5 m → 2–3 điểm
       chia đều theo chiều dài (mỗi điểm phủ ~4 m). Bỏ điểm trùng đồ đạc. */
    viewpoints(q, r) {
      const R = this.H.ROOMS[q], [x0, x1, y0, y1] = R.rect, w = x1 - x0, h = y1 - y0, n = Math.min(3, Math.max(1, Math.round(Math.max(w, h) / 4.2)));
      const obs = r.sim.sc.obstacles.filter(o => o.kind !== "mover" && !o.proxy), ok = (x, y) => !obs.some(o => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) < o.r + 0.35 : Math.abs(x - o.x) < (o.hx || 0) + 0.35 && Math.abs(y - o.y) < (o.hy || 0) + 0.35);
      const pts = [];
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n; let p = w >= h ? { x: x0 + f * w, y: R.center.y } : { x: R.center.x, y: y0 + f * h };
        if (!ok(p.x, p.y)) for (let d = 0.2; d < 1.6 && !ok(p.x, p.y); d += 0.2) for (const [dx, dy] of [[0, d], [0, -d], [d, 0], [-d, 0]]) if (ok(p.x + dx, p.y + dy)) { p = { x: p.x + dx, y: p.y + dy }; break; }
        pts.push(p);
      }
      return pts;
    }

    /* ================= PIN & TRẠM SẠC =================
       Hao pin: 0,02 %/s khi đứng (mạch điện, cảm biến) + hao theo quãng đường đã chạy (%/m), nhân hệ số batMul.
       < 10 %  → xin về sạc. Trạm trống → về ngay. Trạm có xe khác → VẪN LÀM NHIỆM VỤ (không bỏ vị trí cảnh giới).
       Ngưỡng nguy hiểm = pin vừa đủ chạy về trạm (quãng đường × hao/m × 1,3 + 1 %, tối thiểu 2 %) → về gấp,
         xe đang sạc phải nhường trạm (rời trạm, quay lại làm việc với số pin đang có).
       Sạc tới 100 % → quay lại nhiệm vụ cũ (nhiệm vụ bầy tự giao lại; lệnh riêng thì làm lại lệnh đã lưu).
       Hết sạch pin giữa đường → đứng im như robot hỏng. */
    halt(r) { const q = r.nav.room; r.nav.reset(); r.nav.room = q; }   // dừng việc nhưng vẫn nhớ mình đang ở phòng nào (khỏi định vị lại)
    findDock(not, dmin = 0.6, around) {               // around/dmin: tìm ô chờ cách đế ≥ dmin để xe chờ không chắn lối vào đế
      const H = this.H, b = around || this.base, ob = this.robots[0].sim.sc.obstacles.filter(o => !o.proxy && o.kind !== "mover"), walls = this.robots[0].sim.allObstacles ? this.robots[0].sim.allObstacles().filter(o => !o.proxy && o.kind !== "mover") : ob;
      const free = (x, y) => H.roomAt(x, y) && !walls.some(o => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) < o.r + 0.38 : Math.abs(x - o.x) < (o.hx || 0) + 0.38 && Math.abs(y - o.y) < (o.hy || 0) + 0.38)
        && !this.robots.some(r => Math.hypot(r.home.x - x, r.home.y - y) < 0.95) && !(not && Math.hypot(not.x - x, not.y - y) < 0.7) && !(dmin > 1 && (H.DOORS || []).some(d => Math.hypot(d.x - x, d.y - y) < 1.4));   // ô chờ không được nằm ở cửa
      for (let d = dmin; d < dmin + 2.4; d += 0.2) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, x = b.x + d * Math.cos(a), y = b.y + d * Math.sin(a); if (free(x, y)) return { x, y }; }
      return { x: b.x, y: b.y };
    }
    batNeed(r) {                                        // % pin cần để chạy từ chỗ đang đứng về trạm sạc (đường thật dài hơn đường chim bay,
      const H = this.H, d = this.dock, a = H.roomAt(r.sim.x, r.sim.y), q = H.roomAt(d.x, d.y);   // xe đi ~0,12 m/s tính cả nhường đường, chờ cửa)
      const straight = Math.hypot(r.sim.x - d.x, r.sim.y - d.y), dist = Math.max(straight * 1.5, a === q ? straight : this.roomCost(a, q) + 1.5);
      const idle = 0.02 * (this.batMul || 1);
      return Math.max(2, dist * (this.batPerM() + idle / 0.12) * 1.3 + 1.5);
    }
    batPerM() { return ((this.H.MAPDEF && this.H.MAPDEF.BAT_PER_M) || 0.25) * (this.batMul || 1); }   // ngoài trời: 0,07 %/m ≈ xe thật 2 giờ chạy    // % pin / m chạy
    setBat(k, v) { const r = this.robots[k]; if (!r) return; r.bat = Math.max(0, Math.min(100, v)); r.batSaid = null;
      if (r.bat > 0 && r.deadBat) { r.deadBat = false; r.failed = false; this.say(`🔋 ${r.name} được thay pin (${Math.round(r.bat)} %), hoạt động lại.`); }
      if (r.batMode === "sac" && r.bat >= 100) this.batDone(r); }
    /** xe đang giữ đế (own) chỉ phải nhường cho r khi own vẫn đủ pin tự đi tiếp an toàn (dư ≥ 15 % so với đường về) và nhiều hơn r rõ rệt.
        Trước đây chỉ so "nhiều hơn 3 %" → hai xe cùng yếu nhường qua nhường lại, cả hai cạn pin trên đường. */
    /** dọn đường vào đế: xe đang chờ / đứng rảnh trong vòng 1,8 m quanh đế hoặc sát xe r thì lùi về chỗ đỗ của nó 25 s */
    clearDock(r) {
      let n = 0;
      for (const o of this.robots) {
        if (o === r || o.failed || o.batMode === "sac") continue;
        const near = Math.hypot(o.sim.x - this.dock.x, o.sim.y - this.dock.y) < 1.8 || Math.hypot(o.sim.x - r.sim.x, o.sim.y - r.sim.y) < 1.3 || (this.H.DOORS || []).some(d => Math.hypot(d.x - o.sim.x, d.y - o.sim.y) < 1.2 && Math.hypot(d.x - this.dock.x, d.y - this.dock.y) < 4);   // cả xe đứng chắn ở cửa vào phòng có đế
        if (!near || (o.batMode === "ve")) continue;
        if (o.batMode === "cho" || !o.nav.busy) {
          let p = o.home; const far = q => Math.hypot(q.x - this.dock.x, q.y - this.dock.y) > 2.4;
          if (!far(p)) p = Object.values(this.H.ROOMS).map(R => R.center).filter(far).sort((a, b) => Math.hypot(a.x - o.sim.x, a.y - o.sim.y) - Math.hypot(b.x - o.sim.x, b.y - o.sim.y))[0] || p;
          o.awayUntil = this.t + 25; this.goSpot(o, { x: p.x, y: p.y }); n++; }
      }
      return n;
    }
    canYield(own, r) { return own.bat > r.bat + 3 && own.bat >= this.batNeed(own) + 15 && (own.yieldN || 0) < 2; }
    goCharge(r, urgent) {
      const prev = this.dockBy != null && this.dockBy !== r.i ? this.robots[this.dockBy] : null;
      if (prev) {
        if (prev.batMode === "sac") { this.say(`↪ ${prev.name} đang sạc (${Math.round(prev.bat)} %) → NHƯỜNG trạm cho ${r.name} (pin nguy hiểm ${r.bat.toFixed(1)} %), quay lại làm việc.`); prev.yieldT = this.t; prev.yieldN = (prev.yieldN || 0) + 1; this.batResume(prev); }
        else if (prev.batMode === "ve") { prev.batMode = null; prev.batWait = true; this.say(`↪ ${prev.name} đang về sạc → nhường lượt cho ${r.name} (pin nguy hiểm), tiếp tục làm việc chờ trạm trống.`); this.batResume(prev); }
      }
      this.dockBy = r.i; r.batWait = false; r.batBest = null; r.batProg = this.t;
      if (!r.batMode) { r.batSave = this.mission ? null : (r.nav.busy ? r.nav.cmdText : null); }
      if (prev && prev.batMode === "cho") prev.batMode = "cho";
      r.batMode = "ve"; r.batTry = 0; r.vpClaim = null; r.antGoal = r.claim = null; r.scanNext = false; r.vps = null;
      this.halt(r); this.goTo(r, { x: this.dock.x, y: this.dock.y });
      this.say(urgent ? `🚨 ${r.name} pin ${r.bat.toFixed(1)} % – chỉ còn đủ để về trạm → về sạc GẤP.` : `🔋 ${r.name} pin ${r.bat.toFixed(1)} % < 10 % → về trạm sạc.`);
    }
    batResume(r) {                                      // rời trạm (sạc xong hoặc bị nhường), làm tiếp việc cũ
      r.batMode = null; if (this.dockBy === r.i) this.dockBy = null; this.halt(r);
      const M = this.mission, txt = r.batSave; r.batSave = null; r.batSaid = null;
      if (M && M.mode === "canh") { r.gi = 0; r.lastPhase = r.nav.phase; r.restUntil = 0; this.say(`🛡 ${r.name} quay lại cảnh giới.`); }
      else if (M && M.mode === "kien") { r.antDone = false; }
      else if (M && M.hunt) { if (M.hunt.found) this.goRally(r); else r.antDone = false; }
      else if (txt) { r.nav.command(txt, r.sim); this.say(`▶ ${r.name} làm tiếp lệnh trước khi đi sạc: “${txt}”.`); }
      if (!r.nav.busy && !(M && M.mode === "canh")) { const a = Math.atan2(r.home.y - this.dock.y, r.home.x - this.dock.x);   // rảnh: lùi khỏi trạm về chỗ đỗ, để trạm trống
        this.goTo(r, { x: r.home.x, y: r.home.y }); void a; }
      if (!r.nav.busy && M && M.mode === "canh") { this.goTo(r, { x: r.home.x, y: r.home.y }); }
    }
    goSpot(r, p) { this.halt(r); this.goTo(r, p); }
    batDone(r) { r.tempFor = null; r.yieldN = 0; this.say(`✅ ${r.name} sạc đầy 100 % → rời trạm, quay lại nhiệm vụ.`); this.batResume(r); }
    batteryTick(dt) {                                   // gọi mỗi 0,5 s
      if (!this.batOn) return;
      const perM = this.batPerM(), idle = 0.02 * (this.batMul || 1);
      if (this.dockBy == null) {                        // trạm trống: xe chờ ở ô cạnh trạm trước, rồi xe pin thấp nhất
        const q = this.robots.filter(r => !r.failed && (r.batMode === "cho" || r.batWait)).sort((a, b) => (a.batMode === "cho" ? -100 : 0) + a.bat - ((b.batMode === "cho" ? -100 : 0) + b.bat))[0];
        if (q) this.goCharge(q, q.batMode === "cho");
      }
      for (const r of this.robots) {
        const p = { x: r.sim.x, y: r.sim.y }, d = r.odo ? Math.hypot(p.x - r.odo.x, p.y - r.odo.y) : 0; r.odo = p;
        if (r.deadBat) continue;
        if (r.batMode === "sac" && r.tempFor != null) {   // đang sạc tạm (giữ chỗ cho xe khác đang về)
          const o = this.robots[r.tempFor], D = Math.hypot(o.sim.x - this.dock.x, o.sim.y - this.dock.y);
          if (o.batMode !== "ve" || o.failed) { r.tempFor = null; this.dockBy = r.i; }
          else if (D < 2.2) { r.tempFor = null; this.say(`↪ ${o.name} đã về gần đế → ${r.name} rời đế (đã sạc lên ${Math.round(r.bat)} %).`);
            if (r.bat > this.batNeed(r) + 10) this.batResume(r); else { r.batMode = "cho"; this.goSpot(r, this.qSpot); } continue; }
        }
        if (r.batMode === "sac") {                      // đang cắm sạc: ~40 s từ 10 % lên 100 % (x1)
          r.bat = Math.min(100, r.bat + 1.1 * dt * (this.batMul || 1));   // ~80 s từ 10 % lên 100 % (x1), tua nhanh cùng hệ số hao
          const waiting = this.robots.some(o => o !== r && !o.failed && (o.batMode === "cho" || o.batMode === "ve" || o.batWait));
          if (r.bat >= 100) this.batDone(r);
          else if (waiting && r.bat >= Math.min(95, Math.max(55, this.batNeed(r) + 30))) {   // QUY TẮC: có xe đang chờ thì sạc "đủ dùng" rồi nhường đế, không giữ tới 100 %
            r.tempFor = null; this.say(`🔁 ${r.name} sạc đủ dùng (${Math.round(r.bat)} %) → nhường đế cho xe đang chờ.`); this.batResume(r); }
          continue;
        }
        if (r.failed) continue;
        r.bat = Math.max(0, r.bat - idle * dt - d * perM);
        if (r.bat <= 0) {
          r.deadBat = true; this.fail(r.i); if (this.dockBy === r.i) this.dockBy = null; r.batMode = null;
          this.say(`🪫 ${r.name} HẾT PIN giữa đường – đứng im, cần người tới thay pin/kéo về.`); continue;
        }
        if (r.batMode === "ve") {                       // tới trạm thì cắm sạc; kẹt đường thì thử lại
          const dd = Math.hypot(r.sim.x - this.dock.x, r.sim.y - this.dock.y);   // đế sạc có phễu dẫn hướng: vào trong 0,8 m là tự trượt vào cắm được
          if (dd < 0.6 || dd < 0.9 && (!r.nav.busy || r.nav.phase === "that_bai" || this.t - (r.batProg ?? this.t) > 5)) {   // phễu dẫn hướng của đế: vào trong 0,6 m là cắm được, kể cả khi đang lách/gỡ kẹt
            if (this.dockBy != null && this.dockBy !== r.i) {
              const own = this.robots[this.dockBy];                // đã tới sát đế mà xe khác giữ lượt: xe đó (đang sạc) đủ pin đi tiếp thì phải nhường ngay
              if (own && own.batMode === "sac" && this.canYield(own, r)) { this.goCharge(r, true); continue; }
              r.batMode = "cho"; this.goSpot(r, this.qSpot); continue; }   // đã nhả lượt lúc kẹt: xếp hàng
            this.dockBy = r.i; this.halt(r); r.batMode = "sac"; this.say(`🔌 ${r.name} đã cắm sạc (pin ${r.bat.toFixed(1)} %).`); continue; }
          if (r.batBest == null || dd < r.batBest - 0.3) { r.batBest = dd; r.batProg = this.t; r.batEsc = 0; }   // theo dõi có tiến gần đế không
          else {                                        // QUY TẮC THOÁT KẸT khi về sạc – leo thang từng bậc, không lặp mãi một cách:
            const st = this.t - r.batProg, lv = r.batEsc || 0;
            if (st > 12 && lv < 1 && dd < 3.5) { r.batEsc = 1; const n = this.clearDock(r);   // bậc 1: dọn đường – xe đang chờ/đỗ quanh đế lùi ra xa
              if (n) this.say(`🧹 ${r.name} không vào được đế (cách ${dd.toFixed(1)} m) → ${n} xe đang đứng quanh đế lùi ra chỗ khác nhường đường.`); }
            else if (st > 22 && lv < 2 && dd < 3.5 && r.bat > this.batNeed(r) + 8) {   // (pin quá thấp thì KHÔNG lùi xa – tốn pin) r.batEsc = 2;              // bậc 2: lùi ra giữa phòng có đế rồi đi vào lại theo hướng khác
              const c = this.H.ROOMS[this.H.roomAt(this.dock.x, this.dock.y)]; this.halt(r); r.nav.reset();
              if (c && dd > 1.0) { this.goTo(r, { x: c.center.x, y: c.center.y }); r.batRetryT = this.t + 6; this.say(`↩ ${r.name} lùi ra giữa ${c.name.toLowerCase()} để vào đế theo hướng khác.`); } }
            else if (st > 32 && lv < 3 && dd < 1.3 && (this.dockBy == null || this.dockBy === r.i)) {   // bậc 3: đã sát đế → phễu dẫn hướng của đế cho cắm luôn
              r.batEsc = 3; this.dockBy = r.i; this.halt(r); r.batMode = "sac"; this.say(`🔌 ${r.name} sát đế (${dd.toFixed(1)} m) → trượt theo phễu dẫn hướng, cắm sạc.`); continue; }
            else if (st > 45 && r.bat <= this.batNeed(r) + 8) {   // pin quá thấp: không nhả lượt (sẽ chết khi chờ) – tiếp tục dọn đường, thử lại liên tục
              r.batProg = this.t - 12; r.batEsc = 0; }
            else if (st > 45 && this.dockBy === r.i) {          // bậc 4: nhả lượt cho xe khác, bắt đầu lại từ đầu
              this.dockBy = null; r.batBest = null; r.batProg = this.t; r.batEsc = 0; this.say(`🆘 ${r.name} kẹt trên đường về đế (pin ${r.bat.toFixed(1)} %) → nhả lượt sạc, vào hàng chờ (chỉ một xe được đi về đế mỗi lúc).`);
              this.halt(r); r.nav.reset(); r.batRetryT = -99; r.batMode = "cho"; continue; }
          }
          if (!r.nav.busy && (r.yieldUntil || 0) < this.t && this.t - (r.batRetryT ?? -99) > 3) { r.batRetryT = this.t; this.goTo(r, { x: this.dock.x, y: this.dock.y }); }
          continue;
        }
        if (r.batMode === "cho") {                      // đang chờ ở ô cạnh đế: xe ở đế mà sạc lên nhiều hơn mình thì bắt nó nhường
          const own = this.dockBy == null ? null : this.robots[this.dockBy];
          if (own && own !== r && this.canYield(own, r)) { this.goCharge(r, true); continue; }
          const D = o => Math.hypot(o.sim.x - this.dock.x, o.sim.y - this.dock.y);
          if (own && own !== r && own.batMode === "ve" && own.bat > this.batNeed(own) + 10 && D(own) > 2.6 && D(r) < 2.8) {   // xe giữ lượt mà pin nguy kịch thì KHÔNG tranh thủ – để trống đế cho nó   // ô chờ cách đế ~2 m   // đế còn trống vì xe giữ lượt đang ở xa: tranh thủ sạc, xe kia tới thì nhường lại
            this.halt(r); this.goTo(r, this.dock); r.batMode = "sac"; r.tempFor = own.i;
            this.say(`🔌 ${r.name} tranh thủ cắm sạc trong lúc ${own.name} (giữ lượt) còn ở xa – ${own.name} tới gần thì nhường lại.`); continue; }
          const next = this.robots.filter(o => !o.failed && o.batMode === "cho").sort((a, b) => a.bat - b.bat)[0];   // QUY TẮC HÀNG CHỜ: chỉ xe kế tiếp (pin thấp nhất) tới ô chờ cạnh đế,
          if (next !== r && r.bat > this.batNeed(r) + 3) {          // các xe còn lại đứng yên tại chỗ (không dồn cả đàn vào hành lang / cửa phòng có đế gây tắc)
            if (r.nav.busy && r.nav.target && Math.hypot(r.nav.goal.x - this.qSpot.x, r.nav.goal.y - this.qSpot.y) < 0.5) { this.halt(r); r.nav.reset(); }
            continue; }
          if (!r.nav.busy && (r.awayUntil || 0) < this.t && Math.hypot(r.sim.x - this.qSpot.x, r.sim.y - this.qSpot.y) > 0.8 && this.t - (r.batRetryT ?? -99) > 3) { r.batRetryT = this.t; this.goSpot(r, this.qSpot); }
          continue;
        }
        const need = this.batNeed(r);
        const queued = this.robots.filter(o => o !== r && !o.failed && o.batMode).length;   // QUY TẮC: đế đang có xe sạc/chờ → xin sạc SỚM hơn (mỗi xe trong hàng +6 %), tránh tới lượt thì đã cạn
        if (r.bat < Math.max(10, need + 4 + 6 * queued) || r.bat <= need) {   // dưới 10 % (hoặc sắp không đủ đường về) thì xin sạc
          const urgent = r.bat <= need, own = this.dockBy == null ? null : this.robots[this.dockBy];
          if (!own) this.goCharge(r, urgent);
          else if (urgent && own !== r && this.canYield(own, r)) this.goCharge(r, true);   // pin nguy hiểm: xe ở đế (đang sạc hoặc đang về) có pin NHIỀU HƠN thì bắt buộc nhường – không nhường thì xe kia sẽ hết pin, bị vô hiệu hóa
          else if (urgent) { r.batMode = "cho"; r.batWait = false; r.batTry = 0; r.batSave = this.mission ? null : (r.nav.busy ? r.nav.cmdText : null); r.vpClaim = null; r.antGoal = r.claim = null; r.scanNext = false; r.vps = null;
            this.goSpot(r, this.qSpot); this.say(`⏳ ${r.name} pin nguy hiểm ${r.bat.toFixed(1)} % nhưng ${own.name} ở đế cũng không còn nhiều hơn (${Math.round(own.bat)} %) → tới ô chờ cạnh đế, sạc ngay khi đế trống.`); }
          else if (!r.batWait) { r.batWait = true; this.say(`⚠ ${r.name} pin ${r.bat.toFixed(1)} % nhưng trạm sạc đang có ${own.name} → vẫn tiếp tục nhiệm vụ, chờ trạm trống (về gấp khi chỉ còn ≈${need.toFixed(1)} %).`); }
        } else r.batWait = false;
      }
    }
    batInfo(r) {                                        // dòng chữ trạng thái pin cho bảng phân công
      if (!this.batOn) return null;
      if (r.deadBat) return { txt: "🪫 Hết pin – đứng im", bad: true };
      if (r.batMode === "sac") return { txt: `🔌 Đang sạc ${Math.round(r.bat)} % → 100 %` };
      if (r.batMode === "cho") return { txt: `⏳ Pin ${Math.round(r.bat)} % – chờ ở ô cạnh trạm sạc`, bad: true };
      if (r.batMode === "ve") return { txt: `🔋 Về trạm sạc (pin ${Math.round(r.bat)} %)`, bad: r.bat <= this.batNeed(r) + 1 };
      if (this.t - (r.yieldT ?? -99) < 8) return { txt: `↪ Nhường trạm sạc, quay lại làm việc` };
      if (r.batWait) return { txt: `⚠ Pin thấp ${Math.round(r.bat)} % – trạm bận, vẫn làm việc`, bad: true };
      return null;
    }
    /* ================= SỰ CỐ CHEN NGANG ================= */
    cutRadio(k) { const r = this.robots[k]; if (!r || r.failed) return; r.radioDead = true; this.say(`📵 ${r.name} hỏng bộ phát sóng – vẫn chạy nhưng không ai liên lạc được.`); }
    repair(k) { const r = this.robots[k]; if (!r) return; if (r.deadBat) { r.deadBat = false; r.bat = Math.max(r.bat, 30); } const was = r.failed || r.radioDead || r.stuck; r.failed = false; r.radioDead = false; r.stuck = false; r.ref = null;
      if (was) this.say(`🔧 ${r.name} đã được sửa, hoạt động lại.`);
      if (this.mission && this.mission.mode === "kien") { r.antDone = false; r.antGoal = r.claim = null; }
    }
    /** Sự cố ngẫu nhiên: trong `win` giây tới, `n` robot gặp lỗi bất kỳ (hỏng hẳn hoặc mất sóng) – không báo trước. */
    chaos(n = 1, win = 60) {
      const pool = this.robots.filter(r => !r.failed && !r.radioDead).sort(() => Math.random() - 0.5).slice(0, n);
      this.chaosQ = (this.chaosQ || []).concat(pool.map(r => ({ k: r.i, t: this.t + 8 + Math.random() * win, kind: Math.random() < 0.6 ? "fail" : "radio" })));
      this.say(`🎲 Đã hẹn ${pool.length} sự cố ngẫu nhiên trong ${win} s tới (không báo trước robot nào).`);
    }
    /** Áp dụng 1 sự cố cho robot k: fail | radio | stuck | fix | any (máy chọn 1 trong 3 loại lỗi) */
    apply(k, kind) {
      if (kind === "any") kind = ["fail", "radio", "stuck"][Math.floor(Math.random() * 3)];
      const r = this.robots[k]; if (!r) return;
      if (kind === "fail") this.fail(k); else if (kind === "radio") this.cutRadio(k); else if (kind === "fix") this.repair(k);
      else if (kind === "stuck" && !r.failed) { r.stuck = true; r.stuckT = this.t; r.nav.reset(); this.say(`🪤 ${r.name} bị kẹt (giả lập) – đứng yên 30 s rồi tự thử lại.`); }
    }
    /** Hẹn sự cố: ids = danh sách robot; when = 0 | số giây | "rN" (ngẫu nhiên trong N giây) */
    schedule(ids, kind, when) {
      const out = [];
      for (const k of ids) { const dt = typeof when === "string" && when[0] === "r" ? 3 + Math.random() * (+when.slice(1) - 3) : +when || 0;
        if (dt <= 0) this.apply(k, kind); else out.push({ id: ++this.cmdN, k, kind, t: this.t + dt, secret: String(when)[0] === "r" }); }
      if (out.length) { this.chaosQ = (this.chaosQ || []).concat(out);
        this.say(`⏳ Đã hẹn ${out.length} sự cố (${{ fail: "hỏng", radio: "cắt sóng", stuck: "kẹt", any: "lỗi bất kỳ", fix: "sửa" }[kind]})${out[0].secret ? " vào lúc ngẫu nhiên, không báo trước" : ` sau ${Math.round(out[0].t - this.t)} s cho ${out.map(c => this.robots[c.k].name).join(", ")}`}.`); }
    }
    unschedule(id) { if (this.chaosQ) { this.chaosQ = this.chaosQ.filter(c => c.id !== id); if (!this.chaosQ.length) this.chaosQ = null; } }
    chaosTick() { if (!this.chaosQ) return; for (const c of this.chaosQ.filter(c => this.t >= c.t)) this.apply(c.k, c.kind); this.chaosQ = this.chaosQ.filter(c => this.t < c.t); if (!this.chaosQ.length) this.chaosQ = null; }
    /* ================= GIÁM SÁT CHUNG (gọi mỗi 0,5 s) =================
       - Kẹt: đang làm việc mà 40 s đi chưa được 0,4 m → báo, thử tự về trạm; kẹt lần nữa → đứng yên chờ người gỡ.
       - Thất bại (không tìm thấy đồ, không có đường…) → tự về trạm.
       - Quá thời hạn nhiệm vụ (this.limit giây) → tự về trạm. */
    /* QUY TẮC KẸT CỬA: ≥ 2 xe chen nhau ở một cửa (trong 1,2 m) mà 8 s không xe nào đi được 0,3 m → không chờ nhau mãi:
       xe được ưu tiên = xe đang về sạc / pin thấp nhất; các xe còn lại lùi hẳn ra xa cửa 1,6 m về phía phòng của nó, đứng nhường 10 s rồi mới đi tiếp. */
    doorJam() {
      for (const d of this.H.DOORS || []) {
        const near = this.robots.filter(r => !r.failed && !r.gp && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) < 1.2);   // xe đi theo lưới: luật cửa của lưới lo
        for (const r of near) if (!r.dj || Math.hypot(r.sim.x - r.dj.x, r.sim.y - r.dj.y) > 0.3) r.dj = { x: r.sim.x, y: r.sim.y, t: this.t };
        if (near.length < 2 || near.some(r => this.t - r.dj.t < 8 || (r.yieldUntil || 0) > this.t)) continue;
        const pri = r => (r.batMode === "ve" || r.batMode === "cho" ? -1000 : 0) + r.bat;
        const keys = Object.keys(d.side), dest = r => {             // xe muốn sang phía nào của cửa
          const q = r.batMode ? (r.batMode === "cho" ? this.qSpot : this.dock) : r.nav.goal || (r.nav.target && r.nav.target.approach);
          const k = (r.nav.target && r.nav.target.room) || (q && this.H.roomAt(q.x, q.y)); return keys.includes(k) ? k : null; };
        const byPri = near.slice().sort((a, b) => pri(a) - pri(b)), wd = dest(byPri[0]);   // xe pin thấp nhất / đang về sạc quyết định CHIỀU được đi trước
        const dd = r => Math.hypot(r.sim.x - d.x, r.sim.y - d.y);
        const same = near.filter(r => !wd || dest(r) === wd).sort((a, b) => dd(a) - dd(b));   // trong cùng chiều: xe ở GẦN CỬA nhất đi trước (xe sau không vượt được)
        let win = same[0] || byPri[0];
        if (d.jamWin === win && this.t - (d.jamT || 0) < 25) win = byPri[0] !== win ? byPri[0] : (same[1] || near.find(r => r !== win));   // xe được ưu tiên lần trước vẫn không đi được → đổi xe khác, xe kia phải lùi
        d.jamWin = win; d.jamT = this.t;
        const sorted = [win, ...near.filter(r => r !== win)];
        const lose = sorted.slice(1).filter(r => !wd || dest(r) !== wd || r === (d.prevWin || null) || !r.batMode && win.batMode);   // xe NGƯỢC chiều, xe ưu tiên cũ đứng mãi, xe tuần tra cản xe về sạc → lùi ra
        d.prevWin = sorted.length ? sorted[0] : null;
        if (!lose.length) { for (const r of sorted.slice(1)) { r.yieldUntil = this.t + 6; this.halt(r); r.nav.reset(); } win.dj = null; win.yieldUntil = 0;   // cùng chiều mà vẫn kẹt: các xe sau đứng yên 6 s cho xe đầu đi
          this.say(`🚪 Kẹt ở ${d.name || "cửa"} (cùng chiều): ${sorted.slice(1).map(r => r.name).join(", ")} đứng chờ để ${win.name} đi trước.`); continue; }
        for (const r of lose) {
          const side = this.H.roomAt(r.sim.x, r.sim.y), sp = side && d.side[side] ? d.side[side] : null; if (!sp) continue;
          const p = { x: d.x + (sp.x - d.x) * 2, y: d.y + (sp.y - d.y) * 2 };
          r.yieldUntil = this.t + 10; r.dj = null; this.halt(r); r.nav.reset(); this.goTo(r, p);
        }
        win.dj = null; this.say(`🚪 Kẹt ở ${d.name || "cửa"}: ${lose.map(r => r.name).join(", ")} lùi ra xa nhường ${win.name} đi trước${win.batMode ? " (đang về sạc)" : ""}.`);
      }
    }
    watch() {
      const recall = this.recallOn !== false, lim = this.limit || 0;
      this.doorJam();
      for (const r of this.robots) {
        if (r.failed || r.batMode || r.gp || r.secu) continue; const n = r.nav, guard = this.mission && this.mission.mode === "canh";   // xe đang đi sạc do lớp pin tự xử lý
        if (n.busy && !r.wasBusy) { r.busySince = this.t; if (!r.inRecall) r.recallTries = 0; }
        r.wasBusy = n.busy;
        if (n.busy && !["cho", "quet"].includes(n.phase) && !r.hold) {
          if (!r.ref || Math.hypot(r.sim.x - r.ref.x, r.sim.y - r.ref.y) > 0.4) r.ref = { x: r.sim.x, y: r.sim.y, t: this.t };
          else if (this.t - r.ref.t > 40) {
            const room = this.H.ROOMS[this.H.roomAt(r.sim.x, r.sim.y)]; r.ref = null; n.reset();
            const same = r.lastStuck && Math.hypot(r.sim.x - r.lastStuck.x, r.sim.y - r.lastStuck.y) < 1.0; r.stuckN = same ? (r.stuckN || 1) + 1 : 1; r.lastStuck = { x: r.sim.x, y: r.sim.y };
            if (guard && r.stuckN >= 3) { r.stuckN = 0; r.lastStuck = null; this.say(`🧭 ${r.name} kẹt lần thứ 3 tại cùng một chỗ → không quay lại chỗ đó, về chỗ đỗ nghỉ rồi nhận vùng khác.`); this.goHome(r); }
            else if (guard && r.stuckN === 2 && room) { this.say(`🧭 ${r.name} kẹt lần 2 cùng chỗ → lùi ra giữa ${room.name.toLowerCase()} rồi đi đường khác.`); this.goTo(r, { x: room.center.x, y: room.center.y }); }
            else if (guard) { r.stuck = true; r.stuckT = this.t; this.say(`🪤 ${r.name} kẹt 40 s ở ${room ? room.name.toLowerCase() : "?"} → báo về, robot khác tiếp quản vùng.`); }
            else if (recall && !r.inRecall) { r.inRecall = true; this.say(`🪤 ${r.name} kẹt 40 s ở ${room ? room.name.toLowerCase() : "?"} → bỏ nhiệm vụ, tự về trạm.`); this.goHome(r); }
            else { this.say(`🆘 ${r.name} kẹt ở ${room ? room.name.toLowerCase() : "?"}, tự thoát không được → đứng yên, cần người tới gỡ.`); r.inRecall = false; }
          }
        } else r.ref = null;
        if (r.stuck && this.t - r.stuckT > 30) { r.stuck = false; r.ref = null; }      // nghỉ 30 s rồi thử lại
        if (!recall || guard || this.mission && this.mission.hunt) continue;
        if (n.phase === "that_bai" && !r.inRecall && !r.recallDone) { r.recallDone = true; r.inRecall = true; this.say(`↩ ${r.name} không hoàn thành nhiệm vụ → tự về trạm.`); this.goHome(r); }
        else if (lim && n.busy && !r.inRecall && this.t - (r.busySince ?? this.t) > lim) { r.inRecall = true; this.say(`⏱ ${r.name} làm quá ${Math.round(lim / 60)} phút → dừng, tự về trạm.`); n.reset(); this.goHome(r); }
        if (!n.busy && r.inRecall && n.phase !== "that_bai") r.inRecall = false;
        if (n.busy && !r.inRecall) r.recallDone = false;
      }
    }
    stopAll(home = true) { this.mission = null; if (this.gridReset) this.gridReset(); for (const r of this.robots) { if (r.failed || r.batMode) continue; r.nav.reset(); r.zone = null; if (home) this.goHome(r); } this.say(home ? "⏹ Dừng mọi nhiệm vụ, cả bầy về trạm." : "⏹ Dừng mọi nhiệm vụ."); }
    roomCost(a, b) { const H = this.H; if (a === b) return 0; const L = H.planRooms(a, b); return L ? L.reduce((s, l) => s + 1 + Math.hypot(H.ROOMS[l.to].center.x - l.door.x, H.ROOMS[l.to].center.y - l.door.y), 0) : 99; }
    missionStart(mode, back = true, direct = false) {
      const H = this.H; if (this.gridReset) this.gridReset(); this.env = { rooms: {} }; this.mission = { mode, back, t0: this.t, tDone: null, scans: 0, dup: 0, handled: new Set() };
      for (const r of this.robots) { r.know = {}; r.antGoal = null; r.claim = null; r.antDone = false; r.lastPhase = r.nav.phase; r.plan = []; }
      const send = (k, text) => direct ? this.robots[k].nav.command(text, this.robots[k].sim) : this.sendCmd(k, text);
      if (mode === "tram") { const P = this.explorePlan(back); for (const p of P) { this.robots[p.k].plan = p.rooms.slice(); send(p.k, p.text); } return P; }
      this.say(`🐜 Chế độ kiến: ${this.n} robot tự chọn phòng theo "mùi", không có trạm chia việc.`); return null;
    }
    fail(k) { const r = this.robots[k]; if (!r || r.failed) return; r.failed = true; r.nav.reset(); r.gp = null; r.antGoal = r.claim = null; r.hold = false;
      for (const [id, k2] of Object.entries(this.doorLock)) if (k2 === k) delete this.doorLock[id];   // nhả mọi chỗ đang giữ
      this.say(`💥 ${r.name} hỏng, đứng yên tại chỗ.`);
    }
    markScan(r, room) {
      const M = this.mission, old = this.env.rooms[room]; M.scans++; if (old && old.t >= M.t0) M.dup++;
      this.env.rooms[room] = { t: this.t, by: r.name }; r.know[room] = this.t;
      const all = Object.keys(this.H.ROOMS).every(q => this.env.rooms[q] && this.env.rooms[q].t >= M.t0);
      if (all && M.tDone == null && M.mode !== "canh") { M.tDone = this.t - M.t0; this.say(`✅ Đã quét đủ ${Object.keys(this.H.ROOMS).length} khu sau ${M.tDone.toFixed(0)} s (${M.mode === "kien" ? "kiến" : "trạm chia việc"}; quét trùng ${M.dup} lần).`); }
    }
    missionTick() {                                   // gọi mỗi 0,5 s
      this.chaosTick(); this.batteryTick(0.5); if (this.gridTick) this.gridTick();
      if (this.homing) {                              // về trạm mà bị kẹt (đông robot) thì thử lại tối đa 3 lần
        for (const r of this.homing) if (r.nav.phase === "that_bai" && (r.homeTry = (r.homeTry || 0) + 1) <= 3) this.goHome(r);
        this.homing = this.homing.filter(r => r.nav.busy || (r.nav.phase === "that_bai" && r.homeTry <= 3)); if (!this.homing.length) this.homing = null;
      }
      this.huntTick(); this.guardTick(); const M = this.mission; if (!M || M.mode === "canh") return; const H = this.H, rooms = Object.keys(H.ROOMS);
      for (const r of this.robots) {
        if (r.failed || r.batMode) continue;
        const room = H.roomAt(r.sim.x, r.sim.y), m = this.env.rooms[room];
        if (r.lastPhase === "quet" && r.nav.phase !== "quet" && room) { this.markScan(r, room); if (r.antGoal === room) r.antGoal = r.claim = null; }
        r.lastPhase = r.nav.phase;
        if (M.mode !== "kien") continue;
        if (m && (r.know[room] ?? -1) < m.t) r.know[room] = m.t;                       // ngửi mùi tại chỗ
        if (r.antGoal && room === r.antGoal && r.nav.phase !== "quet" && (r.know[room] ?? -1) >= M.t0) {
          r.nav.reset(); this.say(`🐜 ${r.name} ngửi thấy ${H.ROOMS[room].name.toLowerCase()} vừa có robot quét → đổi việc.`); r.antGoal = r.claim = null;
        }
        if (!r.nav.busy && !r.antDone && !r.knowHunt && !r.gp) this.antChoose(r, room);
      }
      if (M.mode === "tram" && this.radioOn !== false) {                                // trạm chia lại phần của robot hỏng (cần sóng)
        for (const f of this.robots) {
          if (!f.failed || M.handled.has(f.i)) continue;
          const left = f.plan.filter(q => !(this.env.rooms[q] && this.env.rooms[q].t >= M.t0)); if (!left.length) { M.handled.add(f.i); continue; }
          const w = this.robots.filter(o => !o.failed && o.online !== false && !o.nav.busy && !this.pending(o.i))[0]; if (!w) continue;
          M.handled.add(f.i); w.plan = w.plan.concat(left);
          this.say(`📡 Trạm thấy ${f.name} im lặng → giao phần còn lại (${left.map(q => H.ROOMS[q].name).join(", ")}) cho ${w.name}.`);
          this.sendCmd(w.i, left.map(q => `vào ${H.ROOMS[q].name.toLowerCase()}, quét`).join(", ") + (M.back ? ", quay về trạm" : ""));
        }
      }
    }
    antChoose(r, room) {
      const H = this.H, M = this.mission, rooms = Object.keys(H.ROOMS);
      const claimed = new Set(this.robots.filter(o => o !== r && o.claim && !o.failed && this.linked(r, o)).map(o => o.claim));
      const cand = rooms.filter(q => (r.know[q] ?? -1) < M.t0 && !claimed.has(q));
      if (!cand.length) {
        r.antDone = true; r.antGoal = r.claim = null;
        if (M.hunt) {                                  // đi hết rồi mà chưa có tin: đi tuần lại phòng “mùi” cũ nhất để gặp đồng đội / tự thấy đồ
          const q = rooms.filter(x => x !== room).sort((a, b) => (r.know[a] ?? -1) - (r.know[b] ?? -1))[0];
          if (q) { r.antGoal = r.claim = null; r.nav.command(`vào ${H.ROOMS[q].name.toLowerCase()}`, r.sim); }
          return;
        }
        if (M.back) { this.goHome(r); this.say(`🐜 ${r.name} thấy mọi phòng nó biết đều đã có mùi → về trạm.`); }
        return;
      }
      const jit = q => ((r.i * 7 + rooms.indexOf(q) * 13) % 5) * 0.5;                 // mỗi con lệch ngưỡng một chút
      cand.sort((a, b) => this.roomCost(room, a) + jit(a) - this.roomCost(room, b) - jit(b));
      const q = cand[0]; r.antGoal = r.claim = q;
      r.nav.command(`vào ${H.ROOMS[q].name.toLowerCase()}, quét`, r.sim);
    }
    linked(a, b) {                                     // có đường sóng (trực tiếp hoặc nhiều bước) giữa 2 robot không
      if (this.radioOn === false) return false;
      const adj = new Map(); for (const [x, y] of this.links) { (adj.get(x.name) || adj.set(x.name, []).get(x.name)).push(y.name); (adj.get(y.name) || adj.set(y.name, []).get(y.name)).push(x.name); }
      const seen = new Set([a.name]), q = [a.name]; while (q.length) { const u = q.shift(); if (u === b.name) return true; for (const v of adj.get(u) || []) if (!seen.has(v)) { seen.add(v); q.push(v); } }
      return false;
    }
    /** vị trí hiện tại của 1 nút mạng (robot di chuyển thì đọc vị trí mới nhất) */
    at(n) { return n.r ? { x: n.r.sim.x, y: n.r.sim.y } : n; }
    /* LỆNH ĐI QUA MẠNG: người ra lệnh ở trạm. Lệnh nhảy từng bước qua các robot (mỗi 0,5 s một bước);
       robot đang giữ lệnh mà đi lại gần robot đích thì trao tay (giữ và chuyển). */
    sendCmd(k, text) {
      const c = { id: ++this.cmdN, to: k, text, t0: this.t, hold: { [this.base.name]: [this.base.name] }, done: false };
      this.cmds.push(c); this.say(`📡 Trạm phát lệnh #${c.id} cho ${this.robots[k].name}: “${text}”.`); this.deliver(); return c;
    }
    pending(k) { return this.cmds.find(c => !c.done && c.to === k); }
    deliver() {
      for (const c of this.cmds) {
        if (c.done) continue;
        const add = [];
        for (const [a, b] of this.links) for (const [x, y] of [[a, b], [b, a]]) if (c.hold[x.name] && !c.hold[y.name]) add.push([x, y]);
        for (const [x, y] of add) {
          if (c.hold[y.name]) continue; c.hold[y.name] = c.hold[x.name].concat(y.name);
          this.pulses.push({ a: x, b: y, t0: this.t, dur: 1.0, kind: "cmd" });
          const R = y.r;
          if (R && R.i === c.to) {
            c.done = true; R.nav.tNow = R.sim.steps / R.sim.cfg.control_hz;
            const ok = R.nav.command(c.text, R.sim), hops = c.hold[y.name];
            this.say(`📡 ${R.name} nhận lệnh #${c.id} qua ${hops.length > 2 ? "đường gián tiếp " : ""}${hops.join(" → ")} (trễ ${(this.t - c.t0).toFixed(1).replace(".", ",")} s)${ok ? "" : " – nhưng chưa hiểu lệnh"}.`);
            break;
          }
        }
      }
      this.cmds = this.cmds.filter(c => !c.done || this.t - c.t0 < 2);
    }
    linkOf(r) { const l = this.links.filter(([a, b]) => a.r === r || b.r === r); return l.length ? Math.max(...l.map(x => x[2])) : null; }
  }
  const GRID = typeof module === "object" && module.exports ? require("./luoi.js") : (typeof self !== "undefined" ? self : this).SwarmGrid;
  if (GRID) GRID.install(Swarm);                     // mô-đun lưới chống kẹt (web/luoi.js) – tắt bằng sw.gridOn = false
  const MEM = typeof module === "object" && module.exports ? require("./kyuc.js") : (typeof self !== "undefined" ? self : this).RobotMemory;
  if (MEM && GRID) MEM.install(Swarm);              // mô-đun ký ức dài hạn (web/kyuc.js) – tắt bằng sw.memOn = false
  const DP = typeof module === "object" && module.exports ? require("./dieuphoi.js") : (typeof self !== "undefined" ? self : this).SwarmDieuPhoi;
  if (DP) DP.install(Swarm);
  const KP = typeof module === "object" && module.exports ? require("./khampha.js") : (typeof self !== "undefined" ? self : this).SwarmKhamPha;
  if (KP && GRID) KP.install(Swarm, GRID);           // mô-đun khám phá chung (web/khampha.js) – chỉ chạy khi gọi sw.kpStart()                         // mô-đun điều phối bầy (web/dieuphoi.js) – mặc định TẮT, bật bằng sw.dpOn = true
  return { Swarm, STARTS, COLORS, NAMES, rssi };
});
