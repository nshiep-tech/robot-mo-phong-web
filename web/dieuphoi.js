/* ĐIỀU PHỐI BẦY – mô-đun riêng, bật/tắt bằng sw.dpOn (mặc định TẮT → hành vi cũ giữ nguyên 100 %).
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   4 chức năng (tầng nhiệm vụ, xem tài liệu kiến trúc):
   1. Nhịp trạng thái: mỗi 1 s mỗi xe cập nhật bảng {vị trí, phòng, pin, việc, thời điểm} của chính nó và trộn bảng
      của các xe đang liên lạc được (qua mesh nhiều bước). Mỗi xe có một bảng riêng – mất sóng thì bảng cũ dần.
   2. Phát hiện xe mất tích: dòng nào không được làm mới quá 30 s → coi là mất tích, nhả việc của xe đó.
   3. Phân việc kiểu đấu giá (nhiệm vụ do thám): giá = chi phí đường đi tới phòng + phạt pin yếu.
      Xe chỉ nhận phòng mà không xe rảnh nào khác (trong bảng) trả giá tốt hơn rõ rệt; phòng xe khác đã nhận thì bỏ qua.
   4. Đồng thuận (quorum): "đã thấy đồ vật" chỉ được chốt khi có 2 lần quan sát độc lập
      (2 xe khác nhau, hoặc 1 xe nhìn lại sau ≥ 2 s). Tin báo một lần không lặp lại → cử xe gần nhất tới kiểm tra;
      xe kiểm tra tới nơi mà không thấy → bỏ tin báo nhầm. Bật sw.dpFake để giả lập camera nhận nhầm. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SwarmDieuPhoi = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MAT_TICH = 30, NHIP = 1.0, NHIN_LAI = 2.0, CHO_KT = 3.0, HET_HAN = 60;

  function install(Swarm) {
    const P = Swarm.prototype, oTick = P.missionTick, oAnt = P.antChoose, oHunt = P.huntTick, oStart = P.huntStart;

    P.dpLive = function () { return this.robots.filter(r => !r.failed && !r.batMode); };
    P.dpViec = function (r) { return r.dpVerify ? "kiểm tra tin" : r.knowHunt && this.mission ? "tập trung" : r.claim ? r.claim : r.nav && r.nav.busy ? "đang đi" : null; };

    /* 1–2. nhịp trạng thái + mất tích */
    P.dpBeat = function () {
      const t = this.t;
      for (const r of this.robots) {
        r.dpBang = r.dpBang || {};
        if (r.failed || r.radioDead) continue;                          // xe hỏng không phát gì
        r.dpBang[r.name] = { x: r.sim.x, y: r.sim.y, phong: this.H.roomAt(r.sim.x, r.sim.y), pin: Math.round(r.bat ?? 100), viec: this.dpViec(r), t };
      }
      for (const r of this.robots) if (!r.failed && !r.radioDead) for (const o of this.robots)
        if (o !== r && !o.failed && !o.radioDead && this.linked(r, o)) for (const [k, v] of Object.entries(o.dpBang || {})) if (!r.dpBang[k] || r.dpBang[k].t < v.t) r.dpBang[k] = v;
      this.dpMat = this.dpMat || {};
      for (const o of this.robots) {                                     // "mất tích" theo bảng của bất kỳ xe sống nào
        const nghe = this.robots.filter(r => r !== o && !r.failed && !r.radioDead && r.dpBang && r.dpBang[o.name]);
        const tuoi = nghe.length ? Math.min(...nghe.map(r => t - r.dpBang[o.name].t)) : 0;
        if (tuoi > MAT_TICH && !this.dpMat[o.name]) {
          this.dpMat[o.name] = true; const v = nghe[0].dpBang[o.name];
          this.say(`📴 Điều phối: ${o.name} im lặng ${MAT_TICH} s → coi là mất tích${v.viec ? `, nhả việc “${this.dpTen(v.viec)}” cho xe khác` : ""}.`);
        } else if (tuoi <= MAT_TICH && this.dpMat[o.name]) { this.dpMat[o.name] = false; this.say(`📶 Điều phối: ${o.name} liên lạc lại.`); }
      }
    };
    P.dpTen = function (v) { return this.H.ROOMS[v] ? this.H.ROOMS[v].name.toLowerCase() : v; };
    P.dpSong = function (r, k) { const v = r.dpBang && r.dpBang[k]; return v && this.t - v.t <= MAT_TICH ? v : null; };

    P.missionTick = function () {
      oTick.apply(this, arguments);
      if (!this.dpOn) return;
      if (this.t - (this.dpBeatT ?? -9) >= NHIP) { this.dpBeatT = this.t; this.dpBeat(); }
    };

    /* 3. phân việc kiểu đấu giá */
    P.dpGia = function (phong, pin, q) { return this.roomCost(phong, q) + (100 - pin) * 0.03; };
    P.antChoose = function (r, room) {
      const M = this.mission;
      if (!this.dpOn || !M || M.mode !== "kien") return oAnt.apply(this, arguments);
      if (r.dpVerify) return;
      const H = this.H, rooms = Object.keys(H.ROOMS); r.dpBang = r.dpBang || {};
      const khac = Object.keys(r.dpBang).filter(k => k !== r.name).map(k => this.dpSong(r, k)).filter(Boolean);
      const daNhan = new Set(khac.map(v => v.viec).filter(v => H.ROOMS[v]));
      const cand = rooms.filter(q => (r.know[q] ?? -1) < M.t0 && !daNhan.has(q));
      if (!cand.length) return oAnt.apply(this, arguments);                // hết việc → giữ cách cũ (tuần lại / về trạm)
      const pin = r.bat ?? 100, ranh = khac.filter(v => !v.viec);
      const ta = q => this.dpGia(room, pin, q);
      cand.sort((a, b) => ta(a) - ta(b));
      let q = cand[0], doi = null;
      for (const c of cand) {
        const tot = ranh.map(v => ({ v, g: this.dpGia(v.phong, v.pin, c) })).sort((a, b) => a.g - b.g)[0];
        if (!tot || tot.g >= ta(c) - 0.5) { q = c; break; }
        doi = doi || { c, g: tot.g };
      }
      if (doi && doi.c !== q) this.say(`🏷 ${r.name} nhường ${this.dpTen(doi.c)} cho xe gần hơn (giá ${doi.g.toFixed(1)} < ${ta(doi.c).toFixed(1)}) → nhận ${this.dpTen(q)}.`);
      r.antGoal = r.claim = q; if (r.dpBang[r.name]) r.dpBang[r.name].viec = q;
      r.nav.command(`vào ${H.ROOMS[q].name.toLowerCase()}, quét`, r.sim);
    };

    /* 4. đồng thuận khi tìm đồ vật */
    P.huntStart = function () { const x = oStart.apply(this, arguments); this.dpTin = null; this.dpDem = { nham: 0, xacnhan: 0 }; for (const r of this.robots) r.dpVerify = false; return x; };
    P.huntTick = function () {
      const M = this.mission, h = M && M.hunt;
      if (!this.dpOn || !h || h.found || h.endT != null) return oHunt.apply(this, arguments);
      const live = this.dpLive(), H = this.H, t = this.t, o0 = live[0] && live[0].sim.sc.obstacles.find(x => x.id === h.id);
      if (!o0) return oHunt.apply(this, arguments);
      const phongThat = H.roomAt(o0.x, o0.y); this.dpDem = this.dpDem || { nham: 0, xacnhan: 0 };
      for (const r of live) if (r.sim.sees(o0.x, o0.y, 5)) {                // quan sát thật
        const T = this.dpTin;
        if (!T || T.gia) { if (T && T.gia) this.dpHuy(T, false); this.dpTin = { by: r.name, t, phong: phongThat, gia: false, obs: { [r.name]: [t] } }; this.say(`👁 ${r.name} báo: hình như thấy ${h.label} – chờ xác nhận lần 2.`); }
        else { const a = (T.obs[r.name] = T.obs[r.name] || []); if (!a.length || t - a[a.length - 1] >= 0.5) a.push(t); }
      }
      if (this.dpFake && !this.dpTin && t - (this.dpFakeT ?? M.t0) > 15) {   // giả lập camera nhận nhầm
        this.dpFakeT = t; const rnd = this.dpRand || Math.random;
        const ung = live.filter(r => H.roomAt(r.sim.x, r.sim.y) && H.roomAt(r.sim.x, r.sim.y) !== phongThat && !r.sim.sees(o0.x, o0.y, 5));
        if (ung.length && rnd() < 0.5) { const r = ung[Math.floor(rnd() * ung.length)], p = H.roomAt(r.sim.x, r.sim.y);
          this.dpTin = { by: r.name, t, phong: p, gia: true, obs: { [r.name]: [t] } };
          this.say(`👁 ${r.name} báo: hình như thấy ${h.label} ở ${this.dpTen(p)} (camera nhận nhầm) – chờ xác nhận lần 2.`); }
      }
      const T = this.dpTin;
      if (T && !T.gia) {
        const ai = Object.keys(T.obs), du = ai.length >= 2 || ai.some(k => T.obs[k].length >= 2 && T.obs[k][T.obs[k].length - 1] - T.obs[k][0] >= NHIN_LAI) || live.length < 2;
        if (du) { this.dpDem.xacnhan++; this.say(`✅ Đồng thuận: ${ai.length >= 2 ? `${ai.length} xe cùng thấy` : `${ai[0]} nhìn lại vẫn thấy`} ${h.label} → chốt tin.`); this.dpXong(); return oHunt.apply(this, arguments); }
      }
      if (T && !T.kt && t - T.t >= CHO_KT) this.dpCuKT(T);
      if (T && T.kt) {
        const v = this.robots.find(r => r.name === T.kt);
        if (!v || v.failed || v.batMode) T.kt = null;
        else if (!v.nav.busy && !v.gp && H.roomAt(v.sim.x, v.sim.y) === T.phong) this.dpHuy(T, true, v);   // đã vào phòng + quét xong mà không thấy
      }
      if (T && t - T.t > HET_HAN) this.dpHuy(T, true, null);
      const luu = []; for (const r of live) { luu.push([r.sim, r.sim.sees]); r.sim.sees = () => false; }   // chưa đồng thuận → cách cũ không được chốt
      try { oHunt.apply(this, arguments); } finally { for (const [s, f] of luu) s.sees = f; }
    };
    P.dpCuKT = function (T) {
      const by = this.robots.find(r => r.name === T.by), H = this.H;
      const ung = this.dpLive().filter(r => r.name !== T.by && !r.knowHunt && (!by || this.linked(r, by) || this.radioOn === false));
      if (!ung.length) { T.kt = T.by; } else {
        const c = H.ROOMS[T.phong]; const cx = c ? (c.rect[0] + c.rect[1]) / 2 : 0, cy = c ? (c.rect[2] + c.rect[3]) / 2 : 0;
        ung.sort((a, b) => Math.hypot(a.sim.x - cx, a.sim.y - cy) - Math.hypot(b.sim.x - cx, b.sim.y - cy)); T.kt = ung[0].name;
      }
      const v = this.robots.find(r => r.name === T.kt); v.dpVerify = true; v.antGoal = v.claim = null; v.gp = null;
      v.nav.reset(); v.nav.command(`vào ${this.dpTen(T.phong)}, quét`, v.sim);
      this.say(`🔍 Điều phối: cử ${v.name} tới ${this.dpTen(T.phong)} kiểm tra tin của ${T.by}.`);
    };
    P.dpHuy = function (T, noi, v) {
      if (noi) { this.dpDem.nham++; this.say(`❎ ${v ? `${v.name} tới kiểm tra: không thấy` : "Quá hạn không ai thấy lại"} → bỏ tin báo nhầm của ${T.by}, cả bầy tìm tiếp.`); }
      this.dpXong();
    };
    P.dpXong = function () { this.dpTin = null; for (const r of this.robots) if (r.dpVerify) { r.dpVerify = false; if (r.nav.busy) r.nav.reset(); } };
  }
  return { install, MAT_TICH };
});
