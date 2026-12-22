/* BỘ NÃO HỢP NHẤT – lõi mô phỏng (dùng chung cho trang honhat.html và kiểm thử node)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   Ghép 3 tầng của tài liệu kiến trúc, chạy trên VẬT LÝ THẬT của xe SmartEdge-4WD (MuJoCo, mô hình mujoco/xe4wd.xml):
     • Tầng nhiệm vụ  : lưới + tìm đường của bản web (luoi.js), cắt thành điểm tới ~0,5 m (bản tin diem_toi);
                        xe số nhỏ được ưu tiên, xe số lớn dừng nhường khi xe ưu tiên ở ngay phía trước.
     • Tầng lái       : bộ lái ES 4 thông số (học trên MuJoCo), lidar 12 cung × 6 tia (giống LD06 gộp góc).
     • Tầng phản xạ   : PID tốc độ từng bánh = bộ chấp hành vận tốc trong MuJoCo (kv 0,5, mô-men ≤ 0,2 N·m);
                        phanh khẩn cấp khi cung phía trước < 10 cm.
   Không đụng dữ liệu, trí nhớ hay mô phỏng cũ: chỉ ĐỌC bản đồ nhà (house.js) để dựng tường và đồ đạc. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HopNhat = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const R_BANH = 0.0325, VET = 0.16, LIDAR_DX = 0.035, NRAY = 12, NSUB = 6, RMAX = 4.0, R_XE = 0.12, DT_DK = 0.05;
  const P_ES_MAC_DINH = [3.07, 0.55, 0.98, 0.165];
  const MAU = ["#8B1A1A", "#1F5FA8", "#2E7D32", "#7B3FA0"];

  function hit(ox, oy, dx, dy, o) {
    if (o.kind === "cyl") { const fx = ox - o.x, fy = oy - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - o.r * o.r, D = b * b - c; if (D < 0) return 1e9; const t = -b - Math.sqrt(D); return t > 0 ? t : 1e9; }
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 1e9 : 1 / dy;
    const t1 = (o.x - o.hx - ox) * ix, t2 = (o.x + o.hx - ox) * ix, t3 = (o.y - o.hy - oy) * iy, t4 = (o.y + o.hy - oy) * iy;
    const tn = Math.max(Math.min(t1, t2), Math.min(t3, t4)), tf = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    return tn <= tf && tn > 0 ? tn : 1e9;
  }

  /* Dựng MJCF: phần đầu + xe lấy NGUYÊN từ mujoco/xe4wd.xml (một nguồn thông số), tường/đồ đạc từ bản đồ web. */
  function dungXML(xeXml, obs, starts, them) {
    const dau = xeXml.slice(xeXml.indexOf("<mujoco"), xeXml.indexOf("<worldbody>"));
    const i0 = xeXml.indexOf('<body name="xe"'), i1 = xeXml.lastIndexOf("</body>", xeXml.indexOf("</worldbody>")) + 7;
    const than = xeXml.slice(i0, i1).replace(/\s*<site name="l\d+"[^>]*\/>/g, "");
    const act = xeXml.slice(xeXml.indexOf("<actuator>") + 10, xeXml.indexOf("</actuator>")).replace(/<!--[\s\S]*?-->/g, "");
    let w = '<worldbody>\n<light pos="0 0 6" dir="0 0 -1" diffuse="0.6 0.6 0.6"/>\n<geom name="san" type="plane" size="0 0 0.05" material="san" friction="0.8 0.02 0.002"/>\n';
    obs.forEach((o, k) => {
      const hz = o.kind === "wall" ? 0.25 : Math.max(0.1, (o.h || 0.4) / 2), mau = o.kind === "wall" ? "0.15 0.22 0.35 1" : "0.72 0.68 0.6 1";
      w += o.kind === "cyl" ? `<geom name="o${k}" type="cylinder" size="${o.r} ${hz}" pos="${o.x} ${o.y} ${hz}" rgba="${mau}"/>\n`
        : `<geom name="o${k}" type="box" size="${o.hx} ${o.hy} ${hz}" pos="${o.x} ${o.y} ${hz}" rgba="${mau}"/>\n`;
    });
    let a = "";
    starts.forEach((s, i) => {
      w += than.replace(/name="([^"]+)"/g, (m, n) => `name="c${i}_${n}"`).replace(/pos="0 0 0.04"/, `pos="${s.x} ${s.y} 0.045" euler="0 0 ${s.yaw || 0}"`) + "\n";
      a += act.replace(/name="([^"]+)"/g, (m, n) => `name="c${i}_${n}"`).replace(/joint="([^"]+)"/g, (m, n) => `joint="c${i}_${n}"`);
    });
    for (let k = 0; k < 3; k++) w += `<body name="ng${k}" mocap="true" pos="${200 + k} 200 0"><geom name="ngg${k}" type="cylinder" size="${k === 2 ? 0.12 : 0.2} ${k === 2 ? 0.12 : 0.85}" pos="0 0 ${k === 2 ? 0.12 : 0.85}" rgba="${k === 0 ? "0.85 0.2 0.2 1" : k === 1 ? "0.25 0.55 0.35 1" : "0.95 0.6 0.2 1"}"/></body>\n`;   // người lạ, người nhà, mèo
    return dau + w + (them || "") + "</worldbody>\n<actuator>" + a + "</actuator>\n</mujoco>";
  }

  class HopNhat {
    constructor(mj, H, GRID, xeXml, P_ES) { this.mj = mj; this.H = H; this.GRID = GRID; this.xeXml = xeXml; this.P = P_ES || P_ES_MAC_DINH; this.m = null; this.d = null; }

    dung(mapKey, n) {
      const H = this.H, mj = this.mj; H.use(mapKey); this.map = mapKey;
      const sc = H.buildScenario(H.START, null, []), B = sc.bounds, T = 0.05;
      const border = [{ kind: "wall", x: (B.x0 + B.x1) / 2, y: B.y1 + T, hx: (B.x1 - B.x0) / 2 + 2 * T, hy: T }, { kind: "wall", x: (B.x0 + B.x1) / 2, y: B.y0 - T, hx: (B.x1 - B.x0) / 2 + 2 * T, hy: T },
        { kind: "wall", x: B.x0 - T, y: (B.y0 + B.y1) / 2, hx: T, hy: (B.y1 - B.y0) / 2 }, { kind: "wall", x: B.x1 + T, y: (B.y0 + B.y1) / 2, hx: T, hy: (B.y1 - B.y0) / 2 }];
      this.obs = border.concat(sc.obstacles.filter(o => o.kind === "wall" || o.kind === "box" || o.kind === "cyl"));
      this.sc = sc; this.bounds = B;
      this.grid = this.GRID.build(H, { sc, allObstacles: () => this.obs });
      const st = [H.START].concat(H.MAPS[mapKey].STARTS || []), starts = [];
      const ung = st.concat([0.7, -0.7, 1.4, -1.4].flatMap(dy => [0, -0.7].map(dx => ({ x: H.START.x + dx, y: H.START.y + dy, yaw: H.START.yaw }))));
      for (const s of ung) { if (starts.length >= n) break; const k = this.GRID.cellOf(this.grid, s.x, s.y); if (k >= 0 && !this.grid.occ[k] && starts.every(q => Math.hypot(q.x - s.x, q.y - s.y) > 0.55)) starts.push({ x: s.x, y: s.y, yaw: s.yaw || 0 }); }
      if (this.m) { this.d.delete(); this.m.delete(); }
      this.xml = dungXML(this.xeXml, this.obs, starts, this.themXML ? this.themXML() : "");   // honhat-them.js: cửa đóng được, thùng chắn lối
      this.dock = { x: starts[0].x, y: starts[0].y };
      this.m = mj.MjModel.from_xml_string(this.xml); this.d = new mj.MjData(this.m); mj.mj_forward(this.m, this.d);
      const id = (t, s) => mj.mj_name2id(this.m, t && t.value !== undefined ? t.value : t, s), J = mj.mjtObj.mjOBJ_JOINT, A = mj.mjtObj.mjOBJ_ACTUATOR, BD = mj.mjtObj.mjOBJ_BODY;
      this.san = id(mj.mjtObj.mjOBJ_GEOM, "san");
      this.xe = starts.map((s, i) => {
        const jg = id(J, `c${i}_goc`);
        return { i, ten: "R" + (i + 1), mau: MAU[i % MAU.length], q: this.m.jnt_qposadr[jg], v: this.m.jnt_dofadr[jg], body: id(BD, `c${i}_xe`),
          act: ["m_tt", "m_st", "m_tp", "m_sp"].map(a => id(A, `c${i}_${a}`)), nha: s,
          banh: ["b_tt", "b_tp", "b_st", "b_sp"].map(b => id(BD, `c${i}_${b}`)), loi: {}, vcap: 9, choDen: 0, xTruoc: s.x, yTruoc: s.y, path: null, k: 0, trangThai: "chờ lệnh",
          lid: new Float64Array(NRAY).fill(RMAX), lenh: [0, 0], cham: 0, dangCham: false, phanh: 0, quang: 0, truot: 0, nTruot: 0, tCho: 0, tTien: 0, dMin: 1e9, tBatDau: null, tXong: null, x: s.x, y: s.y, yaw: s.yaw, vt: 0 };
      });
      this.fr0 = Float64Array.from(this.m.actuator_forcerange);
      this.t = 0; this.tDk = 0; this.viecCho = []; this.kp = null; this.dpOn = true;
      if (this.moRongDung) this.moRongDung(); this.nhiemVu = null; this.nhatKy = []; this.capNhat();
      return this;
    }

    capNhat() { const q = this.d.qpos, v = this.d.qvel; for (const c of this.xe) { const a = c.q, w = q[a + 3], z = q[a + 6]; c.x = q[a]; c.y = q[a + 1]; c.yaw = Math.atan2(2 * (w * z + q[a + 4] * q[a + 5]), 1 - 2 * (q[a + 5] ** 2 + z * z)); c.vt = v[c.v] * Math.cos(c.yaw) + v[c.v + 1] * Math.sin(c.yaw); c.lat = c.q; } }

    lidar(c) {
      if (c.loi.lidar) {                                               // chỉ còn 2 ToF VL53L1X chếch ±10°, tầm 1,3 m
        c.lid.fill(RMAX); c.tia = null; const ox = c.x + 0.088 * Math.cos(c.yaw), oy = c.y + 0.088 * Math.sin(c.yaw), cac = this.xe.filter(o => o !== c).map(o => ({ kind: "cyl", x: o.x, y: o.y, r: R_XE }));
        for (const [da, s] of [[0.17, 1], [-0.17, 11]]) { const a = c.yaw + da, dx = Math.cos(a), dy = Math.sin(a); let m = 1.3; for (const o of this.obs.concat(cac)) { const t = hit(ox, oy, dx, dy, o); if (t < m) m = t; } c.lid[s] = m < 1.3 ? m + 0.053 : RMAX; }
        c.lid[0] = Math.min(c.lid[1], c.lid[11]); return;
      }
      const ox = c.x + LIDAR_DX * Math.cos(c.yaw), oy = c.y + LIDAR_DX * Math.sin(c.yaw), cac = this.xe.filter(o => o !== c).map(o => ({ kind: "cyl", x: o.tx ?? o.x, y: o.ty ?? o.y, r: R_XE })).concat(this.nguoiObs ? this.nguoiObs() : []);
      for (let s = 0; s < NRAY; s++) {
        let m = RMAX; if (!c.tia) c.tia = new Float32Array(NRAY * NSUB);        // 72 tia thô (để xem góc nhìn lidar), lid = min mỗi cung
        for (let j = 0; j < NSUB; j++) {
          const a = c.yaw + s * 2 * Math.PI / NRAY + (j - (NSUB - 1) / 2) * 2 * Math.PI / NRAY / NSUB, dx = Math.cos(a), dy = Math.sin(a); let d = RMAX;
          for (const o of this.obs) { if (Math.abs(o.x - ox) > d + 2 && Math.abs(o.y - oy) > d + 2) continue; const t = hit(ox, oy, dx, dy, o); if (t < d) d = t; }
          for (const o of cac) { const t = hit(ox, oy, dx, dy, o); if (t < d) d = t; }
          c.tia[s * NSUB + j] = d; if (d < m) m = d;
        }
        c.lid[s] = m;
      }
    }

    /* ---------- tầng nhiệm vụ ---------- */
    giao(c, p, ly) {
      const others = this.xe.filter(o => o !== c).map(o => ({ x: o.x, y: o.y })).concat(this.vungTranh ? this.vungTranh(c) : []);
      const g = this.kp && !this.kp.xong ? this.kpLuoi(c) : this.grid;
      const path = this.GRID.plan(g, c, p, others, true) || this.GRID.plan(g, c, p, others, false);
      if (!path) { c.trangThai = "không có đường"; c.path = null; this.ghi(`⚠ ${c.ten}: không tìm được đường tới (${p.x.toFixed(1)}, ${p.y.toFixed(1)}).`); return false; }
      const wp = path.filter((q, i) => i > 0 && (i % 2 === 0 || i === path.length - 1));
      c.path = wp.length ? wp : [p]; c.k = 0; c.dich = p; c.trangThai = "đang đi"; c.tTien = this.t; c.dMin = 1e9; c.tLap = this.t;
      if (c.tBatDau == null) c.tBatDau = this.t; c.tXong = null; c.ly = ly || "";
      return true;
    }
    vongQuanh(p, n) {
      const out = [p], g = this.grid;
      for (let r = 0.65; out.length < n && r < 2.5; r += 0.45) for (let a = 0; a < 2 * Math.PI && out.length < n; a += Math.PI / 4) {
        const q = { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) }, k = this.GRID.cellOf(g, q.x, q.y);
        if (k >= 0 && !g.occ[k] && !g.near[k] && out.every(o => Math.hypot(o.x - q.x, o.y - q.y) > 0.6)) out.push(q);
      }
      return out;
    }
    lenh(loai, arg) {
      if (this.kp && !this.kp.xong && loai !== "vat" && loai !== "tram") { this.kp.xong = true; this.ghi("⏹ Dừng khám phá vì có lệnh mới."); }
      this.nhiemVu = { loai, arg, t0: this.t, tXong: null }; this.viecCho = [];
      for (const c of this.xe) { c.ne = false; c.dichGoc = null; }
      for (const c of this.xe) { c.tBatDau = null; c.tXong = null; c.cham = 0; c.phanh = 0; c.quang = 0; c.truot = 0; c.nTruot = 0; }
      let dich;
      if (loai === "vat") { const o = this.sc.obstacles.find(q => q.id === arg); const p = o.approach || { x: o.x, y: o.y }; dich = this.vongQuanh(p, this.xe.length); this.ghi(`▶ Cả bầy tới ${o.label}.`); }
      else if (loai === "phong") { const R = this.H.ROOMS[arg]; dich = this.vongQuanh(R.center, this.xe.length); this.ghi(`▶ Cả bầy tới ${R.name}.`); }
      else if (loai === "tram") { dich = this.xe.map(c => c.nha); this.ghi("▶ Cả bầy về trạm."); }
      else if (loai === "diem") { const c = this.xe[arg.i]; this.nhiemVu.chiMot = c.i; this.giao(c, arg.p, "điểm chọn"); this.ghi(`▶ ${c.ten} tới điểm (${arg.p.x.toFixed(1)}, ${arg.p.y.toFixed(1)}).`); return; }
      if (loai === "tram") { for (const c of this.xe) this.giao(c, c.nha); return; }
      this.dauGia(dich);
    }
    /* ---------- kịch bản hỏng phần cứng (bấm khi đang chạy) ---------- */
    gayLoi(i, loai) {
      const c = this.xe[i]; if (!c) return; c.loi[loai] = { t: this.t, phatHien: null };
      const TEN = { dongco: "kẹt bánh trước trái (động cơ hỏng)", lidar: "lidar ngừng trả dữ liệu", sutap: "sụt áp pin – động cơ yếu 40 %", pitreo: "Pi 4 treo – tầng trên ngừng gửi lệnh", nhac: "bị nhấc lên đặt chỗ khác" };
      this.ghi(`⚠ GÂY LỖI ${c.ten}: ${TEN[loai]}.`);
      if (loai === "dongco") { const k = c.act[0]; this.m.actuator_forcerange[2 * k] = -2; this.m.actuator_forcerange[2 * k + 1] = 2; }   // hộp số kẹt: bánh bị hãm cứng
      if (loai === "sutap") for (const a of c.act) { this.m.actuator_forcerange[2 * a] = this.fr0[2 * a] * 0.6; this.m.actuator_forcerange[2 * a + 1] = this.fr0[2 * a + 1] * 0.6; }
      if (loai === "nhac") {
        const g = this.grid; let best = null;
        for (let r = 1.6; !best && r < 4; r += 0.4) for (let a = 0; a < 6.28 && !best; a += 0.5) { const q = { x: c.x + r * Math.cos(a + 1), y: c.y + r * Math.sin(a + 1) }, k = this.GRID.cellOf(g, q.x, q.y);
          if (k >= 0 && !g.occ[k] && !g.near[k] && this.xe.every(o => o === c || Math.hypot(o.x - q.x, o.y - q.y) > 0.6)) best = q; }
        if (best) { const qp = this.d.qpos, qv = this.d.qvel; qp[c.q] = best.x; qp[c.q + 1] = best.y; qp[c.q + 2] = 0.045; for (let k = 0; k < 10; k++) qv[c.v + k] = 0; this.mj.mj_forward(this.m, this.d); this.capNhat(); }
      }
    }
    khoiPhuc(i) {
      const c = this.xe[i]; if (!c) return; c.loi = {}; c.vcap = 9; c.choDen = 0;
      for (const a of c.act) { this.m.actuator_forcerange[2 * a] = this.fr0[2 * a]; this.m.actuator_forcerange[2 * a + 1] = this.fr0[2 * a + 1]; }
      this.ghi(`🔧 ${c.ten} đã sửa xong, hoạt động bình thường.`);
      if (c.dich && c.trangThai !== "xong") this.giao(c, c.dich, c.ly);
    }
    neDuong(c, chan) {                                               // luật kiến: xe nhường né sang ô trống, tránh đường xe ưu tiên
      const g = this.grid, dp = chan.path ? chan.path.slice(chan.k) : []; let best = null;
      for (let r = 0.6; r <= 1.4; r += 0.2) for (let a = 0; a < 6.28; a += 0.4) {
        const q = { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }, k = this.GRID.cellOf(g, q.x, q.y); if (k < 0 || g.occ[k]) continue;
        const dd = Math.min(...dp.map(p => Math.hypot(p.x - q.x, p.y - q.y)), 9), db = Math.hypot(chan.x - q.x, chan.y - q.y);
        if (dd < 0.45 || this.xe.some(o => o !== c && Math.hypot(o.x - q.x, o.y - q.y) < 0.5)) continue;
        const sc = dd + 0.5 * db - 0.3 * r - (g.near[k] ? 0.5 : 0); if (!best || sc > best.sc) best = { x: q.x, y: q.y, sc };
      }
      if (!best) { this.giao(c, c.dich, c.ly); return; }
      const goc = c.dichGoc || c.dich; if (this.giao(c, best, c.ly)) { c.dichGoc = goc; c.dich = best; c.ne = true; c.trangThai = `né cho ${chan.ten}`; this.ghi(`↪ ${c.ten} né sang bên nhường đường cho ${chan.ten}.`); }
    }
    coLoi(c) { return Object.keys(c.loi).length > 0; }
    phatHien(c, loai, msg) { const L = c.loi[loai]; if (!L || L.phatHien != null) return false; L.phatHien = this.t; this.ghi(`🔎 ${c.ten} phát hiện sau ${(this.t - L.t).toFixed(1)} s: ${msg}`); return true; }
    veTram(c, ly) {
      if (c.dich && c.path && Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) > 0.3) {       // giao lại việc cho xe rảnh, không lỗi
        const ranh = this.xe.filter(o => o !== c && !this.coLoi(o) && !o.path).sort((a, b) => Math.hypot(a.x - c.dich.x, a.y - c.dich.y) - Math.hypot(b.x - c.dich.x, b.y - c.dich.y))[0];
        if (ranh) { this.ghi(`🔁 Giao việc của ${c.ten} cho ${ranh.ten}.`); this.giao(ranh, c.dich, c.ly); }
        else { this.viecCho.push({ dich: c.dich, ly: c.ly, tu: c.ten }); this.ghi(`📋 Việc của ${c.ten} chờ xe rảnh đầu tiên nhận.`); }
      }
      this.giao(c, c.nha, ly); c.trangThai = ly;
    }
    kiemTraLoi(c) {
      const L = c.loi, jv = this.d.qvel;
      if (L.dongco && L.dongco.phatHien == null) {                   // encoder bánh trước trái ≈ 0 trong khi các bánh khác được lệnh quay
        const cmd = Math.abs(this.d.ctrl[c.act[1]]), enc = Math.abs(jv[c.v + 6]);
        L.dongco.dem = cmd > 3 && enc < 0.25 * cmd ? (L.dongco.dem || 0) + DT_DK : 0;
        if (L.dongco.dem >= 0.5 && this.phatHien(c, "dongco", "encoder bánh trước trái đứng yên dù có lệnh → giảm tốc 0,25 m/s, về trạm sửa.")) { c.vcap = 0.25; this.veTram(c, "hỏng động cơ → về trạm"); }
      }
      if (L.lidar && this.t - L.lidar.t >= 0.5 && this.phatHien(c, "lidar", "0,5 s không có khung quét lidar → chỉ dùng 2 cảm biến ToF phía trước, đi 0,1 m/s về trạm.")) { c.vcap = 0.1; this.veTram(c, "mất lidar → về trạm"); }
      if (L.sutap && this.t - L.sutap.t >= 1 && this.phatHien(c, "sutap", "BMS báo pin 10,4 V < 10,5 V → giao việc cho xe khác, về sạc.")) this.veTram(c, "pin yếu → về sạc");
      if (L.nhac && L.nhac.phatHien == null && Math.hypot(c.x - c.xTruoc, c.y - c.yTruoc) > 0.3) { this.phatHien(c, "nhac", "vị trí nhảy " + Math.hypot(c.x - c.xTruoc, c.y - c.yTruoc).toFixed(1) + " m giữa hai nhịp (IMU thấy bị nhấc) → dừng 1 s, định vị lại, tìm đường mới."); c.choDen = this.t + 1; }
      if (L.nhac && L.nhac.phatHien != null && this.t >= c.choDen && !L.nhac.xong) { L.nhac.xong = true; if (c.dich && c.trangThai !== "xong") this.giao(c, c.dich, c.ly); delete c.loi.nhac; }
      if (L.pitreo && this.t - L.pitreo.t >= 10) { this.ghi(`🔄 ${c.ten}: Pi 4 khởi động lại xong sau 10 s → tìm đường, làm tiếp.`); delete c.loi.pitreo; c.choDen = 0; if (c.dich && c.trangThai !== "xong") this.giao(c, c.dich, c.ly); }
      c.xTruoc = c.x; c.yTruoc = c.y;
    }
    /* ---------- ĐIỀU PHỐI BẦY ---------- */
    giaXe(c, p) {                                                  // giá = quãng đường theo lưới + phạt xe đang lỗi
      const pl = this.GRID.plan(this.grid, c, p, [], false); const L = pl ? pl.len : 1e3;
      return L + (this.coLoi(c) ? 50 : 0) + (this.matTich(c) ? 1e4 : 0);
    }
    dauGia(dich) {                                                 // đấu giá tham lam: cặp (xe, chỗ) rẻ nhất được chốt trước
      const xe = this.xe.filter(c => !this.coLoi(c) && !this.matTich(c)), cho = dich.slice(0, Math.max(1, xe.length)), G = [];
      for (const c of xe) for (let j = 0; j < cho.length; j++) G.push({ c, j, g: this.giaXe(c, cho[j]) });
      G.sort((a, b) => a.g - b.g); const daXe = new Set(), daCho = new Set(), kq = [];
      for (const x of G) { if (daXe.has(x.c) || daCho.has(x.j)) continue; daXe.add(x.c); daCho.add(x.j); kq.push(x); this.giao(x.c, cho[x.j]); }
      this.ghi("🏷 Đấu giá chỗ đứng: " + kq.map(x => `${x.c.ten}→chỗ ${x.j + 1} (${x.g.toFixed(1)} m)`).join(", ") + ".");
    }
    matTich(c) { return this.dpOn && this.t - (c.tinCuoi ?? this.t) > 3; }
    nhipBay() {                                                    // mỗi xe phát nhịp 1 Hz qua LoRa; Pi treo thì im lặng
      for (const c of this.xe) {
        if (!c.loi.pitreo) c.tinCuoi = this.t;
        const mt = this.matTich(c);
        if (mt && !c.daBaoMat) { c.daBaoMat = true; this.ghi(`📴 Điều phối: ${c.ten} im lặng 3 s → coi là mất liên lạc${c.dich && c.path ? ", việc của nó được giao lại" : ""}.`);
          if (c.dich && c.path && Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) > 0.3 && !(this.kp && !this.kp.xong)) {
            const ranh = this.xe.filter(o => o !== c && !this.coLoi(o) && !o.path)[0];
            if (ranh) { this.ghi(`🔁 ${ranh.ten} nhận việc của ${c.ten}.`); this.giao(ranh, c.dich, c.ly); } else this.viecCho.push({ dich: c.dich, ly: c.ly, tu: c.ten });
          }
          if (c.kpT) c.kpT = null; }
        if (!mt && c.daBaoMat) { c.daBaoMat = false; this.ghi(`📶 Điều phối: ${c.ten} liên lạc lại.`); }
      }
    }

    /* ---------- KHÁM PHÁ CHUNG (nơi chưa biết) + TÌM ĐỒ VẬT có ĐỒNG THUẬN ---------- */
    kpBatDau(opt = {}) {
      const g = this.grid, N = g.nx * g.ny; let free = 0; for (let k = 0; k < N; k++) if (!g.occ[k]) free++;
      this.nhiemVu = { loai: "kp", t0: this.t, tXong: null }; this.viecCho = [];
      this.kp = { N, free, pct: 0, song: opt.song !== false, tim: opt.tim || null, tin: [], tTron: -9, tGiao: -9, tQuet: -9, ls: [], xong: false, gia: null };
      for (const c of this.xe) { c.ban = new Uint8Array(N); c.lo = new Int8Array(N); c.kpT = null; c.kpCam = []; c.kpNo = 0; c.path = null; c.tBatDau = this.t; c.tXong = null; c.cham = 0; c.phanh = 0; c.quang = 0; c.trangThai = "khám phá"; }
      this.chung = new Uint8Array(N);
      const o = opt.tim && this.sc.obstacles.find(q => q.id === opt.tim);
      this.ghi(`🗺 Khám phá chung: ${this.xe.length} xe vào nơi chưa biết${o ? `, tìm ${o.label} (cần 2 lần nhìn độc lập mới chốt)` : ""}${this.kp.song ? "" : " – MẤT SÓNG, chỉ trao bản đồ khi gặp nhau"}.`);
    }
    kpQuet(c) {
      const g = this.grid, B = c.ban, L = c.lo, obs = this.obs;
      const mark = (x, y, hit) => { const k = this.GRID.cellOf(g, x, y); if (k < 0) return; L[k] = Math.max(-10, Math.min(20, L[k] + (hit ? 4 : -1))); B[k] = L[k] > 2 ? 2 : L[k] < 0 ? 1 : (B[k] || 1); };
      for (let i = 0; i < 72; i++) { const a = c.yaw + i * Math.PI / 36, dx = Math.cos(a), dy = Math.sin(a); let d = RMAX;
        for (const o of obs) { const t = hit(c.x, c.y, dx, dy, o); if (t < d) d = t; }
        for (let t = 0.05; t < d - 0.05; t += g.cs * 0.7) mark(c.x + t * dx, c.y + t * dy, false); if (d < RMAX) mark(c.x + d * dx, c.y + d * dy, true); }
    }
    kpTron() {
      const K = this.kp, N = K.N, xe = this.xe.filter(c => !c.loi.pitreo);
      for (let a = 0; a < xe.length; a++) for (let b = a + 1; b < xe.length; b++) {
        const A = xe[a], Bx = xe[b], gan = Math.hypot(A.x - Bx.x, A.y - Bx.y) <= 1.5; if (!gan && (!K.song || (this.cungMang && !this.cungMang(A, Bx)))) continue; let n = 0;
        for (let k = 0; k < N; k++) { if (!A.ban[k] && Bx.ban[k]) { A.ban[k] = Bx.ban[k]; A.lo[k] = Bx.lo[k]; n++; } else if (A.ban[k] && !Bx.ban[k]) { Bx.ban[k] = A.ban[k]; Bx.lo[k] = A.lo[k]; n++; } }
        if (!K.song && n > 200) this.ghi(`🔗 ${A.ten} ↔ ${Bx.ten} gặp nhau, trao ${n} ô bản đồ.`);
      }
      const C = this.chung; C.fill(0); for (const c of this.xe) for (let k = 0; k < N; k++) if (c.ban[k] && (!C[k] || c.ban[k] === 2)) C[k] = c.ban[k];
      let biet = 0; for (let k = 0; k < N; k++) if (!this.grid.occ[k] && C[k]) biet++; K.pct = Math.min(100, 100 * biet / K.free);
      if (!K.ls.length || this.t - K.t0L > 2) { K.ls.push({ t: this.t - this.nhiemVu.t0, pct: K.pct }); K.t0L = this.t; }
    }
    kpLuoi(c) {
      const g0 = this.grid, nx = g0.nx, ny = g0.ny, N = nx * ny, st = c.ban, occ = new Uint8Array(N), near = new Uint8Array(N), R1 = Math.ceil(0.2 / g0.cs), R2 = Math.ceil(0.4 / g0.cs);
      for (let k = 0; k < N; k++) if (st[k] === 2) { const i = k % nx, j = (k / nx) | 0;
        for (let dj = -R2; dj <= R2; dj++) for (let di = -R2; di <= R2; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const d2 = di * di + dj * dj; if (d2 > R2 * R2) continue; if (d2 <= R1 * R1) occ[b * nx + a] = 1; else near[b * nx + a] = 1; } }
      return { x0: g0.x0, y0: g0.y0, cs: g0.cs, nx, ny, occ, near };
    }
    kpChon(c) {
      const g = this.kpLuoi(c), st = c.ban, nx = g.nx, N = nx * g.ny, s = this.GRID.cellOf(g, c.x, c.y); if (s < 0) return null;
      const { dist } = this.GRID.dijkstra(g, s, g.occ[s] ? { esc: g.occ } : null), bien = new Uint8Array(N);
      for (let k = 0; k < N; k++) { if (st[k] !== 1 || g.occ[k] || dist[k] >= 1e9) continue; const i = k % nx;
        if ((i > 0 && !st[k - 1]) || (i < nx - 1 && !st[k + 1]) || (k >= nx && !st[k - nx]) || (k + nx < N && !st[k + nx])) bien[k] = 1; }
      const ban = this.xe.filter(o => o !== c && o.kpT && !this.matTich(o)).map(o => o.kpT), seen = new Uint8Array(N); let best = null;
      for (let k = 0; k < N; k++) { if (!bien[k] || seen[k]) continue; const cum = [k]; seen[k] = 1;
        for (let q = 0; q < cum.length; q++) { const cc = cum[q], i = cc % nx, j = (cc / nx) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= g.ny) continue; const n = b * nx + a; if (bien[n] && !seen[n]) { seen[n] = 1; cum.push(n); } } }
        if (cum.length < 2 && dist[cum[0]] * g.cs > 3) continue;
        let m = cum[0]; for (const cc of cum) if (dist[cc] < dist[m]) m = cc;
        const p = this.GRID.ctr(g, m); if (c.kpCam.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.4)) continue;
        let cost = dist[m] * g.cs - 0.05 * Math.min(cum.length, 40); if (ban.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.5)) cost += 6;
        if (!best || cost < best.cost) best = { x: p.x, y: p.y, cost };
      }
      return best;
    }
    thay(c, o) {                                                    // camera 62°, tầm 3 m, không bị tường che
      const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy); if (d > 3 || d < 0.05) return false;
      const e = Math.atan2(Math.sin(Math.atan2(dy, dx) - c.yaw), Math.cos(Math.atan2(dy, dx) - c.yaw)); if (Math.abs(e) > 0.54) return false;
      for (const w of this.obs) if (w.kind === "wall" && hit(c.x, c.y, dx / d, dy / d, w) < d - 0.3) return false; return true;
    }
    gaNhamCamera() {                                                // giả lập: một xe báo nhầm "thấy đồ vật"
      const K = this.kp; if (!K || K.xong || !K.tim) return; const c = this.xe.filter(o => !this.coLoi(o))[1] || this.xe[0];
      const p = { x: c.x + 1.0 * Math.cos(c.yaw), y: c.y + 1.0 * Math.sin(c.yaw) };
      K.gia = { tu: c.ten, p, t: this.t, kt: null }; this.ghi(`👁 ${c.ten} báo: hình như thấy đồ vật ở (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) – camera nhận nhầm. Chờ xác nhận lần 2.`);
    }
    kpTick() {
      const K = this.kp, t = this.t; if (!K || K.xong) return;
      if (t - K.tQuet >= 0.5 / Math.max(1, this.xe.length)) { K.tQuet = t; K.iq = ((K.iq || 0) + 1) % this.xe.length; const c = this.xe[K.iq]; if (c && !c.loi.pitreo && !c.loi.lidar) this.kpQuet(c); }   // quét lần lượt từng xe (mỗi xe vẫn 0,5 s/lần) – tránh dồn việc vào 1 khung hình gây giật
      if (t - K.tTron >= 1) { K.tTron = t; this.kpTron(); }
      // tìm đồ vật: đồng thuận 2 lần nhìn độc lập
      if (K.tim) { const o = this.sc.obstacles.find(q => q.id === K.tim);
        for (const c of this.xe) if (!c.loi.pitreo && this.thay(c, o)) { const tr = K.tin.filter(x => x.ai === c.ten);
          if (!tr.length || t - tr[tr.length - 1].t > 0.5) { K.tin.push({ ai: c.ten, t }); if (K.tin.length === 1) this.ghi(`👁 ${c.ten} báo: thấy ${o.label} – chờ xác nhận lần 2.`); } }
        const ai = [...new Set(K.tin.map(x => x.ai))], mot = K.tin.filter(x => x.ai === K.tin[0]?.ai), du = ai.length >= 2 || (mot.length >= 2 && mot[mot.length - 1].t - mot[0].t >= 2);
        if (du) { K.xong = true; K.tXong = t - this.nhiemVu.t0; this.ghi(`✅ Đồng thuận: ${ai.length >= 2 ? ai.join(" và ") + " cùng thấy" : ai[0] + " nhìn lại vẫn thấy"} ${o.label} sau ${K.tXong.toFixed(0)} s (bản đồ đã biết ${K.pct.toFixed(0)} %) → cả bầy tập trung.`);
          for (const c of this.xe) { c.kpT = null; c.path = null; } this.lenh("vat", K.tim); return; }
        if (K.gia) { const G = K.gia;
          if (!G.kt && t - G.t > 1) { const v = this.xe.filter(c => c.ten !== G.tu && !this.coLoi(c)).sort((a, b) => Math.hypot(a.x - G.p.x, a.y - G.p.y) - Math.hypot(b.x - G.p.x, b.y - G.p.y))[0];
            if (v) { G.kt = v; v.kpT = { x: G.p.x, y: G.p.y, t0: t, kiemTra: true }; this.giao(v, G.p, "kiểm tra tin"); v.trangThai = "đi kiểm tra tin"; this.ghi(`🔍 Điều phối cử ${v.ten} tới kiểm tra tin của ${G.tu}.`); } }
          if (G.kt && (Math.hypot(G.kt.x - G.p.x, G.kt.y - G.p.y) < 0.6 || t - G.t > 40)) { this.ghi(`❎ ${G.kt.ten} tới nơi: không thấy gì → bỏ tin báo nhầm của ${G.tu}, tìm tiếp.`); G.kt.kpT = null; G.kt.path = null; K.gia = null; } }
      }
      if (t - K.tGiao < 1.0 / Math.max(1, this.xe.length)) return; K.tGiao = t;
      let conViec = false, daChon = false; K.ig = ((K.ig || 0) + 1) % this.xe.length;
      for (const c of [...this.xe.slice(K.ig), ...this.xe.slice(0, K.ig)]) {   // mỗi lượt chỉ 1 xe chọn biên mới (Dijkstra nặng) – lần lượt xoay vòng
        if (c.loi.pitreo || this.coLoi(c) && c.path) { conViec = conViec || !!c.path; continue; }
        if (c.kpT && c.kpT.kiemTra) { conViec = true; continue; }
        const T = c.kpT;
        if (T && t - T.t0 > 40) { c.kpCam.push({ x: T.x, y: T.y }); c.kpT = null; c.path = null; }
        if (c.kpT && c.path) { const k = this.GRID.cellOf(this.grid, c.kpT.x, c.kpT.y), nx = this.grid.nx, st = c.ban;
          const conBien = k >= 0 && ((k % nx > 0 && !st[k - 1]) || (k % nx < nx - 1 && !st[k + 1]) || (k >= nx && !st[k - nx]) || (k + nx < K.N && !st[k + nx]) || !st[k]);
          if (conBien) { conViec = true; continue; } }
        if (c.kpNghi > t) continue;                                   // vừa "hết biên" → nghỉ 2 s rồi mới tìm lại (đỡ chạy Dijkstra vô ích)
        if (daChon) { conViec = true; continue; } daChon = true;
        const b = this.kpChon(c);
        if (b && this.giao(c, b, "khám phá")) { c.kpT = { x: b.x, y: b.y, t0: t }; c.trangThai = "tới biên"; c.kpNo = 0; conViec = true; }
        else { if (b) c.kpCam.push(b); else { c.kpNo++; c.kpNghi = t + 2; } c.kpT = null; c.path = null; c.trangThai = "hết biên"; }
      }
      const cu = K.ls.find(q => q.t >= t - this.nhiemVu.t0 - 60), dung = K.pct >= 95 && cu && t - this.nhiemVu.t0 > 60 && K.pct - cu.pct < 0.5;
      if (((!conViec && this.xe.every(c => c.kpNo >= 2 || c.loi.pitreo)) || dung || t - this.nhiemVu.t0 > 900) && !(this.kpChanKetThuc && this.kpChanKetThuc(K))) {   // móc cho honhat-tim-ky.js
        K.xong = true; K.tXong = t - this.nhiemVu.t0; this.kpTron();
        this.ghi(`🏁 Khám phá xong sau ${K.tXong.toFixed(0)} s: bầy vẽ được ${K.pct.toFixed(0)} % mặt bằng${K.tim ? " nhưng CHƯA tìm thấy đồ vật" : ""}. Cả bầy về trạm.`);
        for (const c of this.xe) c.kpT = null; this.lenh("tram");
      }
    }
    ghi(s) { this.nhatKy.push({ t: this.t, s }); if (this.nhatKy.length > 60) this.nhatKy.shift(); }

    /* ---------- tầng lái + phản xạ (20 Hz) ---------- */
    dieuKhien() {
      const [kp, vmax, kn, an] = this.P;
      for (const c of this.xe) {
        this.kiemTraLoi(c);
        const ctrl0 = this.d.ctrl;
        if (c.loi.pitreo) {                                             // tầng trên im lặng → ESP32 phanh sau 0,2 s
          if (this.t - c.loi.pitreo.t >= 0.2) { this.phatHien(c, "pitreo", "ESP32 không nhận lệnh 0,2 s → phanh, đứng yên, đèn báo lỗi (chờ Pi khởi động lại)."); for (const a of c.act) ctrl0[a] = 0; c.trangThai = "Pi treo – đã phanh"; c.lenh = [0, 0]; }
          continue;
        }
        this.lidar(c);
        if (this.xePin && this.xePin(c)) { const ct = this.d.ctrl; for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; continue; }
        if (this.thoatTick && this.thoatTick(c)) continue;             // đang ưu tiên thoát kẹt (honhat-mo-rong.js) – tự điều khiển bánh
        const _dv = this.dinhViVao ? this.dinhViVao(c) : null;
        let vv = 0, w = 0;
        if (c.path && this.t < c.choDen) { c.trangThai = "định vị lại"; }
        else if (c.path) {
          let p = c.path[c.k], d = Math.hypot(p.x - c.x, p.y - c.y); const cuoi = c.k === c.path.length - 1;
          if (!cuoi && d < 0.25) { c.k++; p = c.path[c.k]; d = Math.hypot(p.x - c.x, p.y - c.y); c.dMin = d; c.tTien = this.t; }   // qua được một điểm = có tiến triển
          if (cuoi && d < 0.15 && c.ne) { c.ne = false; c.choDen = this.t + 2; const g0 = c.dichGoc; c.dichGoc = null; this.giao(c, g0, c.ly); c.trangThai = "chờ xe kia qua"; }
          else if (cuoi && d < 0.15 && this.kp && !this.kp.xong) { c.path = null; c.trangThai = "tới biên, quét"; }
          else if (cuoi && d < 0.15 && this.denNoi && this.denNoi(c)) { /* tuần tra / sạc pin / bám người lạ tự xử lý */ }
          else if (cuoi && d < 0.15) { c.path = null; c.trangThai = "xong"; c.tXong = this.t; this.ghi(`✓ ${c.ten} tới nơi sau ${(this.t - c.tBatDau).toFixed(1)} s.`);
            if (!this.coLoi(c) && this.viecCho.length) { const v = this.viecCho.sort((a, b) => Math.hypot(a.dich.x - c.x, a.dich.y - c.y) - Math.hypot(b.dich.x - c.x, b.dich.y - c.y)).shift(); this.ghi(`🔁 ${c.ten} nhận việc ${v.tu} bỏ dở.`); this.giao(c, v.dich, v.ly); } }
          else {
            let e = Math.atan2(p.y - c.y, p.x - c.x) - c.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
            const L = c.lid, trai = Math.min(L[1], L[2]), phai = Math.min(L[10], L[11]), truoc = L[0];
            w = kp * e + kn * (1 / Math.max(phai, 0.05) - 1 / Math.max(trai, 0.05)) * 0.1;
            vv = vmax * Math.max(0, Math.cos(e)) * Math.min(1, Math.max(0, (truoc - an) / 0.3)); if (truoc < an) vv = -0.05;
            w = Math.max(-3, Math.min(3, w)); vv = Math.max(-0.2, Math.min(0.55, c.vcap, vv));
            // nhường: xe ưu tiên hơn (số nhỏ) đang ở ngay phía trước trong 0,6 m → dừng chờ
            const chan = !c.ne && this.xe.find(o => (o.i < c.i || o.thoat) && (o.path || o.thoat) && Math.hypot(o.x - c.x, o.y - c.y) < 0.6 && Math.abs(Math.atan2(Math.sin(Math.atan2(o.y - c.y, o.x - c.x) - c.yaw), Math.cos(Math.atan2(o.y - c.y, o.x - c.x) - c.yaw))) < 1.2);
            if (chan) { vv = 0; w = 0; c.tCho += DT_DK; c.trangThai = `nhường ${chan.ten}`; if (c.tCho > 4) { c.tCho = 0; this.neDuong(c, chan); } }
            else { c.tCho = 0; if (c.trangThai.startsWith("nhường")) c.trangThai = "đang đi"; }
            // tiến triển: 6 s không lại gần điểm tới thêm 5 cm → tìm lại đường (xe khác coi là vật cản)
            if (d < c.dMin - 0.05) { c.dMin = d; c.tTien = this.t; }
            if (this.t - c.tTien > 6 && !chan) { c.nKT = (c.dichKT === c.dich ? (c.nKT || 0) : 0) + 1; c.dichKT = c.dich; if (c.nKT >= 4 && this.boCuoc) this.boCuoc(c); else { this.ghi(`↻ ${c.ten} không tiến 6 s → tìm đường lại.`); this.giao(c, c.dich, c.ly); } }   // honhat-them.js: 4 lần liền không tiến → bỏ đích, không lặp mãi
            else if (this.t - c.tLap > 3 && !chan) { const k = c.k, tr = c.trangThai, tt = c.tTien, dm = c.dMin; if (this.giao(c, c.dich, c.ly)) { c.trangThai = tr; c.tTien = tt; c.dMin = dm; } else c.k = k; }   // tìm lại đường định kỳ KHÔNG xoá đồng hồ tiến triển
          }
        }
        // phản xạ: phanh khẩn cấp (ESP32) – không cần hỏi tầng trên
        const truoc = Math.min(c.lid[0], c.lid[1], c.lid[11]);
        if (vv > 0 && truoc < 0.10) { vv = 0; c.phanh++; }
        if (_dv) this.dinhViRa(c, _dv);
        c.lenh = [vv, w];
        const wl = (vv - w * VET / 2) / R_BANH, wr = (vv + w * VET / 2) / R_BANH, ctrl = this.d.ctrl;
        ctrl[c.act[0]] = c.loi.dongco ? 0 : wl; ctrl[c.act[1]] = wl; ctrl[c.act[2]] = wr; ctrl[c.act[3]] = wr;   // bánh kẹt: động cơ hãm cứng
      }
    }
    vaCham() {
      const ds = this.d.contact, n = ds.size(), ch = new Set(), br = this.m.body_rootid, gb = this.m.geom_bodyid;
      for (let k = 0; k < n; k++) { const ct = ds.get(k), g1 = ct.geom1, g2 = ct.geom2; if (ct.delete) ct.delete(); if (g1 === this.san || g2 === this.san) continue;
        const r1 = br[gb[g1]], r2 = br[gb[g2]]; if (r1 === r2) continue; for (const c of this.xe) if (c.body === r1 || c.body === r2) ch.add(c.i); }
      ds.delete();
      for (const c of this.xe) { const co = ch.has(c.i); if (co) c.tCham = this.t; if (co && !c.dangCham && this.t - (c.tChamCuoi ?? -9) > 1) { c.tChamCuoi = this.t; c.cham++; if (this.nhiemVu) this.ghi(`💥 ${c.ten} chạm vật cản/xe khác.`); } c.dangCham = co || this.t - (c.tCham ?? -9) < 0.3; }
    }

    buoc(giay) {
      const mj = this.mj, dt = this.m.opt.timestep; let n = Math.round(giay / dt);
      while (n-- > 0) {
        if (this.t >= this.tDk) { this.capNhat(); if (this.moRongTick) this.moRongTick(); if (this.dpOn !== false) this.nhipBay(); if (this.kp && !this.kp.xong) this.kpTick(); this.dieuKhien(); this.vaCham(); this.tDk = this.t + DT_DK;
          for (const c of this.xe) { const jv = this.d.qvel, vb = (jv[c.v + 6] + jv[c.v + 7] + jv[c.v + 8] + jv[c.v + 9]) / 4 * R_BANH; if (Math.abs(c.lenh[0]) > 0.05) { c.truot += Math.abs(vb - c.vt) / Math.max(0.05, Math.abs(vb)); c.nTruot++; } } }
        mj.mj_step(this.m, this.d); this.t += dt;
        if (n % 25 === 0) { this.capNhat(); for (const c of this.xe) { if (c.px != null) c.quang += Math.hypot(c.x - c.px, c.y - c.py); c.px = c.x; c.py = c.y; } }
      }
      this.capNhat();
      const N = this.nhiemVu; if (N && N.tXong == null && N.loai !== "kp" && N.loai !== "tuantra" && !this.viecCho.length && this.xe.every(c => !c.path && !c.choDuong && c.tBatDau != null || (N.chiMot != null && c.i !== N.chiMot))) { N.tXong = this.t - N.t0; this.ghi(`🏁 Nhiệm vụ xong sau ${N.tXong.toFixed(1)} s · va chạm ${this.xe.reduce((a, c) => a + c.cham, 0)} · phanh phản xạ ${this.xe.reduce((a, c) => a + c.phanh, 0)}.`); }
    }
  }
  HopNhat.dungXML = dungXML; HopNhat.hit = hit;   // tia–vật cản dùng chung cho các module (mo-rong, them)
  return HopNhat;
});
