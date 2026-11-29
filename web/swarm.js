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
    constructor(H) { this.relayOn = true; this.cmds = []; this.cmdN = 0; this.pulses = []; this.beatT = 0; this.H = H; this.robots = []; this.base = null; this.links = []; this.doorLock = {}; this.events = []; this.t = 0; }

    /** primary = {sim, nav}: robot R1 có sẵn của lab; extras = [{sim, nav}] */
    setup(primary, extras) {
      this.robots = [primary].concat(extras).map((r, i) => Object.assign(r, {
        i, name: NAMES[i], color: COLORS[i], hold: 0, holdFor: 0, why: "", memT: {}, memSnap: JSON.stringify(r.nav.mem),
      }));
      const s = this.H.START; this.base = { name: "Trạm", x: s.x - 0.5, y: s.y, memT: {}, mem: {} };
      this.doorLock = {}; this.links = []; this.events = []; this.t = 0; this.cmds = [];
      for (const r of this.robots) {                       // mỗi xe thấy các xe khác như vật cản di động
        r.sim.sc.obstacles = r.sim.sc.obstacles.filter(o => !o.proxy);
        r.proxies = this.robots.filter(o => o !== r).map(o => ({ kind: "mover", proxy: true, of: o.i, label: o.name, x: o.sim.x, y: o.sim.y, r: R_PROXY, vx: 0, vy: 0 }));
        r.sim.sc.obstacles.push(...r.proxies);
      }
    }
    get n() { return this.robots.length; }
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
        if (!r || !d || this.doorOf(r) !== d && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) > NEAR_DOOR) { delete this.doorLock[id]; if (r) this.say(`${r.name} đã qua ${d ? d.name : "cửa"}, nhả chỗ.`); }
      }
      for (const r of this.robots) {
        r.why = ""; let wait = false;
        const d = this.doorOf(r);
        if (d && Math.hypot(r.sim.x - d.x, r.sim.y - d.y) < NEAR_DOOR + 0.4) {
          const k = this.doorLock[d.id];
          if (k === undefined) { this.doorLock[d.id] = r.i; this.say(`${r.name} giữ chỗ ${d.name} (mốc ${d.marker}).`); }
          else if (k !== r.i) { wait = true; r.why = `Chờ ${this.robots[k].name} qua ${d.name}`; }
        }
        if (!wait) for (const o of this.robots) {                      // xe số nhỏ đi trước
          if (o === r || o.i > r.i || !o.nav.busy) continue;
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
      const walls = this.H.WALLS, nodes = [this.base].concat(this.robots.map(r => ({ r, name: r.name, x: r.sim.x, y: r.sim.y })));
      for (const r of this.robots) {                                    // ghi lại thời điểm xe tự cập nhật trí nhớ
        const snap = JSON.stringify(r.nav.mem);
        if (snap !== r.memSnap) { const old = JSON.parse(r.memSnap); for (const [id, v] of Object.entries(r.nav.mem)) if (old[id] !== v) r.memT[id] = this.t; r.memSnap = snap; }
      }
      this.links = [];
      for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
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
  return { Swarm, STARTS, COLORS, NAMES, rssi };
});
