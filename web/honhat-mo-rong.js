/* BỘ NÃO HỢP NHẤT – PHẦN MỞ RỘNG (gắn vào HopNhat.prototype)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   1. Pin & trạm sạc       : hao theo quãng đường, tự tính "đủ về không", về sạc, xếp hàng trạm, giao việc cho xe khác.
   2. Lưới sóng tự nối      : tầm sóng + số tường xuyên qua; tin đi nhiều bước qua xe khác; xe rảnh tự ra làm trạm chuyển tiếp.
   3. Trí nhớ               : nhớ chỗ đồ vật đã thấy (lưu trình duyệt), lần tìm sau đi thẳng tới chỗ nhớ để kiểm tra.
   4. An ninh + người/vật   : người lạ, người nhà, mèo đi lại trong vật lý MuJoCo; phát hiện người lạ → còi, chụp ảnh, bám theo.
   5. Tự định vị            : xe chỉ biết vị trí ƯỚC LƯỢNG (bánh xe + con quay, có trôi) và sửa bằng lidar khớp bản đồ mỗi 1 s.
   6. Tuần tra, lệnh chữ    : "tuần tra", "tìm tủ lạnh", "R2 tới bếp", "R3 hết pin", "thả người lạ"…  */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null);
  if (!HN) return;
  const P = HN.prototype;
  const hit = (ox, oy, dx, dy, o) => {
    if (o.kind === "cyl") { const fx = ox - o.x, fy = oy - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - o.r * o.r, D = b * b - c; if (D < 0) return 1e9; const t = -b - Math.sqrt(D); return t > 0 ? t : 1e9; }
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 1e9 : 1 / dy;
    const t1 = (o.x - o.hx - ox) * ix, t2 = (o.x + o.hx - ox) * ix, t3 = (o.y - o.hy - oy) * iy, t4 = (o.y + o.hy - oy) * iy;
    const tn = Math.max(Math.min(t1, t2), Math.min(t3, t4)), tf = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    return tn <= tf && tn > 0 ? tn : 1e9;
  };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  P.moRongDung = function () {
    seed = 7;
    this.pinOn = true; this.pinMul = 20; this.songTam = 30; this.songTuong = 99; this.chuyenTiep = true; this.tuDinhVi = false;
    this.nguoi = [0, 1, 2].map(k => ({ k, loai: ["la", "nha", "meo"][k], ten: ["Người lạ", "Người nhà", "Mèo"][k], r: k === 2 ? 0.12 : 0.2, v: [0.55, 0.45, 0.8][k], on: false, x: 200 + k, y: 200, path: null, pk: 0, thay: false, tBat: 0 }));
    this.anNinh = null; this.tuanTra = false; this.mang = { canh: [], tram: [] };
    for (const c of this.xe) { c.pin = 100; c.pinMode = null; c.est = { x: c.x, y: c.y, yaw: c.yaw }; c.bias = { enc: 1 + 0.03 * gauss(), gyro: 0.01 * gauss() }; c.locErr = 0; c.vai = null; }
    try { this.triNho = JSON.parse(localStorage.getItem("rbd.hn.tn." + this.map) || "{}"); } catch (e) { this.triNho = {}; }
    this.tMR = { song: -9, nho: -9, dv: -9, an: -9 };
  };
  P.luuNho = function () { try { localStorage.setItem("rbd.hn.tn." + this.map, JSON.stringify(this.triNho)); } catch (e) { /* không có trình duyệt */ } };

  /* ---------- người / vật di chuyển (mocap trong MuJoCo) ---------- */
  P.nguoiObs = function () { return this.nguoi.filter(n => n.on).map(n => ({ kind: "cyl", x: n.x, y: n.y, r: n.r, nguoi: n })); };
  P.thaNguoi = function (k) {
    const n = this.nguoi[k], rooms = Object.values(this.H.ROOMS); n.on = true;
    const R = rooms[Math.floor(rnd() * rooms.length)]; const p = this.GRID.ctr(this.grid, this.GRID.cellOf(this.grid, R.center.x, R.center.y));
    n.x = p.x; n.y = p.y; n.path = null; n.thay = false; n.tBat = this.t; this.ghi(`🚶 Thả ${n.ten.toLowerCase()} vào ${R.name}.`);
  };
  P.boNguoi = function (k) { const n = this.nguoi[k]; n.on = false; n.x = 200 + k; n.y = 200; this.datMocap(); if (k === 0 && this.anNinh) this.ketThucAnNinh("Người lạ đã rời đi."); };
  P.datMocap = function () { const mp = this.d.mocap_pos; for (const n of this.nguoi) { mp[3 * n.k] = n.x; mp[3 * n.k + 1] = n.y; mp[3 * n.k + 2] = 0; } };
  P.diNguoi = function (dt) {
    for (const n of this.nguoi) { if (!n.on) continue;
      if (!n.path || n.pk >= n.path.length) { const rooms = Object.values(this.H.ROOMS), R = rooms[Math.floor(rnd() * rooms.length)];
        n.path = this.GRID.plan(this.grid, n, { x: R.center.x + (rnd() - 0.5), y: R.center.y + (rnd() - 0.5) }, [], false) || null; n.pk = 1; if (!n.path) continue; }
      const p = n.path[n.pk], dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy);
      const chan = this.xe.some(c => Math.hypot(c.x - (n.x + dx / (d || 1) * 0.3), c.y - (n.y + dy / (d || 1) * 0.3)) < 0.3);   // người không giẫm lên xe
      if (d < 0.05) n.pk++; else if (!chan) { const s = Math.min(d, n.v * dt); n.x += dx / d * s; n.y += dy / d * s; }
    }
    this.datMocap();
  };

  /* ---------- 1. pin & trạm sạc ---------- */
  P.perM = function () { return 0.056 * this.pinMul; };            // % pin mỗi mét (xe 0,5 m/s, ~60 phút/đầy pin)
  P.canVe = function (c) { const p = this.GRID.plan(this.grid, c, this.dock, [], false); return (p ? p.len : Math.hypot(c.x - this.dock.x, c.y - this.dock.y) * 1.4) * this.perM() + 5; };
  P.xePin = function (c) {
    if (!this.pinOn) return false;
    const dt = 0.05; if (c.pinMode !== "sac") c.pin = Math.max(0, c.pin - (0.004 + 0.05 * Math.abs(c.vt)) * dt * this.pinMul);
    if (c.pin <= 0 && !c.loi.hetpin) { c.loi.hetpin = { t: this.t, phatHien: this.t }; c.path = null; c.trangThai = "HẾT PIN giữa đường"; this.ghi(`🪫 ${c.ten} HẾT PIN giữa đường!`); }
    if (c.loi.hetpin) return true;
    if (!c.pinMode && this.t - (c.tKtPin || -9) > 1) { c.tKtPin = this.t; const can = this.canVe(c);
      if (c.pin < can + 8) { c.pinMode = "ve"; c.dichTruocSac = c.dich && c.path && Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) > 0.3 ? { dich: c.dich, ly: c.ly } : null;
        this.ghi(`🔋 ${c.ten} còn ${c.pin.toFixed(0)} % (cần ${can.toFixed(0)} % để về) → về trạm sạc.`);
        if (c.dichTruocSac) { const ranh = this.xe.filter(o => o !== c && !this.coLoi(o) && !o.path && !o.pinMode)[0];
          if (ranh) { this.ghi(`🔁 ${ranh.ten} nhận việc của ${c.ten}.`); this.giao(ranh, c.dichTruocSac.dich, c.dichTruocSac.ly); c.dichTruocSac = null; }
          else { this.viecCho.push({ dich: c.dichTruocSac.dich, ly: c.dichTruocSac.ly, tu: c.ten }); this.ghi(`📋 Việc của ${c.ten} chờ xe rảnh nhận.`); c.dichTruocSac = null; } }
        if (c.kpT) c.kpT = null; this.toiTram(c); } }
    if (c.pinMode === "sac") { c.pin = Math.min(100, c.pin + 100 / 1800 * this.pinMul * 3 * dt); c.trangThai = `đang sạc ${c.pin.toFixed(0)} %`;
      if (c.pin >= 95) { c.pinMode = null; this.ghi(`⚡ ${c.ten} sạc đầy, rời trạm, sẵn sàng nhận việc.`); this.giao(c, this.choCho(c, 1), "rời trạm"); c.vai = "roiTram";
        const ch = this.xe.find(o => o.pinMode === "cho"); if (ch) this.toiTram(ch); }
      return true; }
    if (c.pinMode === "cho" && !c.path) { c.trangThai = `chờ trạm sạc (${c.pin.toFixed(0)} %)`; const ban = this.xe.find(o => o !== c && o.pinMode === "sac");
      if (!ban) this.toiTram(c); else if (c.pin < this.canVe(c) - 2 && ban.pin > 50) { this.ghi(`⚠ ${c.ten} sắp cạn → ${ban.ten} (đã ${ban.pin.toFixed(0)} %) NHƯỜNG trạm.`); ban.pinMode = null; this.giao(ban, this.choCho(ban, 2), "nhường trạm"); this.toiTram(c); } }
    return false;
  };
  P.choCho = function (c, k) { const v = this.vongQuanh(this.dock, 6); return v[Math.min(k + this.xe.indexOf(c) % 3, v.length - 1)]; };
  P.toiTram = function (c) {
    const ban = this.xe.find(o => o !== c && (o.pinMode === "sac" || (o.pinMode === "ve" && Math.hypot(o.x - this.dock.x, o.y - this.dock.y) < Math.hypot(c.x - this.dock.x, c.y - this.dock.y))));
    if (ban) { c.pinMode = "cho"; this.giao(c, this.choCho(c, 1), "chờ trạm sạc"); c.trangThai = "chờ trạm sạc"; }
    else { c.pinMode = "ve"; this.giao(c, this.dock, "về sạc"); c.trangThai = `về sạc (${c.pin.toFixed(0)} %)`; }
  };
  P.denNoi = function (c) {
    if (c.pinMode === "ve" && Math.hypot(c.x - this.dock.x, c.y - this.dock.y) < 0.3) { c.path = null; c.pinMode = "sac"; this.ghi(`🔌 ${c.ten} cắm sạc (${c.pin.toFixed(0)} %).`); return true; }
    if (c.pinMode === "cho") { c.path = null; return true; }
    if (c.vai === "roiTram") { c.vai = null; c.path = null; c.trangThai = "rảnh"; if (this.viecCho.length) { const v = this.viecCho.shift(); this.ghi(`🔁 ${c.ten} nhận việc ${v.tu} bỏ dở.`); this.giao(c, v.dich, v.ly); } else if (this.tuanTra) this.tuanTiep(c); return true; }
    if (c.vai === "chuyenTiep") { c.path = null; c.trangThai = "làm trạm chuyển tiếp"; return true; }
    if (c.vai === "bam") { c.path = null; c.trangThai = "bám người lạ"; return true; }
    if (this.tuanTra && !this.coLoi(c) && !(this.kp && !this.kp.xong)) { c.path = null; this.tuanTiep(c); return true; }
    return false;
  };

  /* ---------- 2. lưới sóng tự nối ---------- */
  P.lienKet = function (a, b) {
    const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > this.songTam) return false; if (d < 0.05) return true;
    let n = 0; for (const w of this.obs) if (w.kind === "wall" && hit(a.x, a.y, (b.x - a.x) / d, (b.y - a.y) / d, w) < d) n++;
    return n <= this.songTuong;
  };
  P.tinhMang = function () {
    const N = this.xe.filter(c => !c.loi.pitreo && !c.loi.hetpin), tram = { x: this.dock.x, y: this.dock.y, ten: "Trạm" }, canh = [];
    for (let i = 0; i < N.length; i++) { if (this.lienKet(N[i], tram)) canh.push([tram, N[i]]); for (let j = i + 1; j < N.length; j++) if (this.lienKet(N[i], N[j])) canh.push([N[i], N[j]]); }
    const buoc = new Map([[tram, 0]]), q = [tram];
    while (q.length) { const u = q.shift(); for (const [a, b] of canh) { const v = a === u ? b : b === u ? a : null; if (v && !buoc.has(v)) { buoc.set(v, buoc.get(u) + 1); q.push(v); } } }
    for (const c of this.xe) { const b = buoc.get(c); if (b == null && c.buocMang != null) c.tMatSong = this.t; c.buocMang = b ?? null; }
    this.mang = { canh, tram };
  };
  P.laRanh = function (o) { return !o.path && !o.pinMode && !this.coLoi(o) && !o.vai && /^(rảnh|chờ lệnh|dừng)/.test(o.trangThai); };
  P.cungMang = function (a, b) { return a.buocMang != null && b.buocMang != null || this.lienKet(a, b); };
  P.chuyenTiepTick = function () {
    if (!this.chuyenTiep) return;
    for (const r of this.xe.filter(c => c.vai === "chuyenTiep")) { const k = this.xe.find(c => c === r.choAi);
      if (!k || k.buocMang != null && k.buocMang <= 1 && !this.lienKet(k, r) || !k.path) { r.vai = null; r.choAi = null; r.path = null; r.trangThai = "rảnh"; this.ghi(`📡 ${r.ten} thôi làm trạm chuyển tiếp.`); if (this.tuanTra) this.tuanTiep(r); } }
    for (const c of this.xe) {
      if (c.buocMang != null || !c.path || c.vai === "chuyenTiep" || this.t - (c.tMatSong ?? this.t) < 3 || this.xe.some(o => o.choAi === c)) continue;
      const noi = this.xe.filter(o => o.buocMang != null).concat([{ x: this.dock.x, y: this.dock.y }]).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      const ranh = this.xe.filter(o => o !== c && this.laRanh(o)).sort((a, b) => Math.hypot(a.x - noi.x, a.y - noi.y) - Math.hypot(b.x - noi.x, b.y - noi.y))[0];
      if (!ranh) continue;
      const m = { x: (c.x + noi.x) / 2, y: (c.y + noi.y) / 2 }, k = this.GRID.cellOf(this.grid, m.x, m.y);
      const p = k >= 0 && !this.grid.occ[k] ? m : this.GRID.ctr(this.grid, (() => { for (let r = 1; r < 30; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const kk = k + dj * this.grid.nx + di; if (kk >= 0 && kk < this.grid.occ.length && !this.grid.occ[kk]) return kk; } return k; })());
      if (this.giao(ranh, p, "chuyển tiếp")) { ranh.vai = "chuyenTiep"; ranh.choAi = c; ranh.trangThai = "ra làm trạm chuyển tiếp"; this.ghi(`📡 ${c.ten} mất sóng với trạm ${(this.t - c.tMatSong).toFixed(0)} s → ${ranh.ten} tự ra giữa đường làm trạm chuyển tiếp.`); }
    }
  };

  /* ---------- 3. trí nhớ ---------- */
  P.ghiNho = function () {
    for (const o of this.sc.obstacles) { if (!o.id) continue; const ai = this.xe.find(c => !c.loi.pitreo && this.thay(c, o)); if (!ai) continue;
      const m = this.triNho[o.id]; if (!m && !Object.keys(this.triNho).some(k => this.sc.obstacles.find(q => q.id === k)?.label === o.label)) this.ghi(`🧠 ${ai.ten} ghi nhớ: ${o.label} ở ${this.H.ROOMS[this.H.roomAt(o.x, o.y)]?.name || "?"}.`);
      this.triNho[o.id] = { x: o.approach ? o.approach.x : o.x, y: o.approach ? o.approach.y : o.y, ox: o.x, oy: o.y, t: Date.now(), lan: (m ? m.lan : 0) + 1 }; this.luuNho(); }
  };
  const oKp = P.kpBatDau;
  P.kpBatDau = function (opt = {}) {
    oKp.call(this, opt); const K = this.kp; if (!K.tim) return; const m = this.triNho[K.tim]; if (!m) { this.ghi("🧠 Chưa có trong trí nhớ → phải khám phá."); return; }
    const v = this.xe.filter(c => !this.coLoi(c) && !c.pinMode).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    if (v && this.giao(v, m, "nhớ chỗ cũ")) { v.kpT = { x: m.x, y: m.y, t0: this.t, kiemTra: true, nho: true }; v.trangThai = "tới chỗ nhớ"; this.ghi(`🧠 Nhớ đồ vật ở (${m.x.toFixed(1)}, ${m.y.toFixed(1)}) → ${v.ten} đi thẳng tới kiểm tra, các xe khác vẫn khám phá.`); }
  };

  /* ---------- 4. an ninh ---------- */
  P.anNinhTick = function () {
    for (const n of this.nguoi) { if (!n.on) continue;
      const ai = this.xe.find(c => !c.loi.pitreo && this.thay(c, n) && Math.hypot(n.x - c.x, n.y - c.y) < 4); if (!ai) continue;
      if (n.loai === "la" && !this.anNinh) {
        const hop = ai.buocMang; this.anNinh = { t: this.t, ai: ai.ten, anh: 1 };
        this.ghi(`🚨 ${ai.ten} phát hiện NGƯỜI LẠ (dáng đi chưa có trong dữ liệu) → hú còi, chụp ảnh gửi trạm ${hop != null ? `(qua ${hop} bước sóng)` : "(chưa có sóng – giữ ảnh, gửi khi có sóng)"}.`);
        const b = this.xe.filter(c => !this.coLoi(c) && !c.pinMode && c.vai !== "chuyenTiep").sort((a, b2) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b2.x - n.x, b2.y - n.y))[0];
        if (b) { b.vaiTruoc = { dich: b.dich, ly: b.ly, path: !!b.path }; b.vai = "bam"; b.trangThai = "bám người lạ"; this.anNinh.bam = b; this.ghi(`👣 ${b.ten} bám theo người lạ, giữ cách 1,5 m, không chặn đường.`); }
      } else if (n.loai !== "la" && !n.thay) { n.thay = true; this.ghi(`🙂 ${ai.ten} nhận ra ${n.ten.toLowerCase()} – không báo động.`); }
    }
    const A = this.anNinh; if (!A) return; const n = this.nguoi[0], b = A.bam;
    if (b && b.vai === "bam" && this.t - (A.tGiao || -9) > 1) { A.tGiao = this.t; const d = Math.hypot(n.x - b.x, n.y - b.y);
      if (d > 1.7) { const p = { x: n.x - (n.x - b.x) / d * 1.5, y: n.y - (n.y - b.y) / d * 1.5 }; this.giao(b, p, "bám"); b.trangThai = "bám người lạ"; } else if (b.path) { b.path = null; b.trangThai = "bám người lạ (đứng canh)"; }
      if (this.t - A.t > 8 * A.anh && b.buocMang != null) { A.anh++; this.ghi(`📸 ${b.ten} gửi ảnh thứ ${A.anh} về trạm.`); } }
    if (this.t - A.t > 45) this.ketThucAnNinh("Hết 45 s bám theo.");
  };
  P.ketThucAnNinh = function (ly) {
    const A = this.anNinh; if (!A) return; this.anNinh = null; const b = A.bam; this.ghi(`✅ An ninh: ${ly} Đã gửi ${A.anh} ảnh về trạm.`);
    if (b && b.vai === "bam") { b.vai = null; const v = b.vaiTruoc; if (v && v.path && v.dich) this.giao(b, v.dich, v.ly); else if (this.tuanTra) this.tuanTiep(b); else this.giao(b, b.nha, "về trạm"); }
  };

  /* ---------- 5. tự định vị ---------- */
  P.dinhViTick = function () {
    for (const c of this.xe) {
      if (c.loi.nhac && c.loi.nhac.phatHien != null && !c.loi.nhac.dvLai) { c.loi.nhac.dvLai = true; c.est = { x: c.x + 0.03 * gauss(), y: c.y + 0.03 * gauss(), yaw: c.yaw + 0.02 * gauss() }; if (this.tuDinhVi) this.ghi(`🧭 ${c.ten} quay 360°, khớp lidar với toàn bộ bản đồ → định vị lại xong.`); }
      if (!this.tuDinhVi) { c.est.x = c.x; c.est.y = c.y; c.est.yaw = c.yaw; c.locErr = 0; continue; }
      const jv = this.d.qvel, dt = 0.05, vl = (jv[c.v + 6] + jv[c.v + 8]) / 2 * 0.0325, vr = (jv[c.v + 7] + jv[c.v + 9]) / 2 * 0.0325, v = (vl + vr) / 2 * c.bias.enc;
      const w = jv[c.v + 5] + c.bias.gyro + 0.01 * gauss();
      c.est.yaw += w * dt; c.est.x += v * Math.cos(c.est.yaw) * dt; c.est.y += v * Math.sin(c.est.yaw) * dt;
      c.locErr = Math.hypot(c.est.x - c.x, c.est.y - c.y);
    }
  };
  P.khopLidar = function (c) {                                      // lidar khớp bản đồ: tìm (dx, dy, dψ) nhỏ làm 16 tia đo khớp 16 tia dự đoán
    const near = this.obs.filter(o => Math.abs(o.x - c.est.x) < 5 + (o.hx || o.r || 0) && Math.abs(o.y - c.est.y) < 5 + (o.hy || o.r || 0)), NR = 36;
    const ray = (x, y, a) => { let m = 4; const dx = Math.cos(a), dy = Math.sin(a); for (const o of near) { const t = hit(x, y, dx, dy, o); if (t < m) m = t; } return m; };
    const nhin = []; for (let i = 0; i < NR; i++) nhin.push(ray(c.x, c.y, c.yaw + i * 2 * Math.PI / NR) + 0.02 * gauss());
    let best = null;
    for (const s of [0.06, 0.02, 0.007]) { const b0 = best || { x: c.est.x, y: c.est.y, yaw: c.est.yaw };
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -2; k <= 2; k++) {
        const x = b0.x + i * s, y = b0.y + j * s, yaw = b0.yaw + k * s * 0.6; let e = 0;
        for (let r = 0; r < NR; r++) e += Math.min(0.5, Math.abs(ray(x, y, yaw + r * 2 * Math.PI / NR) - nhin[r]));
        if (!best || e < best.e) best = { x, y, yaw, e }; } }
    if (best && best.e < NR * 0.1) { c.est.x = best.x; c.est.y = best.y; c.est.yaw = best.yaw; }
  };
  P.dinhViVao = function (c) { if (!this.tuDinhVi) return null; const t = { x: c.x, y: c.y, yaw: c.yaw }; c.tx = t.x; c.ty = t.y; c.x = c.est.x; c.y = c.est.y; c.yaw = c.est.yaw; return t; };
  P.dinhViRa = function (c, t) { c.x = t.x; c.y = t.y; c.yaw = t.yaw; c.tx = c.ty = undefined; };

  /* ---------- tuần tra ---------- */
  P.batTuanTra = function () { this.tuanTra = true; this.nhiemVu = { loai: "tuantra", t0: this.t, tXong: null }; this.ghi("🛡 Cả bầy tuần tra luân phiên các phòng."); this.xe.forEach((c, i) => { c.phongTT = i; if (!this.coLoi(c) && !c.pinMode) this.tuanTiep(c); }); };
  P.tuanTiep = function (c) { const R = Object.values(this.H.ROOMS); c.phongTT = ((c.phongTT ?? 0) + 1) % R.length; const p = this.vongQuanh(R[c.phongTT].center, 3)[this.xe.indexOf(c) % 3]; this.giao(c, p, "tuần tra"); c.trangThai = `tuần tra: ${R[c.phongTT].name}`; };

  /* ---------- nhịp chung ---------- */
  P.moRongTick = function () {
    const t = this.t; this.diNguoi(0.05); this.dinhViTick();
    if (t - this.tMR.song >= 1) { this.tMR.song = t; this.tinhMang(); this.chuyenTiepTick(); }
    if (t - this.tMR.nho >= 0.5) { this.tMR.nho = t; this.ghiNho(); this.anNinhTick(); }
    if (this.tuDinhVi && t - this.tMR.dv >= 0.5) { this.tMR.dv = t; for (const c of this.xe) if (!c.loi.lidar) this.khopLidar(c); }
    const K = this.kp; if (K && !K.xong) for (const c of this.xe) if (c.kpT && c.kpT.nho && Math.hypot(c.x - c.kpT.x, c.y - c.kpT.y) < 0.4) {
      const o = this.sc.obstacles.find(q => q.id === K.tim), m = this.triNho[K.tim];
      if (!this.thay(c, o) && !c.kpT.quay && m && m.ox != null) { const d = Math.hypot(m.ox - c.x, m.oy - c.y) || 1; c.kpT.quay = true; const q = { x: c.x + (m.ox - c.x) / d * 0.3, y: c.y + (m.oy - c.y) / d * 0.3 }; c.kpT.x = q.x; c.kpT.y = q.y; this.giao(c, q, "quay nhìn"); continue; }
      if (!this.thay(c, o)) { this.ghi(`🧠 ${c.ten} tới chỗ nhớ nhưng không thấy – đồ đã bị dời? Xoá nhớ cũ, khám phá tiếp.`); delete this.triNho[K.tim]; this.luuNho(); }
      c.kpT = null; c.path = null; }
  };

  /* ---------- lệnh bằng chữ ---------- */
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  P.timTen = function (s) {
    const n = norm(s); let best = null;
    for (const o of this.sc.obstacles) if (o.id && o.label) { const l = norm(o.label); if (n.includes(l) && (!best || l.length > best.l)) best = { loai: "vat", id: o.id, ten: o.label, l: l.length }; }
    for (const [k, R] of Object.entries(this.H.ROOMS)) { const l = norm(R.name); if (n.includes(l) && (!best || l.length > best.l)) best = { loai: "phong", id: k, ten: R.name, l: l.length }; }
    return best;
  };
  P.lenhChu = function (txt) {
    const n = norm(txt); if (!n) return "Chưa có lệnh.";
    const mr = n.match(/\br(\d)\b/), c = mr ? this.xe[+mr[1] - 1] : null; if (mr && !c) return `Không có xe R${mr[1]}.`;
    const ten = this.timTen(txt), ai = c ? c.ten : "Cả bầy";
    if (/^(dung|stop)/.test(n) || /\bdung lai\b/.test(n)) { this.tuanTra = false; if (this.kp) this.kp.xong = true; const ko = []; for (const x of this.xe) { if (this.__tuXa && this.kenhToi(x).loai === "mat") { ko.push(x.ten); continue; } x.path = null; x.vai = null; x.trangThai = "dừng"; x.lenhCho = null; } this.ghi("⏹ Dừng mọi việc." + (ko.length ? ` ${ko.join(", ")} chưa nhận được (mất sóng).` : "")); return ko.length ? `Đã dừng – trừ ${ko.join(", ")} (mất sóng)` : "Đã dừng cả bầy."; }
    if (/sua\b|sua xong|khoi phuc/.test(n) && c) { this.khoiPhuc(c.i); return `Đã sửa ${c.ten}.`; }
    if (/het pin|pin yeu/.test(n) && c) { c.pin = Math.min(c.pin, 12); c.tKtPin = -9; return `${c.ten} còn 12 % pin.`; }
    const loi = [["dong co|\\bhong\\b|ket banh", "dongco"], ["mat lidar|lidar hong", "lidar"], ["sut ap", "sutap"], ["treo|pi treo", "pitreo"], ["nhac", "nhac"]].find(([re]) => new RegExp(re).test(n));
    if (loi && c) { this.gayLoi(c.i, loi[1]); return `Đã gây lỗi “${loi[1]}” cho ${c.ten}.`; }
    if (/nguoi la|ke la|dot nhap/.test(n)) { if (/bo|duoi|ra ve/.test(n)) { this.boNguoi(0); return "Người lạ đã rời đi."; } this.thaNguoi(0); return "Đã thả người lạ."; }
    if (/nguoi nha/.test(n)) { this.thaNguoi(1); return "Đã thả người nhà."; }
    if (/\bmeo\b|vat nuoi|con cho/.test(n)) { this.thaNguoi(2); return "Đã thả mèo."; }
    if (/tuan tra|canh gac|canh nha/.test(n)) { this.batTuanTra(); return "Cả bầy bắt đầu tuần tra."; }
    if (/kham pha|ve ban do/.test(n)) { this.tuanTra = false; this.kpBatDau({ song: true }); return "Bắt đầu khám phá nơi lạ."; }
    if (/^tim\b|\btim\b/.test(n)) { if (!ten || ten.loai !== "vat") return "Chưa nhận ra đồ vật cần tìm."; this.tuanTra = false; this.kpBatDau({ tim: ten.id, song: true }); return `Cả bầy tìm ${ten.ten}${this.triNho[ten.id] ? " (đã có trong trí nhớ)" : ""}.`; }
    if (/ve tram|ve sac|ve nha/.test(n)) { this.tuanTra = false; if (c) this.giao(c, c.nha, "về trạm"); else this.lenh("tram"); return `${ai} về trạm.`; }
    if (ten) { this.tuanTra = false; if (c) { const p = ten.loai === "vat" ? (o => o.approach || o)(this.sc.obstacles.find(q => q.id === ten.id)) : this.H.ROOMS[ten.id].center; this.giao(c, { x: p.x, y: p.y }, ten.ten); return `${c.ten} tới ${ten.ten}.`; }
      this.lenh(ten.loai, ten.id); return `Cả bầy tới ${ten.ten}.`; }
    return "Chưa hiểu lệnh. Thử: “tìm tủ lạnh”, “R2 tới bếp”, “tuần tra”, “khám phá”, “R3 hết pin”, “thả người lạ”, “về trạm”, “dừng”.";
  };
  /* ---------- bản đồ đã lưu (ở trạm; mô phỏng bằng localStorage) ---------- */
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const ub64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  P.khoaBD = function () { return "rbd.hn.bd." + this.map; };
  P.luuBanDo = function (tuDong) {
    if (!this.chung) return null; const g = this.grid, K = this.kp;
    const rec = { nx: g.nx, ny: g.ny, cs: g.cs, x0: g.x0, y0: g.y0, pct: K ? K.pct : 0, luc: Date.now(), data: b64(this.chung) };
    try { localStorage.setItem(this.khoaBD(), JSON.stringify(rec)); } catch (e) { return null; }
    this.bdLuu = null; this.ghi(`💾 ${tuDong ? "Tự lưu" : "Đã lưu"} bản đồ (${Math.round(rec.pct)} % mặt bằng) vào trạm – lần sau không phải vẽ lại.`); return rec;
  };
  P.taiBanDo = function () {
    if (this.bdLuu !== undefined && this.bdLuu !== null) return this.bdLuu;
    let r = null; try { r = JSON.parse(localStorage.getItem(this.khoaBD()) || "null"); } catch (e) {}
    const g = this.grid; if (!r || r.nx !== g.nx || r.ny !== g.ny) { this.bdLuu = false; return false; }
    r.ban = ub64(r.data); this.bdLuu = r; return r;
  };
  P.xoaBanDo = function () { try { localStorage.removeItem(this.khoaBD()); } catch (e) {} this.bdLuu = false; this.ghi("🗑 Đã xoá bản đồ đã lưu – lần khám phá sau vẽ lại từ đầu."); };
  const oKp2 = P.kpBatDau;
  P.kpBatDau = function (opt = {}) {
    oKp2.call(this, opt); const r = opt.moi ? null : this.taiBanDo(); if (!r) return;
    for (const c of this.xe) { c.ban.set(r.ban); for (let k = 0; k < r.ban.length; k++) c.lo[k] = r.ban[k] === 2 ? 8 : r.ban[k] === 1 ? -4 : 0; }
    this.kpTron(); this.kp.tuBanCu = true;
    this.ghi(`🗂 Dùng bản đồ đã lưu (${Math.round(this.kp.pct)} %) → bầy chỉ đi vào phần còn thiếu; lidar vẫn sửa chỗ đồ đạc đã thay đổi.`);
  };
  const oTick = P.moRongTick;
  P.moRongTick = function () { oTick.call(this); this.phatLenhCho(); const K = this.kp; if (K && K.xong && !K.daLuu) { K.daLuu = true; if (!K.tim || K.pct > 50) this.luuBanDo(true); } };
  /* ---------- THOÁT KẸT (ưu tiên cao nhất sau an toàn) ----------
     Phát hiện bằng QUÃNG DỊCH CHUYỂN THẬT (không bị tìm-đường-lại xoá): xe đáng lẽ phải chạy mà 4 s đi < 8 cm,
     hoặc 12 s quanh quẩn < 30 cm → kẹt. Thoát 3 bước như robot thật (ROS nav2 "recovery"):
       1) LÙI 0,8 s, đánh lái để mũi xe tách khỏi vật gần nhất (chỉ lùi khi phía sau trống)
       2) XOAY tại chỗ về hướng trống nhất có lợi cho đích (≤ 2,5 s; xoay không được → lùi lại)
       3) TIẾN 0,3 m theo hướng đó, rồi tìm đường mới, coi chỗ vừa kẹt là vật cản tạm 25 s
     Trong lúc thoát: bỏ qua lệnh nhiệm vụ, xe khác nhường. 3 lần thất bại / 60 s → KẸT CỨNG: dừng, báo người. */
  P.vungTranh = function (c) { const t = this.t; c.vtKet = (c.vtKet || []).filter(v => t - v.t < 25); return c.vtKet.map(v => ({ x: v.x, y: v.y })); };
  P.thoatKet = function (i, tay) { const c = this.xe[i]; if (!c || c.loi.pitreo || c.loi.hetpin) return false; this.batDauThoat(c, tay ? "người vận hành chạm 3 lần vào nhãn" : "tự phát hiện"); return true; };
  P.batDauThoat = function (c, ly) {
    const t = this.t; c.ketLs = (c.ketLs || []).filter(x => t - x < 60); c.ketLs.push(t); this.nThoat = (this.nThoat || 0) + 1;
    c.ket = { t0: c.ket ? c.ket.t0 : t, x: c.x, y: c.y, lan: c.ketLs.length, cung: c.ketLs.length > 3 && !/người/.test(ly) };
    if (c.ket.cung) { c.thoat = null; c.tThuLai = t + 20; c.trangThai = "KẸT CỨNG – chờ hỗ trợ"; this.ghi(`⛔ ${c.ten} KẸT CỨNG ở (${c.x.toFixed(1)}, ${c.y.toFixed(1)}): thử thoát ${c.ketLs.length - 1} lần trong 60 s không được → dừng động cơ, cần người hỗ trợ (tự thử lại sau 20 s).`); return; }
    const L = c.lid, sau = L[6];
    c.thoat = { pha: L[6] > 0.2 ? "lui" : L[0] > 0.25 ? "tienthang" : "xoay", t0: t, yaw0: c.yaw, x0: c.x, y0: c.y, huong: null, ly };
    c.trangThai = "⛔ thoát kẹt"; this.ghi(`⛔ ${c.ten} kẹt ở (${c.x.toFixed(1)}, ${c.y.toFixed(1)}) – ${ly} → ƯU TIÊN THOÁT: ${sau > 0.2 ? "lùi thẳng, " : L[0] > 0.25 ? "tiến ra khỏi hốc, " : ""}xoay (hoặc quay chữ K) về hướng trống, tiến ra, tránh chỗ này 25 s (lần ${c.ket.lan}).`);
  };
  P.thoatTick = function (c) {
    if (this.thoatOn === false) return false; const t = this.t;
    if (c.ket && c.ket.cung) { if (t < c.tThuLai) { const ct = this.d.ctrl; for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; return true; } c.ket.cung = false; c.ketLs = []; this.batDauThoat(c, "tự thử lại sau kẹt cứng"); }
    // ---- phát hiện kẹt
    c.vtLs = c.vtLs || []; if (!c.vtLs.length || t - c.vtLs[c.vtLs.length - 1].t >= 0.5) { c.vtLs.push({ t, x: c.x, y: c.y }); if (c.vtLs.length > 26) c.vtLs.shift(); }
    const phaiDi = c.path && !c.thoat && !(c.dich && Math.hypot(c.dich.x - c.x, c.dich.y - c.y) < 0.5) && !(t < c.choDen) && !/^nhường|chờ|định vị/.test(c.trangThai) && !this.coLoi(c) && !(c.pinMode === "sac");
    if (phaiDi && t - (c.tHetThoat ?? -99) > 3) {
      const tim = dt => { for (let k = c.vtLs.length - 1; k >= 0; k--) if (t - c.vtLs[k].t >= dt) return c.vtLs[k]; return null; };
      const a4 = tim(4), a12 = tim(12), coTien = (c.tGiaoCuoi ?? -99) < t - 4;
      if (coTien && a4 && Math.hypot(c.x - a4.x, c.y - a4.y) < 0.08) this.batDauThoat(c, "4 s không nhích được 8 cm");
      else if (coTien && a12 && (c.tGiaoCuoi ?? -99) < t - 12 && Math.hypot(c.x - a12.x, c.y - a12.y) < 0.3 && c.vtLs.slice(-24).some(q => Math.hypot(q.x - c.x, q.y - c.y) > 0.1)) this.batDauThoat(c, "12 s loanh quanh một chỗ");
    }
    if (c.ket && !c.thoat && Math.hypot(c.x - c.ket.x, c.y - c.ket.y) > 0.6) { this.ghi(`✅ ${c.ten} đã thoát khỏi chỗ kẹt sau ${(t - c.ket.t0).toFixed(0)} s.`); c.ket = null; }
    if (c.ket && !c.path && !c.thoat) c.ket = null;
    const T = c.thoat; if (!T) return false;
    // ---- điều khiển thoát
    const L = c.lid, dt = t - T.t0; let v = 0, w = 0;
    const doiPha = p => { T.pha = p; T.t0 = t; T.yaw0 = c.yaw; T.x0 = c.x; T.y0 = c.y; };
    const sauTrong = L[6] > 0.2, truocTrong = L[0] > 0.25;
    if (T.pha === "lui") {                                                      // lùi THẲNG theo trục xe (vật hai bên song song không cản), chỉ đánh lái khi góc sau phía đó trống
      const trai = Math.min(L[1], L[2], L[3]), phai = Math.min(L[9], L[10], L[11]); v = -0.13; w = trai < phai ? (L[7] > 0.15 ? 1.4 : 0) : (L[5] > 0.15 ? -1.4 : 0);
      if (L[6] < 0.12 || dt > 1.1) doiPha("xoay");
    } else if (T.pha === "tienthang") {                                         // sau bị chặn mà trước trống: tiến thẳng ra khỏi hốc
      v = 0.13; w = 0; if (L[0] < 0.14 || dt > 1.6 || Math.hypot(c.x - T.x0, c.y - T.y0) > 0.22) doiPha("xoay");
    } else if (T.pha === "xoay" || T.pha === "k") {
      if (T.huong == null) { const dich = c.path && c.path[c.k] ? c.path[c.k] : c.dich, gd = dich ? Math.atan2(dich.y - c.y, dich.x - c.x) : c.yaw; let best = -1e9;
        for (let s = 0; s < 12; s++) { const a = c.yaw + s * Math.PI / 6, d = Math.min(L[s], 2), diem = d + 0.6 * Math.cos(a - gd); if (d > 0.35 && diem > best) { best = diem; T.huong = a; } }
        if (T.huong == null) T.huong = c.yaw + Math.PI; }
      let e = T.huong - c.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      if (T.pha === "xoay") { w = Math.max(-2.2, Math.min(2.2, 4 * e)); v = 0;
        if (Math.abs(e) < 0.25) doiPha("tien");
        else if (dt > 1.0 && Math.abs(Math.atan2(Math.sin(c.yaw - T.yaw0), Math.cos(c.yaw - T.yaw0))) < 0.12) { const h = T.huong; doiPha("k"); T.huong = h; T.lac = 0; } }   // xoay tại chỗ không nổi (góc xe quẹt tường) → quay kiểu chữ K
      else {                                                                    // chữ K: luân phiên tiến/lùi nhẹ, vẫn xoay cùng chiều → điểm xoay dịch khỏi tường
        const seg = Math.floor(dt / 0.7), lui = seg % 2 === 0 ? sauTrong || !truocTrong : !truocTrong && sauTrong;
        v = lui ? (L[6] > 0.13 ? -0.1 : 0) : (L[0] > 0.15 ? 0.1 : 0); w = Math.sign(e || 1) * 1.8;
        if (Math.abs(e) < 0.3) doiPha("tien"); else if (dt > 6) doiPha("tien");
      }
    } else {
      let e = (T.huong ?? c.yaw) - c.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); w = 3 * e; const chan = Math.abs(e) < 0.3 ? L[0] < 0.13 : Math.min(L[0], L[1], L[11]) < 0.13; v = chan ? 0 : 0.16;
      if (Math.hypot(c.x - T.x0, c.y - T.y0) > 0.3 || dt > 2.5 || (v === 0 && dt > 0.3)) {
        c.vtKet = (c.vtKet || []).concat([{ x: c.ket ? c.ket.x : T.x0, y: c.ket ? c.ket.y : T.y0, t }]); c.thoat = null; c.tHetThoat = t; c.vtLs = [];
        if (c.dich) { const tr = this.giao(c, c.dich, c.ly); if (!tr) this.ghi(`⚠ ${c.ten} thoát xong nhưng chưa có đường mới tới đích – chờ điều phối giao lại.`); } return false; }
    }
    const ct = this.d.ctrl, wl = (v - w * 0.08) / 0.0325, wr = (v + w * 0.08) / 0.0325; ct[c.act[0]] = c.loi.dongco ? 0 : wl; ct[c.act[1]] = wl; ct[c.act[2]] = wr; ct[c.act[3]] = wr; c.lenh = [v, w]; return true;
  };
  const oGiao = HN.prototype.giao;
  /* ---------- KÊNH LỆNH TRẠM → XE (lệnh từ giao diện không "đặt thẳng" vào xe) ----------
     Wi-Fi/ESP-NOW mesh: ~20 ms mỗi chặng · ngoài Wi-Fi nhưng trong tầm LoRa: gói lệnh nhỏ, ~1,5 s · ngoài cả hai / Pi treo / hết pin: lệnh nằm chờ ở trạm, có sóng lại mới gửi. */
  P.kenhToi = function (c) {
    if (c.loi.pitreo || c.loi.hetpin) return { loai: "mat", ly: c.loi.pitreo ? "Pi treo" : "hết pin" };
    if (c.buocMang != null) return { loai: "wifi", tre: 0.02 * Math.max(1, c.buocMang), chang: Math.max(1, c.buocMang) };
    const d = Math.hypot(c.x - this.dock.x, c.y - this.dock.y); if (this.loraOn !== false && d <= (this.loraTam || 80)) return { loai: "lora", tre: 1.5 };
    return { loai: "mat", ly: "ngoài tầm sóng" };
  };
  HN.prototype.giao = function (c, p) {
    if (this.__tuXa && c && !this.__phat) { const k = this.kenhToi(c), args = Array.from(arguments).slice(1);
      c.kenhLenh = k.loai; if (k.loai !== "wifi" || k.tre > 0.03) { c.lenhCho = { args, den: k.loai === "mat" ? null : this.t + k.tre, loai: k.loai };
        if (k.loai === "mat") { c.trangThai = "chờ sóng nhận lệnh"; this.ghi(`📭 Lệnh cho ${c.ten} nằm chờ ở trạm (${k.ly}) – có sóng lại sẽ gửi.`); } else if (k.loai === "lora") this.ghi(`📡 Lệnh cho ${c.ten} đi qua LoRa (ngoài Wi-Fi), tới sau ~1,5 s.`);
        return true; } }
    if (c && p && (!c.dich || Math.hypot(p.x - c.dich.x, p.y - c.dich.y) > 0.05)) c.tGiaoCuoi = this.t; return oGiao.apply(this, arguments); };
  P.phatLenhCho = function () {
    for (const c of this.xe) { const L = c.lenhCho; if (!L) continue; let toi = L.den != null && this.t >= L.den;
      if (L.den == null) { const k = this.kenhToi(c); if (k.loai !== "mat") { L.den = this.t + (k.tre || 0); L.loai = k.loai; } }
      if (!toi) continue; c.lenhCho = null; c.tGiaoCuoi = this.t; c.vtLs = []; this.__phat = true; try { oGiao.apply(this, [c].concat(L.args)); } finally { this.__phat = false; }
      if (L.loai !== "wifi") this.ghi(`📬 ${c.ten} đã nhận lệnh (${L.loai === "lora" ? "qua LoRa" : "sau khi có sóng lại"}).`); }
  };   // chỉ tính khi ĐỔI ĐÍCH, không tính tìm đường lại
})(typeof self !== "undefined" ? self : this);
