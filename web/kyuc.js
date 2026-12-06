/* =====================================================================
 * KÝ ỨC DÀI HẠN CỦA BẦY ROBOT (mô-đun riêng, bật/tắt: sw.memOn)
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Ba loại ký ức (giống trí nhớ người):
 *  1. Ký ức hiểu biết – đồ vật: robot đi đâu cũng ghi lại đồ vật nó NHÌN THẤY (kể cả khi đang tìm thứ khác):
 *     vị trí đồ, chỗ robot đứng nhìn thấy, số lần thấy, độ tin cậy. Lần sau tìm → đi thẳng tới chỗ nhớ.
 *     Tới nơi không thấy → độ tin cậy giảm mạnh (đồ đã bị dời), robot dò tìm như thường rồi ghi lại chỗ mới.
 *  2. Ký ức kỹ năng – "mùi kinh nghiệm" trên mắt lưới 0,2 m: ô robot từng va chạm/kẹt bị cộng chi phí →
 *     lưới tìm đường tự tránh lần sau (như pheromone cảnh báo của kiến). Mờ dần theo thời gian.
 *  3. Ký ức sự kiện: nhật ký mỗi nhiệm vụ (tìm gì, mất bao lâu, chạm bao nhiêu lần, có dùng ký ức không).
 *
 * Chia sẻ cả bầy: MỘT kho chung theo bản đồ. Robot ghi vào bộ đệm riêng; khi có đường sóng về trạm (mesh)
 * thì đồng bộ vào kho chung → robot khác dùng được ngay. Mất sóng thì giữ lại, có sóng gửi sau.
 * Lưu trữ: bản gốc ở GitHub (web/kyuc/kyuc_chung.json), bản đang học ở trình duyệt (localStorage);
 * khi lắp phần cứng: tệp này nằm trong bộ nhớ vật lý của trạm/Pi (SQLite hoặc JSON trên SSD).
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RobotMemory = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const CELL = 0.2, DECAY = 0.97, VER = 1;

  class Memory {
    constructor(data) { this.data = data && data.maps ? data : { version: VER, maps: {} }; this.rev = 0; }
    map(key) { return this.data.maps[key] || (this.data.maps[key] = { objects: {}, cost: {}, episodes: [] }); }
    /** ghi: robot thấy đồ vật id tại (x,y), đứng ở vp */
    seeObject(key, id, label, o, vp, t) {
      const M = this.map(key), e = M.objects[id], moved = e && Math.hypot(e.x - o.x, e.y - o.y) > 0.5;
      if (!e || moved) M.objects[id] = { label, x: +o.x.toFixed(2), y: +o.y.toFixed(2), vp: { x: +vp.x.toFixed(2), y: +vp.y.toFixed(2) }, n: 1, conf: 0.6, t };
      else { e.n++; e.conf = Math.min(1, e.conf + 0.15); e.t = t; if (Math.hypot(vp.x - e.x, vp.y - e.y) < Math.hypot(e.vp.x - e.x, e.vp.y - e.y)) e.vp = { x: +vp.x.toFixed(2), y: +vp.y.toFixed(2) }; }
      this.rev++; return !e ? "new" : moved ? "moved" : "same";
    }
    recall(key, id) { const e = this.map(key).objects[id]; return e && e.conf >= 0.25 ? e : null; }
    miss(key, id) { const e = this.map(key).objects[id]; if (e) { e.conf *= 0.3; this.rev++; } }
    bump(key, x, y, w = 1) { const M = this.map(key), k = Math.round(x / CELL) + "," + Math.round(y / CELL); M.cost[k] = Math.min(9, (M.cost[k] || 0) + w); this.rev++; }
    episode(key, ep) { const M = this.map(key); M.episodes.push(ep); if (M.episodes.length > 200) M.episodes.splice(0, M.episodes.length - 200);
      for (const k in M.cost) { M.cost[k] *= DECAY; if (M.cost[k] < 0.15) delete M.cost[k]; } this.rev++; }
    /** mảng chi phí cộng thêm cho lưới tìm đường */
    costArray(g, key) {
      const C = this.map(key).cost, arr = new Float32Array(g.nx * g.ny);
      for (const k in C) { const [a, b] = k.split(",").map(Number), x = a * CELL, y = b * CELL, v = C[k] * 3;
        for (let dy = -CELL; dy <= CELL + 1e-9; dy += g.cs) for (let dx = -CELL; dx <= CELL + 1e-9; dx += g.cs) {
          const i = Math.floor((x + dx - g.x0) / g.cs), j = Math.floor((y + dy - g.y0) / g.cs); if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue;
          const n = j * g.nx + i; arr[n] = Math.max(arr[n], v * (1 - 0.5 * Math.hypot(dx, dy) / (CELL * 1.5))); } }
      return arr;
    }
    stats(key) { const M = this.map(key); return { objects: Object.keys(M.objects).length, hot: Object.keys(M.cost).length, eps: M.episodes.length }; }
    merge(other) {   // gộp ký ức từ nguồn khác (tệp GitHub, xe khác): lấy bản mới hơn / tin cậy hơn
      for (const [key, M2] of Object.entries((other && other.maps) || {})) { const M = this.map(key);
        for (const [id, e] of Object.entries(M2.objects || {})) { const a = M.objects[id]; if (!a || (e.t || 0) > (a.t || 0) && e.conf >= a.conf * 0.5) M.objects[id] = JSON.parse(JSON.stringify(e)); }
        for (const [k, v] of Object.entries(M2.cost || {})) M.cost[k] = Math.max(M.cost[k] || 0, v);
        if (!M.episodes.length && M2.episodes) M.episodes = M2.episodes.slice(-50); }
      this.rev++;
    }
    toJSON() { return this.data; }
  }

  /* ---------- gắn vào Swarm ---------- */
  function install(SwarmClass) {
    const P = SwarmClass.prototype, oHunt = P.huntStart, oTick = P.missionTick, oGrid = P.gridOf;
    P.memKey = function () { return this.H.KEY || "nha"; };
    P.gridOf = function () {
      const g = oGrid.call(this);
      if (this.memOn && this.mem) { if (g.memRev !== this.mem.rev) { g.mem = this.mem.costArray(g, this.memKey()); g.memRev = this.mem.rev; } } else g.mem = null;
      return g;
    };
    P.huntStart = function (objId, waitS, back) {
      oHunt.call(this, objId, waitS, back);
      const h = this.mission && this.mission.hunt; if (!h) return; h.memUsed = false;
      if (!this.memOn || !this.mem || !this.gridGo) return;
      const e = this.mem.recall(this.memKey(), objId); if (!e) { this.say(`🧠 Ký ức chưa có ${h.label} → dò tìm như thường.`); return; }
      const live = this.robots.filter(r => !r.failed && !r.batMode && r.useMem !== false);
      const r = live.sort((a, b) => Math.hypot(a.sim.x - e.vp.x, a.sim.y - e.vp.y) - Math.hypot(b.sim.x - e.vp.x, b.sim.y - e.vp.y))[0]; if (!r) return;
      const room = this.H.roomAt(e.x, e.y), rn = room ? this.H.ROOMS[room].name.toLowerCase() : "";
      if (this.gridGo(r, e.vp, { why: `🧠 Nhớ ${h.label} ở ${rn}`, rank: 1, done: x => {      // tới nơi: quay mặt về phía chỗ nhớ rồi mới kết luận
        const H2 = this.mission && this.mission.hunt; if (!H2 || H2.found) return;
        x.gp = { look: { x: e.x, y: e.y, t: this.t, id: objId, label: h.label }, goal: { x: x.sim.x, y: x.sim.y }, path: [{ x: x.sim.x, y: x.sim.y }], k: 0, ref: { x: x.sim.x, y: x.sim.y, t: this.t }, replanT: this.t, rank: 1, why: "🧠 Quay nhìn chỗ nhớ", t0: this.t }; } })) {
        h.memUsed = r.name; r.antDone = false; this.say(`🧠 ${r.name} nhớ ${h.label} từng thấy ở ${rn} (tin cậy ${(e.conf * 100).toFixed(0)}%, ${e.n} lần) → đi thẳng tới đó.`);
      }
    };
    P.missionTick = function () { oTick.call(this); if (this.memOn && this.mem) this.memTick(); };
    const oAct = P.gridAct;
    P.gridAct = function (r) {
      const G = r.gp; if (!G || !G.look) return oAct.call(this, r);
      const s = r.sim; let e = Math.atan2(G.look.y - s.y, G.look.x - s.x) - s.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      if (Math.abs(e) < 0.12 || this.t - G.look.t > 5) { r.memChk = { id: G.look.id, label: G.look.label, t: this.t }; r.gp = null; return [0, 0]; }
      return [0, Math.max(-1, Math.min(1, 1.5 * e))];
    };
    P.memTick = function () {
      const key = this.memKey(), H = this.H, reach = this.reachable ? this.reachable() : null;
      for (const r of this.robots) {
        if (r.failed) continue; r.memBuf = r.memBuf || []; const s = r.sim;
        if (r.memChk && this.t - r.memChk.t > 1) { const c = r.memChk, h = this.mission && this.mission.hunt; r.memChk = null;
          if (h && !h.found && h.id === c.id) { this.mem.miss(key, c.id); this.say(`🧠 ${r.name} tới chỗ nhớ, quay nhìn mà không thấy ${c.label} – đồ đã bị dời → giảm tin cậy, dò tìm như thường.`); } }
        if (this.t - (r.memSeeT || 0) >= 1) { r.memSeeT = this.t;                     // ghi đồ vật đang nhìn thấy
          for (const f of H.FURNITURE) { const o = s.sc.obstacles.find(x => x.id === f.id); if (o && s.sees(o.x, o.y, 5)) r.memBuf.push({ k: "see", id: f.id, label: f.label, o: { x: o.x, y: o.y }, vp: { x: s.x, y: s.y }, t: this.t }); } }
        if (s.bumps > (r.memBumps || 0)) { r.memBuf.push({ k: "bump", x: s.x, y: s.y }); r.memBumps = s.bumps; }   // va chạm → mùi cảnh báo
        if (r.gp && r.gp.ref && this.t - r.gp.ref.t > 8 && this.t - (r.memStuckT || 0) > 8) { r.memStuckT = this.t; r.memBuf.push({ k: "bump", x: s.x, y: s.y, w: 2 }); }
        const linked = !reach || this.radioOn === false ? Math.hypot(s.x - this.base.x, s.y - this.base.y) < 1.5 : reach.has(r.name);
        if (linked && r.memBuf.length) this.memFlush(r, key);
      }
    };
    P.memFlush = function (r, key) {
      let n = 0;
      for (const b of r.memBuf) { if (b.k === "see") { const st = this.mem.seeObject(key, b.id, b.label, b.o, b.vp, b.t); if (st !== "same") { n++; if (st === "moved") this.say(`🧠 ${r.name} thấy ${b.label} đã đổi chỗ → cập nhật ký ức chung.`); } } else this.mem.bump(key, b.x, b.y, b.w || 1); }
      if (n && !this.memQuiet) this.say(`🧠 ${r.name} gửi ${n} điều mới vào ký ức chung (cả bầy dùng được).`);
      r.memBuf = [];
    };
  }

  /* ---------- Thi đua: xe CÓ ký ức vs xe KHÔNG ký ức (chạy ngầm, không đụng sân đang hiển thị) ---------- */
  function makeRace({ C, H, SW, brain, objs, rounds, seed = 7, mem, limit = 240 }) {
    const plan = []; let rs = seed; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < rounds; i++) plan.push(i < objs.length && i < 2 ? objs[i] : objs[Math.floor(rnd() * Math.min(objs.length, 4))]);
    const memA = mem || new Memory(), res = []; let cur = null, ri = 0, side = 0;
    function newEp(useMem) {
      const sc = H.buildScenario(H.START, null, []), sim = new C.Sim(); sim.load(sc, { seed: seed * 100 + ri, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true });
      const sw = new SW.Swarm(H); sw.setup({ sim, nav: new H.Navigator() }, []); sw.gridOn = true; sw.mem = useMem ? memA : null; sw.memOn = useMem; sw.memQuiet = true; sw.limit = limit;
      const log = []; const say = sw.say.bind(sw); sw.say = m => { log.push(sw.t.toFixed(0) + " s · " + m); say(m); };
      sw.mesh(); sw.huntStart(plan[ri], 0, false); return { sw, sim, log, traj: [], i: 0, useMem };
    }
    function finish(E) {
      const h = E.foundT, r = { obj: plan[ri], label: (H.FURNITURE.find(f => f.id === plan[ri]) || {}).label || plan[ri], found: h != null, t: h != null ? h : null, bumps: E.sim.bumps, len: E.len || 0, traj: E.traj, log: E.log, mem: E.useMem && E.memUsed };
      if (E.useMem) { const r0 = E.sw.robots[0], o = r0.sim.sc.obstacles.find(x => x.id === plan[ri]);
        if (h != null && o) (r0.memBuf = r0.memBuf || []).push({ k: "see", id: plan[ri], label: r.label, o: { x: o.x, y: o.y }, vp: { x: r0.sim.x, y: r0.sim.y }, t: E.sw.t });
        if (r0.memBuf && r0.memBuf.length) E.sw.memFlush(r0, E.sw.memKey());
        memA.episode(E.sw.memKey(), { obj: plan[ri], t: r.t, found: r.found, bumps: r.bumps, mem: !!r.mem }); }
      return r;
    }
    return {
      plan, mem: memA, results: res,
      /** chạy tối đa n bước mô phỏng; trả về true khi xong hết */
      step(n) {
        while (n-- > 0) {
          if (ri >= rounds) return true;
          if (!cur) cur = newEp(side === 0);
          const E = cur, sw = E.sw, r = sw.robots[0];
          sw.sync(); sw.coordinate(0.1); if (E.i % 5 === 0) { sw.mesh(); sw.missionTick(); }
          const px = r.sim.x, py = r.sim.y;
          r.sim.step(r.gp ? sw.gridAct(r) : r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]);
          E.len = (E.len || 0) + Math.hypot(r.sim.x - px, r.sim.y - py);
          if (E.i % 5 === 0) E.traj.push([+r.sim.x.toFixed(2), +r.sim.y.toFixed(2)]);
          const h = sw.mission && sw.mission.hunt; if (h && h.found && E.foundT == null) { E.foundT = h.found.t - sw.mission.t0; E.memUsed = h.memUsed; }
          E.i++;
          if (E.foundT != null || !sw.mission || sw.t > limit) {
            const out = finish(E); (res[ri] = res[ri] || {})[side === 0 ? "A" : "B"] = out; cur = null;
            if (side === 0) side = 1; else { side = 0; ri++; }
          }
        }
        return ri >= rounds;
      },
      progress() { return (ri * 2 + side) / (rounds * 2); }
    };
  }
  /** đồ vật dùng để thi: có trong sân, không nằm ở phòng xuất phát (khỏi thấy ngay) */
  function raceObjects(H, C) {
    const sc = H.buildScenario(H.START, null, []), r0 = H.roomAt(H.START.x, H.START.y); let sim = null;
    if (C) { sim = new C.Sim(); sim.load(JSON.parse(JSON.stringify(sc)), { seed: 1, randomize: false, endOnGoal: false, maxSteps: 1e9, bump: true }); }
    const seen = o => sim && [0, 1, 2, 3, 4, 5, 6, 7].some(k => { sim.yaw = k * Math.PI / 4; return sim.sees(o.x, o.y, 5); });   // thấy ngay từ chỗ xuất phát → bỏ
    return H.FURNITURE.filter(f => { const o = sc.obstacles.find(x => x.id === f.id); return o && H.roomAt(o.x, o.y) && H.roomAt(o.x, o.y) !== r0 && !seen(o); }).map(f => f.id);
  }
  return { Memory, install, makeRace, raceObjects, CELL };
});
