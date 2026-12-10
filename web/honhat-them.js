/* BỘ NÃO HỢP NHẤT – MÔ-ĐUN BỔ SUNG (bật/tắt được, gắn vào HopNhat.prototype; không sửa logic cũ)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   1. Chuỗi lệnh        : “tới tủ lạnh rồi vào phòng ngủ, chờ 3 giây, về trạm” – làm lần lượt từng bước.
   2. Thay đổi không gian: đóng/mở cửa, dời đồ vật, thả thùng chắn lối – KHI ĐANG CHẠY.
                           Bầy KHÔNG biết ngay: bản đồ lập đường vẫn là bản cũ cho tới khi một xe
                           nhìn thấy chỗ thay đổi (trong 2,5 m, không bị tường che) → cập nhật bản đồ, tìm đường lại.
   3. YOLO giả lập COCO  : chiếu khối đồ vật lên ảnh camera xe (góc nhìn 62°, cao 10 cm), gán lớp COCO,
                           độ tin cậy giảm theo khoảng cách/bị che/bị cắt mép, có bỏ sót và nhận nhầm.
                           Đồ không có lớp trong COCO (tủ quần áo, kệ, bàn trà…) → không có nhãn, giống đời thực. */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null);
  if (!HN) return;
  const P = HN.prototype, T = 0.05, XA = 300;
  const hit = (ox, oy, dx, dy, o) => {
    if (o.kind === "cyl") { const fx = ox - o.x, fy = oy - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - o.r * o.r, D = b * b - c; if (D < 0) return 1e9; const t = -b - Math.sqrt(D); return t > 0 ? t : 1e9; }
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 1e9 : 1 / dy;
    const t1 = (o.x - o.hx - ox) * ix, t2 = (o.x + o.hx - ox) * ix, t3 = (o.y - o.hy - oy) * iy, t4 = (o.y + o.hy - oy) * iy;
    const tn = Math.max(Math.min(t1, t2), Math.min(t3, t4)), tf = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    return tn <= tf && tn > 0 ? tn : 1e9;
  };
  const NVC = 4;                                     // số thùng chắn lối có sẵn
  const cuaKT = d => d.axis === "y" ? { hx: d.width / 2, hy: T } : { hx: T, hy: d.width / 2 };

  /* ================= 2. THAY ĐỔI KHÔNG GIAN ================= */
  P.themXML = function () {                          // tấm cửa + thùng, đặt xa sân; đưa vào khi cần
    let w = "";
    (this.H.DOORS || []).forEach((d, k) => { const s = cuaKT(d); w += `<geom name="kg_cua${k}" type="box" size="${s.hx} ${s.hy} 0.4" pos="${XA + k} ${XA} 0.4" rgba="0.55 0.36 0.2 1"/>\n`; });
    for (let k = 0; k < NVC; k++) w += `<geom name="kg_vc${k}" type="box" size="0.25 0.25 0.2" pos="${XA + 20 + k} ${XA} 0.2" rgba="0.85 0.7 0.45 1"/>\n`;
    return w;
  };
  const oDung = P.moRongDung;
  P.moRongDung = function () {
    if (oDung) oDung.call(this);
    const G = this.mj.mjtObj.mjOBJ_GEOM, id = n => this.mj.mj_name2id(this.m, G && G.value !== undefined ? G.value : G, n);
    this.kg = { cua: (this.H.DOORS || []).map((d, k) => Object.assign({ kind: "box", x: d.x, y: d.y, them: "cua", ten: d.name, g: id("kg_cua" + k), dong: false }, cuaKT(d))),
      vc: Array.from({ length: NVC }, (_, k) => ({ kind: "box", x: XA, y: XA, hx: 0.25, hy: 0.25, h: 0.4, them: "vc", ten: "thùng chắn lối", g: id("kg_vc" + k), on: false })),
      cho: [], dem: 0 };
    this.kgv = (this.kgv || 0) + 1; this.chuoi = null;
  };
  P.kgGeom = function (g, x, y) { if (g < 0) return; this.m.geom_pos[3 * g] = x; this.m.geom_pos[3 * g + 1] = y; this.mj.mj_forward(this.m, this.d); };
  P.kgBao = function (o, msg) { this.kg.cho = this.kg.cho.filter(r => r.o !== o); this.kg.cho.push({ o, msg, t: this.t }); this.kgv++; };
  P.cuaDong = function (k, dong) {
    const o = this.kg.cua[k]; if (!o || o.dong === !!dong) return false; o.dong = !!dong;
    if (dong) { this.obs.push(o); this.kgGeom(o.g, o.x, o.y); } else { this.obs = this.obs.filter(q => q !== o); this.kgGeom(o.g, XA + k, XA); }
    this.ghi(`🚪 ${dong ? "Đóng" : "Mở"} ${o.ten} (bầy chưa biết – chỉ biết khi có xe nhìn thấy).`); this.kgBao(o, `${o.ten} đã ${dong ? "đóng" : "mở"}`); return true;
  };
  P.thaThung = function (x, y) {
    const k = this.kg.vc.findIndex(v => !v.on) >= 0 ? this.kg.vc.findIndex(v => !v.on) : this.kg.dem++ % NVC, o = this.kg.vc[k];
    if (this.xe.some(c => Math.hypot(c.x - x, c.y - y) < 0.45)) { this.ghi("⚠ Không thả thùng đè lên xe."); return false; }
    if (!o.on) this.obs.push(o); o.on = true; o.x = x; o.y = y; this.kgGeom(o.g, x, y);
    this.ghi(`📦 Thả thùng chắn lối ở (${x.toFixed(1)}, ${y.toFixed(1)}).`); this.kgBao(o, "có thùng chắn lối mới"); return true;
  };
  P.donThung = function () { for (const [k, o] of this.kg.vc.entries()) if (o.on) { o.on = false; this.obs = this.obs.filter(q => q !== o); this.kgGeom(o.g, XA + 20 + k, XA); this.kgBao(o, "thùng chắn lối đã được dọn"); } };
  P.trong = function (o, bo) {                        // chỗ o có trống không (cách đồ ≥ 0,35 m, xa cửa, xe, trạm)
    const B = this.bounds; if (o.x - o.hx < B.x0 + 0.1 || o.x + o.hx > B.x1 - 0.1 || o.y - o.hy < B.y0 + 0.1 || o.y + o.hy > B.y1 - 0.1) return false;
    const ext = q => q.kind === "cyl" ? [q.r, q.r] : [q.hx, q.hy];
    for (const q of this.obs) { if (q === bo) continue; const [a, b] = ext(q); if (Math.max(Math.abs(o.x - q.x) - o.hx - a, Math.abs(o.y - q.y) - o.hy - b) < (q.kind === "wall" ? 0.02 : 0.3)) return false; }
    const xa = p => Math.max(Math.abs(o.x - p.x) - o.hx, Math.abs(o.y - p.y) - o.hy);
    if ((this.H.DOORS || []).some(d => xa(d) < 0.7) || this.xe.some(c => xa(c) < 0.5 || xa(c.nha) < 0.6)) return false;
    return true;
  };
  P.doiDo = function (id) {                          // dời đồ sang phòng khác (giữ kích thước, quay mặt như cũ)
    const o = this.sc.obstacles.find(q => q.id === id); if (!o) return null;
    const R = this.H.ROOMS, cu = this.H.roomAt(o.x, o.y), ks = Object.keys(R).filter(k => k !== cu).concat([cu]);
    const e = o.kind === "cyl" ? { hx: o.r, hy: o.r } : { hx: o.hx, hy: o.hy };
    let seed = (this.t * 1000 + id.length * 7919) | 0; const rnd = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
    for (let n = 0; n < 1500; n++) {
      const k = ks[Math.floor(rnd() * ks.length)], [a, b, c, d] = R[k].rect;
      const x = a + e.hx + 0.15 + rnd() * Math.max(0, b - a - 2 * e.hx - 0.3), y = c + e.hy + 0.15 + rnd() * Math.max(0, d - c - 2 * e.hy - 0.3);
      const thu = { kind: "box", x, y, hx: e.hx, hy: e.hy }; if (Math.hypot(x - o.x, y - o.y) < 1.5 || !this.trong(thu, o)) continue;
      const ap = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([u, v]) => ({ x: x + u * (e.hx + 0.42), y: y + v * (e.hy + 0.42) }))
        .find(p => { const g = this.GRID.cellOf(this.grid, p.x, p.y); return g >= 0 && this.trong({ x: p.x, y: p.y, hx: 0.12, hy: 0.12 }, o); });
      if (!ap) continue;
      const tu = this.H.ROOMS[cu] ? this.H.ROOMS[cu].name : "?"; o.x = x; o.y = y; o.approach = ap; o.moved = true;
      const kk = this.obs.indexOf(o), G = this.mj.mjtObj.mjOBJ_GEOM, g = kk >= 0 ? this.mj.mj_name2id(this.m, G && G.value !== undefined ? G.value : G, "o" + kk) : -1;
      this.kgGeom(g, x, y);
      this.ghi(`🔀 Dời ${o.label}: ${tu} → ${R[k].name}. Trí nhớ của bầy vẫn ghi chỗ cũ.`); this.kgBao(o, `${o.label} không còn ở chỗ cũ / xuất hiện ở ${R[k].name}`);
      o.cuX = o.cuX ?? null; return R[k].name;
    }
    this.ghi(`⚠ Không tìm được chỗ trống để dời ${o.label}.`); return null;
  };
  P.thayKG = function (c, o) {                       // xe c có nhìn thấy chỗ thay đổi o (≤ 2,5 m, không bị tường che)
    if (c.loi.lidar || c.loi.pitreo) return false;
    const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy); if (d > 2.5) return false;
    const ux = dx / (d || 1), uy = dy / (d || 1), toi = d - Math.max(o.hx || o.r || 0, o.hy || o.r || 0) - 0.05;
    return !this.obs.some(q => q !== o && q.kind === "wall" && !q.them && hit(c.x, c.y, ux, uy, q) < toi);
  };
  P.kgTick = function () {
    if (!this.kg || !this.kg.cho.length) return;
    for (const r of this.kg.cho.slice()) { const ai = this.xe.find(c => this.thayKG(c, r.o)); if (!ai) continue;
      this.kg.cho = this.kg.cho.filter(q => q !== r);
      this.grid = this.GRID.build(this.H, { sc: this.sc, allObstacles: () => this.obs.filter(q => !this.kg.cho.some(p => p.o === q && (q.them !== "cua" || q.dong))) });
      this.ghi(`👁 ${ai.ten} thấy ${r.msg} (sau ${(this.t - r.t).toFixed(1)} s) → cập nhật bản đồ chung, các xe tìm đường lại.`);
      for (const c of this.xe) { if (this.coLoi(c)) continue; const vc = c.path && c.dich ? { p: c.dich, ly: c.ly } : c.choDuong; if (!vc) continue;
        c.choDuong = null; if (this.giao(c, vc.p, vc.ly)) { if (!c.path || vc === c.choDuong) continue; } else { c.choDuong = vc; c.trangThai = "chờ đường mở"; this.ghi(`⏸ ${c.ten}: không còn đường – đứng chờ, sẽ tự đi tiếp khi lối mở.`); } }
    }
  };

  /* ================= 1. CHUỖI LỆNH ================= */
  const tach = s => String(s).split(/\s*(?:[,;→]|->|\brồi\b|\broi\b|\bsau đó\b|\bsau do\b|\btiếp theo\b|\btiep theo\b|\bxong thì\b|\bxong thi\b)\s*/i).map(x => x.trim()).filter(Boolean);
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  const oLenh = P.lenhChu;
  P.lenhChu = function (txt) {
    const b = tach(txt);
    if (b.length < 2) { if (/^(dung|stop)|\bdung lai\b|\bhuy\b/.test(norm(txt)) && this.chuoi) { this.ghi("⏹ Hủy chuỗi lệnh."); this.chuoi = null; } return oLenh.call(this, txt); }
    this.chuoi = { buoc: b, k: -1, t0: this.t }; this.ghi(`🔗 Chuỗi ${b.length} bước: ${b.map((x, i) => `${i + 1}) ${x}`).join(" → ")}`);
    this.chuoiTiep(); return `Chuỗi ${b.length} bước: ${b.map((x, i) => `${i + 1}) ${x}`).join(" → ")}`;
  };
  P.chuoiTiep = function () {
    const C = this.chuoi; if (!C) return; C.k++;
    if (C.k >= C.buoc.length) { this.ghi(`✅ Hoàn thành chuỗi ${C.buoc.length} bước sau ${(this.t - C.t0).toFixed(1)} s.`); this.chuoi = null; return; }
    const s = C.buoc[C.k], n = norm(s), cho = n.match(/^(?:cho|doi|nghi)\s*(\d+(?:[.,]\d+)?)\s*(?:giay|s\b)?/);
    C.tB = this.t; C.cho = null;
    if (cho) { C.cho = this.t + parseFloat(cho[1].replace(",", ".")); this.ghi(`⏳ Bước ${C.k + 1}: chờ ${cho[1]} giây.`); return; }
    const tl = oLenh.call(this, s); this.ghi(`▶ Bước ${C.k + 1}/${C.buoc.length}: “${s}” → ${tl}`);
    if (/^Chưa hiểu|^Không có|^Chưa nhận/.test(tl)) { this.ghi(`⚠ Dừng chuỗi ở bước ${C.k + 1}: chưa hiểu “${s}”.`); this.chuoi = null; }
    else if (/tuan tra/.test(n)) { this.ghi("ℹ Tuần tra là việc không có điểm kết thúc – chuỗi dừng ở đây."); this.chuoi = null; }
  };
  P.chuoiTick = function () {
    const C = this.chuoi; if (!C) return;
    if (C.cho != null) { if (this.t >= C.cho) this.chuoiTiep(); return; }
    if (this.t - C.tB < 1.5) return;
    const ban = this.xe.some(c => c.path && !this.coLoi(c)) || (this.kp && !this.kp.xong) || (this.viecCho && this.viecCho.length);
    if (!ban) this.chuoiTiep();
  };
  const oTick = P.moRongTick;
  P.moRongTick = function () { if (oTick) oTick.call(this); this.kgTick(); this.chuoiTick(); };

  /* ================= 3. YOLO GIẢ LẬP THEO COCO ================= */
  const VI = { couch: "sofa", bed: "giường", refrigerator: "tủ lạnh", tv: "tivi", "dining table": "bàn", chair: "ghế", "potted plant": "chậu cây", sink: "bồn rửa", oven: "lò/bếp", person: "người", cat: "mèo" };
  const NHAM = { chair: "couch", couch: "chair", "dining table": "bed", oven: "refrigerator", sink: "toilet", tv: "laptop" };
  const bam = (a, b) => { let h = 2166136261 ^ a; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
  function yoloGiaLap(hn, i, W = 640, Hh = 480) {
    const c = hn.xe[i]; if (!c) return [];
    const cx = c.x + 0.09 * Math.cos(c.yaw), cy = c.y + 0.09 * Math.sin(c.yaw), cz = 0.1, fx = Math.cos(c.yaw), fy = Math.sin(c.yaw), rx = fy, ry = -fx;
    const f = (Hh / 2) / Math.tan(31 * Math.PI / 180), khung = Math.floor(hn.t * 4), out = [];
    const ung = hn.sc.obstacles.filter(o => o.yolo && o.kind !== "wall").map(o => ({ o, lop: o.yolo, h: o.h || 0.6, id: o.id }))
      .concat((hn.nguoi || []).filter(n => n.on).map(n => ({ o: { kind: "cyl", x: n.x, y: n.y, r: n.r }, lop: n.k === 2 ? "cat" : "person", h: n.k === 2 ? 0.3 : 1.65, id: "ng" + n.k })));
    for (const u of ung) {
      const o = u.o, ex = o.kind === "cyl" ? o.r : o.hx, ey = o.kind === "cyl" ? o.r : o.hy;
      const dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy), sau = dx * fx + dy * fy; if (sau < 0.15 || d > 7) continue;
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, ok = 0;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const z of [0, u.h]) {
        const px = o.x + sx * ex - cx, py = o.y + sy * ey - cy, zc = px * fx + py * fy; if (zc < 0.05) continue; ok++;
        const uu = W / 2 + f * (px * rx + py * ry) / zc, vv = Hh / 2 - f * (z - cz) / zc; u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv); }
      if (ok < 2 || u1 < 0 || u0 > W || v1 < 0 || v0 > Hh) continue;
      const dt = (u1 - u0) * (v1 - v0), a0 = Math.max(0, u0), a1 = Math.min(W, u1), b0 = Math.max(0, v0), b1 = Math.min(Hh, v1), conLai = (a1 - a0) * (b1 - b0) / (dt || 1);
      if ((a1 - a0) < 14 || (b1 - b0) < 14) continue;                               // quá nhỏ trên ảnh → YOLO nano bỏ qua
      let thay = 0; const mau = [[0, 0.5], [-0.7, 0.5], [0.7, 0.5], [0, 0.9], [0, 0.15]];
      for (const [k, zf] of mau) { const tx = o.x + k * ex * rx, ty = o.y + k * ey * ry, ddx = tx - cx, ddy = ty - cy, L = Math.hypot(ddx, ddy) || 1, ux = ddx / L, uy = ddy / L, zz = zf * u.h;
        const che = hn.obs.some(q => q !== o && !(q.id && q.id === u.id) && hit(cx, cy, ux, uy, q) < L - Math.max(ex, ey) && (q.kind === "wall" || (q.h || 0.6) > zz)); if (!che) thay++; }
      const vis = thay / mau.length; if (vis < 0.3) continue;
      const nhieu = bam(khung, u.id) - 0.5;
      let conf = 0.93 - 0.075 * Math.max(0, d - 1.2) - 0.35 * (1 - vis) - (conLai < 0.6 ? 0.18 : 0) + 0.06 * nhieu;
      if (bam(khung + 7, u.id) < Math.min(0.5, 0.02 + 0.05 * Math.max(0, d - 3))) continue;      // bỏ sót, tăng theo khoảng cách
      let lop = u.lop; if (NHAM[lop] && bam(khung + 13, u.id) < 0.06 + 0.03 * Math.max(0, d - 2)) { lop = NHAM[lop]; conf -= 0.25; }   // nhận nhầm
      conf = Math.max(0, Math.min(0.97, conf)); if (conf < 0.35) continue;
      const j = 3 * nhieu; out.push({ lop, vi: VI[lop] || "", conf, d, box: [a0 + j, b0 + j, a1 - j, b1 - j], that: u.lop, ten: o.label || VI[u.lop] });
    }
    return out.sort((a, b) => b.conf - a.conf);
  }
  function veHop(g, ds, W = 640, Hh = 480, mauThat) {
    const MAU = ["#E3121B", "#1F5FA8", "#2E7D32", "#7B3FA0", "#D98E04", "#00838F"], ten = [];
    const z = Math.max(1, g.canvas.width / 640); g.save(); g.lineWidth = 3 * z; g.font = `bold ${17 * z}px system-ui,sans-serif`;
    for (const v of ds) { let k = ten.indexOf(v.lop); if (k < 0) { ten.push(v.lop); k = ten.length - 1; } const m = mauThat || MAU[k % MAU.length], [x0, y0, x1, y1] = v.box;
      g.strokeStyle = m; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const s = `${v.lop} ${v.conf.toFixed(2)}`, w = g.measureText(s).width + 10 * z, hh = 24 * z, ty = y0 > hh ? y0 - hh : y0;
      g.fillStyle = m; g.fillRect(x0 - 1.5 * z, ty, w, hh); g.fillStyle = "#fff"; g.fillText(s, x0 + 4 * z, ty + 18 * z); }
    g.restore();
  }
  root.YoloSim = { yoloGiaLap, veHop, VI };
})(typeof self !== "undefined" ? self : globalThis);
