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
  function dungXML(xeXml, obs, starts) {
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
    return dau + w + "</worldbody>\n<actuator>" + a + "</actuator>\n</mujoco>";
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
      this.xml = dungXML(this.xeXml, this.obs, starts);
      this.m = mj.MjModel.from_xml_string(this.xml); this.d = new mj.MjData(this.m); mj.mj_forward(this.m, this.d);
      const id = (t, s) => mj.mj_name2id(this.m, t && t.value !== undefined ? t.value : t, s), J = mj.mjtObj.mjOBJ_JOINT, A = mj.mjtObj.mjOBJ_ACTUATOR, BD = mj.mjtObj.mjOBJ_BODY;
      this.san = id(mj.mjtObj.mjOBJ_GEOM, "san");
      this.xe = starts.map((s, i) => {
        const jg = id(J, `c${i}_goc`);
        return { i, ten: "R" + (i + 1), mau: MAU[i % MAU.length], q: this.m.jnt_qposadr[jg], v: this.m.jnt_dofadr[jg], body: id(BD, `c${i}_xe`),
          act: ["m_tt", "m_st", "m_tp", "m_sp"].map(a => id(A, `c${i}_${a}`)), nha: s, path: null, k: 0, trangThai: "chờ lệnh",
          lid: new Float64Array(NRAY).fill(RMAX), lenh: [0, 0], cham: 0, dangCham: false, phanh: 0, quang: 0, truot: 0, nTruot: 0, tCho: 0, tTien: 0, dMin: 1e9, tBatDau: null, tXong: null, x: s.x, y: s.y, yaw: s.yaw, vt: 0 };
      });
      this.t = 0; this.tDk = 0; this.nhiemVu = null; this.nhatKy = []; this.capNhat();
      return this;
    }

    capNhat() { const q = this.d.qpos, v = this.d.qvel; for (const c of this.xe) { const a = c.q, w = q[a + 3], z = q[a + 6]; c.x = q[a]; c.y = q[a + 1]; c.yaw = Math.atan2(2 * (w * z + q[a + 4] * q[a + 5]), 1 - 2 * (q[a + 5] ** 2 + z * z)); c.vt = v[c.v] * Math.cos(c.yaw) + v[c.v + 1] * Math.sin(c.yaw); c.lat = c.q; } }

    lidar(c) {
      const ox = c.x + LIDAR_DX * Math.cos(c.yaw), oy = c.y + LIDAR_DX * Math.sin(c.yaw), cac = this.xe.filter(o => o !== c).map(o => ({ kind: "cyl", x: o.x, y: o.y, r: R_XE }));
      for (let s = 0; s < NRAY; s++) {
        let m = RMAX;
        for (let j = 0; j < NSUB; j++) {
          const a = c.yaw + s * 2 * Math.PI / NRAY + (j - (NSUB - 1) / 2) * 2 * Math.PI / NRAY / NSUB, dx = Math.cos(a), dy = Math.sin(a);
          for (const o of this.obs) { if (Math.abs(o.x - ox) > m + 2 && Math.abs(o.y - oy) > m + 2) continue; const t = hit(ox, oy, dx, dy, o); if (t < m) m = t; }
          for (const o of cac) { const t = hit(ox, oy, dx, dy, o); if (t < m) m = t; }
        }
        c.lid[s] = m;
      }
    }

    /* ---------- tầng nhiệm vụ ---------- */
    giao(c, p, ly) {
      const others = this.xe.filter(o => o !== c).map(o => ({ x: o.x, y: o.y }));
      const path = this.GRID.plan(this.grid, c, p, others, true) || this.GRID.plan(this.grid, c, p, others, false);
      if (!path) { c.trangThai = "không có đường"; c.path = null; this.ghi(`⚠ ${c.ten}: không tìm được đường tới (${p.x.toFixed(1)}, ${p.y.toFixed(1)}).`); return false; }
      const wp = path.filter((q, i) => i > 0 && (i % 2 === 0 || i === path.length - 1));
      c.path = wp.length ? wp : [p]; c.k = 0; c.dich = p; c.trangThai = "đang đi"; c.tTien = this.t; c.dMin = 1e9; c.tCho = 0; c.tLap = this.t;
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
      this.nhiemVu = { loai, arg, t0: this.t, tXong: null };
      for (const c of this.xe) { c.tBatDau = null; c.tXong = null; c.cham = 0; c.phanh = 0; c.quang = 0; c.truot = 0; c.nTruot = 0; }
      let dich;
      if (loai === "vat") { const o = this.sc.obstacles.find(q => q.id === arg); const p = o.approach || { x: o.x, y: o.y }; dich = this.vongQuanh(p, this.xe.length); this.ghi(`▶ Cả bầy tới ${o.label}.`); }
      else if (loai === "phong") { const R = this.H.ROOMS[arg]; dich = this.vongQuanh(R.center, this.xe.length); this.ghi(`▶ Cả bầy tới ${R.name}.`); }
      else if (loai === "tram") { dich = this.xe.map(c => c.nha); this.ghi("▶ Cả bầy về trạm."); }
      else if (loai === "diem") { const c = this.xe[arg.i]; this.nhiemVu.chiMot = c.i; this.giao(c, arg.p, "điểm chọn"); this.ghi(`▶ ${c.ten} tới điểm (${arg.p.x.toFixed(1)}, ${arg.p.y.toFixed(1)}).`); return; }
      const thuTu = this.xe.slice().sort((a, b) => Math.hypot(a.x - dich[0].x, a.y - dich[0].y) - Math.hypot(b.x - dich[0].x, b.y - dich[0].y));
      thuTu.forEach((c, j) => this.giao(c, loai === "tram" ? c.nha : dich[Math.min(j, dich.length - 1)]));
    }
    ghi(s) { this.nhatKy.push({ t: this.t, s }); if (this.nhatKy.length > 60) this.nhatKy.shift(); }

    /* ---------- tầng lái + phản xạ (20 Hz) ---------- */
    dieuKhien() {
      const [kp, vmax, kn, an] = this.P;
      for (const c of this.xe) {
        this.lidar(c);
        let vv = 0, w = 0;
        if (c.path) {
          let p = c.path[c.k], d = Math.hypot(p.x - c.x, p.y - c.y); const cuoi = c.k === c.path.length - 1;
          if (!cuoi && d < 0.25) { c.k++; p = c.path[c.k]; d = Math.hypot(p.x - c.x, p.y - c.y); }
          if (cuoi && d < 0.15) { c.path = null; c.trangThai = "xong"; c.tXong = this.t; this.ghi(`✓ ${c.ten} tới nơi sau ${(this.t - c.tBatDau).toFixed(1)} s.`); }
          else {
            let e = Math.atan2(p.y - c.y, p.x - c.x) - c.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
            const L = c.lid, trai = Math.min(L[1], L[2]), phai = Math.min(L[10], L[11]), truoc = L[0];
            w = kp * e + kn * (1 / Math.max(phai, 0.05) - 1 / Math.max(trai, 0.05)) * 0.1;
            vv = vmax * Math.max(0, Math.cos(e)) * Math.min(1, Math.max(0, (truoc - an) / 0.3)); if (truoc < an) vv = -0.05;
            w = Math.max(-3, Math.min(3, w)); vv = Math.max(-0.2, Math.min(0.55, vv));
            // nhường: xe ưu tiên hơn (số nhỏ) đang ở ngay phía trước trong 0,6 m → dừng chờ
            const chan = this.xe.find(o => o.i < c.i && o.path && Math.hypot(o.x - c.x, o.y - c.y) < 0.6 && Math.abs(Math.atan2(Math.sin(Math.atan2(o.y - c.y, o.x - c.x) - c.yaw), Math.cos(Math.atan2(o.y - c.y, o.x - c.x) - c.yaw))) < 1.2);
            if (chan) { vv = 0; w = 0; c.tCho += DT_DK; c.trangThai = `nhường ${chan.ten}`; if (c.tCho > 5) { c.tCho = 0; this.giao(c, c.dich, c.ly); } }
            else { c.tCho = 0; if (c.trangThai.startsWith("nhường")) c.trangThai = "đang đi"; }
            // tiến triển: 6 s không lại gần điểm tới thêm 5 cm → tìm lại đường (xe khác coi là vật cản)
            if (d < c.dMin - 0.05) { c.dMin = d; c.tTien = this.t; }
            if (this.t - c.tTien > 6 && !chan) { this.ghi(`↻ ${c.ten} không tiến 6 s → tìm đường lại.`); this.giao(c, c.dich, c.ly); }
            else if (this.t - c.tLap > 3) { const k = c.k, tr = c.trangThai; if (this.giao(c, c.dich, c.ly)) c.trangThai = tr; else c.k = k; }
          }
        }
        // phản xạ: phanh khẩn cấp (ESP32) – không cần hỏi tầng trên
        const truoc = Math.min(c.lid[0], c.lid[1], c.lid[11]);
        if (vv > 0 && truoc < 0.10) { vv = 0; c.phanh++; }
        c.lenh = [vv, w];
        const wl = (vv - w * VET / 2) / R_BANH, wr = (vv + w * VET / 2) / R_BANH, ctrl = this.d.ctrl;
        ctrl[c.act[0]] = wl; ctrl[c.act[1]] = wl; ctrl[c.act[2]] = wr; ctrl[c.act[3]] = wr;
      }
    }
    vaCham() {
      const ds = this.d.contact, n = ds.size(), ch = new Set(), br = this.m.body_rootid, gb = this.m.geom_bodyid;
      for (let k = 0; k < n; k++) { const ct = ds.get(k), g1 = ct.geom1, g2 = ct.geom2; if (ct.delete) ct.delete(); if (g1 === this.san || g2 === this.san) continue;
        const r1 = br[gb[g1]], r2 = br[gb[g2]]; if (r1 === r2) continue; for (const c of this.xe) if (c.body === r1 || c.body === r2) ch.add(c.i); }
      ds.delete();
      for (const c of this.xe) { const co = ch.has(c.i); if (co && !c.dangCham) { c.cham++; if (this.nhiemVu) this.ghi(`💥 ${c.ten} chạm vật cản/xe khác.`); } c.dangCham = co; }
    }

    buoc(giay) {
      const mj = this.mj, dt = this.m.opt.timestep; let n = Math.round(giay / dt);
      while (n-- > 0) {
        if (this.t >= this.tDk) { this.capNhat(); this.dieuKhien(); this.vaCham(); this.tDk = this.t + DT_DK;
          for (const c of this.xe) { const jv = this.d.qvel, vb = (jv[c.v + 6] + jv[c.v + 7] + jv[c.v + 8] + jv[c.v + 9]) / 4 * R_BANH; if (Math.abs(c.lenh[0]) > 0.05) { c.truot += Math.abs(vb - c.vt) / Math.max(0.05, Math.abs(vb)); c.nTruot++; } } }
        mj.mj_step(this.m, this.d); this.t += dt;
        if (n % 25 === 0) { this.capNhat(); for (const c of this.xe) { if (c.px != null) c.quang += Math.hypot(c.x - c.px, c.y - c.py); c.px = c.x; c.py = c.y; } }
      }
      this.capNhat();
      const N = this.nhiemVu; if (N && N.tXong == null && this.xe.every(c => !c.path && c.tBatDau != null || (N.chiMot != null && c.i !== N.chiMot))) { N.tXong = this.t - N.t0; this.ghi(`🏁 Nhiệm vụ xong sau ${N.tXong.toFixed(1)} s · va chạm ${this.xe.reduce((a, c) => a + c.cham, 0)} · phanh phản xạ ${this.xe.reduce((a, c) => a + c.phanh, 0)}.`); }
    }
  }
  HopNhat.dungXML = dungXML;
  return HopNhat;
});
