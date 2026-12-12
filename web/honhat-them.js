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
    this.obs.forEach((o, k) => { if (!o.them) o.gid = id("o" + k); });     // nhớ số hiệu geom của từng đồ (dời/ẩn đồ không phụ thuộc thứ tự mảng)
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
      const kk = this.obs.indexOf(o), G = this.mj.mjtObj.mjOBJ_GEOM, g = o.gid != null ? o.gid : kk >= 0 ? this.mj.mj_name2id(this.m, G && G.value !== undefined ? G.value : G, "o" + kk) : -1;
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

  P.datXe = function (i, x, y) {                    // nhấc xe đặt chỗ khác (như người cầm xe đặt xuống) – xe tự định vị lại
    const c = this.xe[i]; if (!c) return false;
    const o = { x, y, hx: 0.12, hy: 0.12 }, B = this.bounds;
    if (x < B.x0 + 0.15 || x > B.x1 - 0.15 || y < B.y0 + 0.15 || y > B.y1 - 0.15 || this.obs.some(q => { const a = q.kind === "cyl" ? q.r : q.hx, b = q.kind === "cyl" ? q.r : q.hy; return Math.abs(x - q.x) < a + 0.14 && Math.abs(y - q.y) < b + 0.14; })
      || this.xe.some(d => d !== c && Math.hypot(d.x - x, d.y - y) < 0.3)) { this.ghi(`⚠ Chỗ đó không đặt được ${c.ten} (vướng đồ/xe/tường).`); return false; }
    const q = this.d.qpos, v = this.d.qvel; q[c.q] = x; q[c.q + 1] = y; q[c.q + 2] = 0.045; for (let k = 0; k < 10; k++) v[c.v + k] = 0;
    this.mj.mj_forward(this.m, this.d); this.capNhat(); c.path = null; c.choDuong = null; c.trangThai = "chờ lệnh";
    this.ghi(`📍 Đặt ${c.ten} xuống (${x.toFixed(1)}, ${y.toFixed(1)}) – như bị bắt cóc: xe tự định vị lại bằng lidar + mốc.`); return true;
  };

  /* ================= 4. CẢNH GIỚI KIỂU BẢN NHÀ (chia vùng + “mùi” chia sẻ + giữ chỗ) =================
     Bản Nhà dùng luật này (swarm.js guardStart); bản Hợp nhất trước đây chỉ cho mỗi xe đi vòng các phòng theo thứ tự
     → hai xe hay cùng tới một chỗ, không biết nhau. Nay:
     • Chia vùng: mỗi xe nhận một nhóm phòng gần nhau (tham lam theo quãng đường) → được cộng điểm ở vùng mình.
     • “Mùi” (kiểu kiến): mỗi điểm quan sát có giờ xem gần nhất; xe chỉ biết giờ của xe nào LIÊN LẠC được với nó
       (sóng trực tiếp hoặc qua lưới trạm) – mất sóng thì mỗi xe chỉ biết phần mình.
     • Giữ chỗ (kiểu ong báo chỗ): điểm một xe đang tới thì xe khác liên lạc được sẽ không chọn trùng.
     • Chọn điểm: điểm = (đã lâu chưa ai xem) − 8 × quãng đường + 40 nếu thuộc vùng mình; mọi chỗ còn mới (< 30 s) → nghỉ.
     • Xe hỏng/hết pin: không giữ chỗ nữa, điểm của nó “cũ” dần → xe khác tự phủ thay, không cần chia lại. */
  P.ttDiem = function () {                           // các điểm quan sát: tâm phòng; phòng dài thì 2 điểm
    const ds = [];
    for (const [q, R] of Object.entries(this.H.ROOMS)) { const [a, b, c, d] = R.rect, w = b - a, h = d - c, ok = p => { const g = this.GRID.cellOf(this.grid, p.x, p.y); return g >= 0 && !this.grid.occ[g]; };
      const cand = (w * h > 14 && Math.max(w, h) > 4.5) ? (w > h ? [{ x: a + w * 0.3, y: R.center.y }, { x: a + w * 0.7, y: R.center.y }] : [{ x: R.center.x, y: c + h * 0.3 }, { x: R.center.x, y: c + h * 0.7 }]) : [R.center];
      cand.forEach((p, j) => { let pp = ok(p) ? p : (ok(R.center) ? R.center : null); if (pp) ds.push({ key: q + "#" + j, q, p: { x: pp.x, y: pp.y } }); }); }
    return ds;
  };
  P.ttLienLac = function (a, b) { return a === b || (a.buocMang != null && b.buocMang != null) || this.lienKet(a, b); };
  P.batTuanTra = function () {
    this.tuanTra = true; this.nhiemVu = { loai: "tuantra", t0: this.t, tXong: null };
    const vp = this.ttDiem(), song = this.xe.filter(c => !this.coLoi(c)), rooms = [...new Set(vp.map(v => v.q))];
    const st = song.map(c => ({ c, at: { x: c.x, y: c.y }, used: 0, list: [] })), left = new Set(rooms);
    while (left.size && st.length) { let best = null; for (const s0 of st) for (const q of left) { const R = this.H.ROOMS[q].center, k = s0.used + Math.hypot(R.x - s0.at.x, R.y - s0.at.y) + s0.list.length * 2; if (!best || k < best.k) best = { s0, q, k }; }
      best.s0.used = best.k; best.s0.at = this.H.ROOMS[best.q].center; best.s0.list.push(best.q); left.delete(best.q); }
    this.tt = { vp, period: 30, t0: this.t, vung: {}, trung: 0, nhuong: 0 };
    for (const c of this.xe) { c.vpBiet = {}; c.vpGiu = null; c.ttNghi = 0; }
    for (const s0 of st) this.tt.vung[s0.c.i] = s0.list;
    this.ghi(`🛡 Cảnh giới ${vp.length} điểm: ${st.map(s0 => `${s0.c.ten} giữ ${s0.list.map(q => this.H.ROOMS[q].name).join(", ")}`).join(" · ")}. Xe liên lạc được thì chia sẻ “mùi” (giờ xem gần nhất) và không chọn trùng.`);
    for (const c of song) if (!c.pinMode) this.tuanTiep(c);
  };
  P.tuanTiep = function (c) {
    const M = this.tt; if (!M) return;
    if (c.vpGiu && Math.hypot(c.x - c.vpGiu.p.x, c.y - c.vpGiu.p.y) < 0.8) c.vpBiet[c.vpGiu.key] = this.t;     // vừa tới nơi → ghi giờ xem
    c.vpGiu = null;
    const ban = this.xe.filter(o => o !== c && o.vpGiu && !this.coLoi(o) && this.ttLienLac(c, o)), giu = new Set(ban.map(o => o.vpGiu.key));
    const cua = new Set(M.vung[c.i] || []), here = this.H.roomAt(c.x, c.y);
    const choPhep = this.ttChoPhep ? this.ttChoPhep(c) : null;     // chế độ “cố định theo vùng” (honhat-kichban.js)
    let best = null, bs = -1e9, boQua = null;
    for (const v of M.vp) { const age = this.t - (c.vpBiet[v.key] ?? M.t0 - 60), d = Math.hypot(v.p.x - c.x, v.p.y - c.y) / 1.5;
      const sc = age - 8 * d + (cua.has(v.q) ? 40 : 0) + (v.q === here ? -15 : 0);
      if (c.vpBo && c.vpBo[v.key] > this.t) continue;
      if (choPhep && !choPhep.has(v.q)) continue;
      if (giu.has(v.key)) { if (sc > bs) boQua = v; continue; } if (sc > bs) { bs = sc; best = v; } }
    if (!best || this.t - (c.vpBiet[best.key] ?? M.t0 - 60) < M.period) { c.path = null; c.trangThai = "cảnh giới: nghỉ (mọi chỗ còn mới)"; c.ttNghi = this.t + 3; return; }
    if (boQua && boQua.key !== best.key) { M.nhuong++; const o = ban.find(x => x.vpGiu.key === boQua.key); if (M.nhuong <= 6 || M.nhuong % 10 === 0) this.ghi(`🐝 ${c.ten} biết ${o.ten} đang tới ${this.H.ROOMS[boQua.q].name} → chọn ${this.H.ROOMS[best.q].name}.`); }
    const chu = Object.entries(M.vung).find(([k, z]) => z.includes(best.q)), ox = chu && this.xe[+chu[0]];
    if (ox && ox !== c && (this.coLoi(ox) || ox.pinMode) && !c.phuThay?.[ox.i]) { (c.phuThay = c.phuThay || {})[ox.i] = true; this.ghi(`🛡 ${c.ten} phủ thay vùng của ${ox.ten} (${this.coLoi(ox) ? "đang lỗi" : "đi sạc"}).`); }
    c.vpGiu = best; if (this.giao(c, best.p, "cảnh giới")) c.trangThai = `cảnh giới: ${this.H.ROOMS[best.q].name}`; else { (c.vpBo = c.vpBo || {})[best.key] = this.t + 20; c.vpGiu = null; c.ttNghi = this.t + 1; if (!c.vpBoBao || this.t - c.vpBoBao > 20) { c.vpBoBao = this.t; this.ghi(`⚠ ${c.ten} chưa có đường tới ${this.H.ROOMS[best.q].name} (lối bị chắn?) – tạm bỏ qua 20 s, chỗ đó vẫn tính là CHƯA xem.`); } }
  };
  P.boCuoc = function (c) {                         // 4 lần × 6 s không lại gần đích → lối bị chắn (thường là xe hỏng nằm giữa cửa)
    const chan = this.xe.find(o => o !== c && (this.coLoi(o) || !o.path) && Math.hypot(o.x - c.x, o.y - c.y) < 1.0);
    this.ghi(`⛔ ${c.ten} 24 s không tới gần được đích${chan ? ` – lối bị ${chan.ten}${this.coLoi(chan) ? " (đang hỏng)" : ""} chắn` : " (lối hẹp/bị chắn)"} → bỏ đích này, báo trạm.`);
    c.nKT = 0; c.path = null;
    if (this.tuanTra && this.tt && c.vpGiu) { (c.vpBo = c.vpBo || {})[c.vpGiu.key] = this.t + 60; c.vpGiu = null; this.tuanTiep(c); }
    else c.trangThai = "không tới được";
  };
  P.ttTick = function () {
    const M = this.tt; if (!this.tuanTra || !M) return;
    const S = this.xe.filter(c => !c.loi.pitreo && !c.loi.hetpin);              // chia sẻ “mùi” giữa các xe liên lạc được
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (this.ttLienLac(S[i], S[j])) { const a = S[i].vpBiet, b = S[j].vpBiet; for (const k in b) if (!(a[k] >= b[k])) a[k] = b[k]; for (const k in a) if (!(b[k] >= a[k])) b[k] = a[k]; }
    for (const c of this.xe) { if (this.coLoi(c)) c.vpGiu = null;
      if (c.vpGiu && c.path) for (const o of this.xe) if (o !== c && o.vpGiu && o.vpGiu.key === c.vpGiu.key && o.path) M.trung += 0.5 / 60;    // đo trùng (để so sánh)
      if (!c.path && c.ttNghi && this.t > c.ttNghi && !this.coLoi(c) && !c.pinMode && !c.vai) { c.ttNghi = 0; this.tuanTiep(c); } }
  };

  /* ================= 1. CHUỖI LỆNH ================= */
  const tach = s => String(s).split(/\s*(?:[,;→]|->|\brồi\b|\broi\b|\bsau đó\b|\bsau do\b|\btiếp theo\b|\btiep theo\b|\bxong thì\b|\bxong thi\b)\s*/i).map(x => x.trim()).filter(Boolean);
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  /* ---- hiểu lệnh linh hoạt: không dấu, sai chính tả nhẹ, nhiều cách nói, nhiều xe trong một câu ---- */
  const SO = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6 };
  const lev = (a, b) => { if (Math.abs(a.length - b.length) > 1) return 9; const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
  const tuKhop = (w, x) => w === x || (w.length >= 4 && x.length >= 4 && lev(w, x) <= 1);
  /* số đọc bằng chữ → chữ số: “ba giây” → “3 giay”, “mười lăm” → 15, “hai mươi” → 20, “nửa phút” → 30 giây, “một phút” → 60 giây */
  const DV = { khong: 0, mot: 1, mott: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
  function docSo(cum) { const w = cum.split(" ").filter(x => x !== "linh" && x !== "le"); let v = 0, i = 0;
    if (w[0] === "muoi") { v = 10; i = 1; } else if (DV[w[0]] != null && w[1] === "muoi") { v = DV[w[0]] * 10; i = 2; } else if (DV[w[0]] != null && w.length === 1) return DV[w[0]];
    if (i && w[i] != null && DV[w[i]] != null) v += DV[w[i]] === 1 && w[i] === "mot" && v >= 20 ? 1 : DV[w[i]]; return i ? v : null; }
  function soHoa(n) {
    n = n.replace(/\bnua phut\b/g, " 30 giay ").replace(/\b(\d+)\s*(?:s|sec|giay|g)\b/g, " $1 giay ");
    n = n.replace(/\b((?:muoi|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|linh|le)(?:\s+(?:muoi|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|linh|le)){0,3})\s+(giay|phut)\b/g, (m, c, u) => { const v = docSo(c); return v == null ? m : ` ${v} ${u} `; });
    return n.replace(/\b(\d+)\s*phut\b/g, (m, k) => ` ${+k * 60} giay `);
  }
  function vietLai(txt) {                          // đưa câu nói tự nhiên về dạng bộ não quy tắc hiểu
    let n = " " + norm(txt).replace(/[.!?]+/g, " ") + " ";
    n = soHoa(n);
    n = n.replace(/\b(?:xe|robot|ro bot|robo|con|so|chiec|em)\s*(?:so\s*)?(\d|mot|hai|ba|bon|tu)\b/g, (m, k) => " r" + (SO[k] || k) + " ").replace(/\br\s+(\d)\b/g, " r$1 ");
    n = n.replace(/\b(?:tat ca cac robot|tat ca cac xe|tat ca robot|tat ca xe|tat ca|ca bay|ca dan|ca doi|ca nhom|moi xe|moi robot|toan bo|cac xe|cac robot|ca 4 xe|bon xe|het thay|ca lu|anh em)\b/g, " ");
    const thay = [
      [/\b(?:thoi|ngung|ngung lai|huy|huy bo|dung het|dung lai|dung ngay|stop|phanh lai|phanh|dung yen|dung im|khong di nua|nghi di)\b/, "dung"],
      [/\b(?:quay ve tram|quay ve|tro ve|tro lai tram|ve cho sac|ve sac|ve diem xuat phat|ve cho cu|ve sac pin|di sac|sac pin|ve de|ve de sac|ve nha|ve vi tri ban dau|quay lai tram|ve tram sac|ve ben)\b|\bve\s*$/, "ve tram"],
      [/\b(?:di tim|tim kiem|kiem|tim giup|tim xem|tim cho|kiem tra xem|tim ra|truy tim|do tim)\b/, "tim"],
      [/\b(?:do tham|lap ban do|ve ban do|quet nha|quet ban do|quet toan bo|ve ban do moi|tham do|di kham pha|kham pha nha|thu thap ban do|tao ban do|lam ban do)\b/, "kham pha"],
      [/\b(?:canh gioi|canh gac|bao ve nha|bao ve|di tuan|tuan tra|tuan|gac nha|trong nha|giam sat|canh nha|canh chung|di vong quanh nha|kiem tra nha|di canh|tuan hanh)\b/, "tuan tra"]];
    if (/\b(?:o dau|dau roi|nam dau|cho nao|o cho nao)\b/.test(n)) n = " tim " + n.replace(/\b(?:xem|o dau|dau roi|nam dau|cho nao|o cho nao)\b/g, " ");
    for (const [re, v] of thay) if (re.test(n) && !new RegExp("\\b" + v + "\\b").test(n)) n = n.replace(re, " " + v + " ");
    return n.replace(/\s+/g, " ").trim();
  }
  const oTim = P.timTen;
  P.timTen = function (s) {                       // tên chính xác → từ đồng nghĩa (bảng của bản Nhà) → khớp gần đúng từng từ
    const r = oTim.call(this, s); if (r) return r;
    const n = norm(s), W = n.split(" ");
    try { const q = this.H.parseCommand(s, null); if (q) { if (q.type === "object") { const o = this.sc.obstacles.find(x => x.id === q.id); if (o) return { loai: "vat", id: o.id, ten: o.label }; } else if (this.H.ROOMS[q.id]) return { loai: "phong", id: q.id, ten: this.H.ROOMS[q.id].name }; } } catch (e) {}
    let best = null; const thu = (loai, id, ten) => { const L = norm(ten).replace(/\(.*?\)/g, "").split(" ").filter(x => x.length > 1); if (!L.length) return;
      let k = 0; for (const t of L) if (W.some(w => tuKhop(w, t))) k++; const d = k / L.length; if (k >= Math.min(2, L.length) && d >= 0.66 && (!best || d > best.d || (d === best.d && k > best.k))) best = { loai, id, ten, d, k }; };
    for (const o of this.sc.obstacles) if (o.id && o.label) thu("vat", o.id, o.label);
    for (const [k, R] of Object.entries(this.H.ROOMS)) thu("phong", k, R.name);
    return best;
  };
  P._vietLai = vietLai;
  const oLenh0 = P.lenhChu;
  const oLenh = function (txt) {                  // 1 bước: viết lại câu, tách nhiều xe (“R1 và R3 tới bếp”)
    const v = vietLai(txt), xs = [...new Set((v.match(/\br\d\b/g) || []))];
    if (xs.length > 1) { const bo = v.replace(/\br\d\b/g, " ").replace(/\b(va|voi|cung)\b/g, " ").replace(/\s+/g, " ").trim(); return xs.map(x => oLenh0.call(this, x + " " + bo)).join(" · "); }
    const tl = oLenh0.call(this, v);
    if (/^Chưa hiểu|^Chưa nhận/.test(tl)) { const g = this.timTen(v); if (g) return oLenh0.call(this, (xs[0] || "") + " toi " + norm(g.ten)); }
    return tl;
  };
  P.lenhMot = oLenh;                                 // một bước lệnh (mô-đun khác có thể bọc thêm: honhat-kichban.js)
  P.lenhChu = function (txt) {
    const b = tach(txt);
    if (b.length < 2) { if (/^dung\b|\bdung\b/.test(vietLai(txt)) && this.chuoi) { this.ghi("⏹ Hủy chuỗi lệnh."); this.chuoi = null; } return this.lenhMot(txt); }
    // bước không nêu xe → làm tiếp bởi xe của bước trước (“R1 tới tủ lạnh rồi vào giường” = R1 làm cả hai bước); nói rõ “cả bầy/tất cả” thì cả bầy
    let xe = null; for (let k = 0; k < b.length; k++) { const n0 = norm(b[k]), v = vietLai(b[k]), co = v.match(/\br\d\b/g);
      if (/\b(tat ca|ca bay|ca doi|moi xe|toan bo|ca nhom|cac xe)\b/.test(n0)) xe = null; else if (co) xe = co.join(" va "); else if (xe && !/^(cho|doi|nghi)\b/.test(v)) b[k] = xe.toUpperCase() + " " + b[k]; }
    this.chuoi = { buoc: b, k: -1, t0: this.t }; this.ghi(`🔗 Chuỗi ${b.length} bước: ${b.map((x, i) => `${i + 1}) ${x}`).join(" → ")}`);
    this.chuoiTiep(); return `Chuỗi ${b.length} bước: ${b.map((x, i) => `${i + 1}) ${x}`).join(" → ")}`;
  };
  P.chuoiTiep = function () {
    const C = this.chuoi; if (!C) return; C.k++;
    if (C.k >= C.buoc.length) { this.ghi(`✅ Hoàn thành chuỗi ${C.buoc.length} bước sau ${(this.t - C.t0).toFixed(1)} s.`); this.chuoi = null; return; }
    const s = C.buoc[C.k], n = norm(s), cho = n.match(/^(?:cho|doi|nghi)\s*(\d+(?:[.,]\d+)?)\s*(?:giay|s\b)?/);
    C.tB = this.t; C.cho = null; C.ai = (vietLai(s).match(/\br\d\b/g) || []).map(x => +x.slice(1) - 1).filter(i => this.xe[i]);
    if (cho) { C.cho = this.t + parseFloat(cho[1].replace(",", ".")); this.ghi(`⏳ Bước ${C.k + 1}: chờ ${cho[1]} giây.`); return; }
    const tl = this.lenhMot(s); this.ghi(`▶ Bước ${C.k + 1}/${C.buoc.length}: “${s}” → ${tl}`);
    if (/^Chưa hiểu|^Không có|^Chưa nhận/.test(tl)) { this.ghi(`⚠ Dừng chuỗi ở bước ${C.k + 1}: chưa hiểu “${s}”.`); this.chuoi = null; }
    else if (/tuan tra/.test(n)) { this.ghi("ℹ Tuần tra là việc không có điểm kết thúc – chuỗi dừng ở đây."); this.chuoi = null; }
  };
  P.chuoiTick = function () {
    const C = this.chuoi; if (!C) return;
    if (C.cho != null) { if (this.t >= C.cho) this.chuoiTiep(); return; }
    if (this.t - C.tB < 1.5) return;
    const ds = C.ai && C.ai.length ? C.ai.map(i => this.xe[i]) : this.xe;      // chỉ chờ xe của bước này (xe khác làm việc khác không làm chuỗi đứng)
    const ban = ds.some(c => (c.path || c.quet || c.lenhCho) && !(this.coLoi(c) && !c.path)) || (!(C.ai && C.ai.length) && ((this.kp && !this.kp.xong) || (this.viecCho && this.viecCho.length)));
    if (!ban) this.chuoiTiep();
  };
  const oTick = P.moRongTick;
  P.moRongTick = function () { if (oTick) oTick.call(this); this.kgTick(); this.chuoiTick(); this.ttTick(); };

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
