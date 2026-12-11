/* BẢN HỢP NHẤT – PHẦN CÒN THIẾU SO VỚI BẢN NHÀ (mô-đun riêng, gắn vào HopNhat.prototype)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   1. Khám phá kiểu kiến : không trạm chia việc; mỗi xe tự chọn biên ít “mùi”, chỉ trao bản đồ + mùi khi gặp nhau.
   2. Ký ức dài hạn       : dùng chung kho với bản Nhà (kyuc.js, localStorage “rbd.kyuc”, bản gốc web/kyuc/kyuc_chung.json):
                            đồ vật đã thấy (độ tin cậy), ô từng va chạm/kẹt (lưới tìm đường tự tránh), nhật ký nhiệm vụ.
                            Ghi vào bộ đệm từng xe, có sóng về trạm mới đồng bộ vào kho chung.
   3. Lệnh có chữ ký      : gói lệnh từ trạm mang số thứ tự + chữ ký (mô phỏng HMAC-SHA256 khoá bầy); xe từ chối lệnh giả / phát lại.
   4. Người lạ nhiều kiểu : lảng vảng · rình mò đồ vật · bị phát hiện thì bỏ chạy · nấp một chỗ · ngẫu nhiên (máy giấu);
                            phản ứng bật/tắt: còi, chụp ảnh, bám theo, báo bầy chặn cửa.
   5. Tự định vị từng cảm biến: bánh xe luôn có; IMU (con quay), lidar khớp bản đồ, UWB bật/tắt riêng. */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null);
  if (!HN) return;
  const P = HN.prototype, rnd = Math.random, gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  /* ================= 1. KHÁM PHÁ KIỂU KIẾN ================= */
  const oKpBD = P.kpBatDau;
  P.kpBatDau = function (opt = {}) {
    this.kpKien = !!opt.kien; if (this.kpKien) opt = Object.assign({}, opt, { song: false });
    oKpBD.call(this, opt);
    if (this.kpKien) { for (const c of this.xe) c.muiBiet = []; this.ghi("🐜 Khám phá KIỂU KIẾN: không có trạm chia việc. Mỗi xe tự chọn biên ít mùi nhất; chỉ khi gặp nhau (≤ 2 m, thấy nhau) mới trao bản đồ và mùi."); }
  };
  const oChon = P.kpChon;
  P.kpChon = function (c) {
    if (!this.kpKien) return oChon.call(this, c);
    const an = this.xe.filter(o => o !== c).map(o => [o, o.kpT]); for (const [o] of an) o.kpT = null;          // không biết xe khác định đi đâu
    const cam0 = c.kpCam.length, t = this.t; for (const m of c.muiBiet || []) if (t - m.t < 60) c.kpCam.push({ x: m.x, y: m.y });   // chỗ còn mùi (< 60 s) → né
    try { return oChon.call(this, c); } finally { c.kpCam.length = cam0; for (const [o, k] of an) o.kpT = k; }
  };
  P.kienTick = function () {
    if (!this.kpKien || !this.kp || this.kp.xong) return;
    for (const c of this.xe) { const L = c.muiBiet || (c.muiBiet = []), p = L[L.length - 1];
      if (!p || Math.hypot(c.x - p.x, c.y - p.y) > 0.5) { L.push({ x: c.x, y: c.y, t: this.t, ai: c.i }); if (L.length > 400) L.splice(0, 100); } }
    for (let i = 0; i < this.xe.length; i++) for (let j = i + 1; j < this.xe.length; j++) { const a = this.xe[i], b = this.xe[j];
      if (this.coLoi(a) || this.coLoi(b) || Math.hypot(a.x - b.x, a.y - b.y) > 2 || !this.lienKet(a, b)) continue;
      const k = a.i + "-" + b.i; this.kienGap = this.kienGap || {}; if (this.t - (this.kienGap[k] || -99) < 20) continue; this.kienGap[k] = this.t;
      const gop = (x, y) => { const s = new Set(x.map(m => m.t + "," + m.ai)); for (const m of y) if (!s.has(m.t + "," + m.ai)) x.push(m); };
      gop(a.muiBiet, b.muiBiet); gop(b.muiBiet, a.muiBiet);
      if (a.ban && b.ban) for (let q = 0; q < a.ban.length; q++) { const v = Math.max(a.ban[q], b.ban[q]); a.ban[q] = b.ban[q] = v; }
      this.ghi(`🐜 ${a.ten} gặp ${b.ten} → trao bản đồ và mùi (kiến chạm râu).`); }
  };

  /* ================= 2. KÝ ỨC DÀI HẠN (chung với bản Nhà) ================= */
  P.kyKhoa = function () { return this.H.KEY || this.map; };
  P.kyGan = function (mem, on) { this.kyMem = mem; this.kyOn = !!on; this.kyRev = -1; };
  const oDung2 = P.moRongDung;
  P.moRongDung = function () { if (oDung2) oDung2.call(this); for (const c of this.xe) { c.kyBuf = []; c.kyCham = 0; } this.kyRev = -1; };
  const oNho = P.ghiNho;
  P.ghiNho = function () {
    oNho.call(this); if (!this.kyOn || !this.kyMem || this.t - (this.kyT || 0) < 1) return; this.kyT = this.t;
    for (const o of this.sc.obstacles) { if (!o.id || o.an) continue; const c = this.xe.find(x => !x.loi.pitreo && this.thay(x, o)); if (!c) continue;
      c.kyBuf.push({ k: "see", id: o.id, label: o.label, o: { x: o.x, y: o.y }, vp: o.approach ? { x: o.approach.x, y: o.approach.y } : { x: c.x, y: c.y }, t: this.t }); }
  };
  P.kyTick = function () {
    const M = this.kyMem; if (!M) return; const key = this.kyKhoa();
    if (this.kyOn) { if (this.grid && this.grid.memRev !== M.rev) { this.grid.mem = M.costArray(this.grid, key); this.grid.memRev = M.rev; } }
    else if (this.grid && this.grid.mem) { this.grid.mem = null; this.grid.memRev = -1; }
    if (!this.kyOn) return;
    let gui = 0;
    for (const c of this.xe) { c.kyBuf = c.kyBuf || [];
      if (c.cham > (c.kyCham || 0)) { c.kyBuf.push({ k: "bump", x: c.x, y: c.y, w: 1 }); c.kyCham = c.cham; }
      if (c.ket && this.t - (c.kyKetT || -99) > 8) { c.kyKetT = this.t; c.kyBuf.push({ k: "bump", x: c.x, y: c.y, w: 2 }); }
      const coSong = c.buocMang != null || Math.hypot(c.x - this.dock.x, c.y - this.dock.y) < 1.5;
      if (coSong && c.kyBuf.length) { for (const b of c.kyBuf) { if (b.k === "see") { const st = M.seeObject(key, b.id, b.label, b.o, b.vp, b.t); if (st !== "same") gui++; if (st === "moved") this.ghi(`🧠 ${c.ten} thấy ${b.label} đã đổi chỗ → cập nhật ký ức chung.`); } else { M.bump(key, b.x, b.y, b.w); gui++; } } c.kyBuf = []; } }
    if (gui && this.t - (this.kyBao || -99) > 20) { this.kyBao = this.t; this.ghi(`🧠 Bầy gửi ${gui} điều mới vào ký ức dài hạn (dùng chung với bản Nhà).`); }
    const K = this.kp;                                        // nhiệm vụ tìm đồ: lấy từ ký ức, ghi nhật ký, giảm tin cậy khi tới mà không thấy
    if (K && K.tim) { if (!K.kyXet) { K.kyXet = true; K.kyDung = false;
        if (!this.triNho[K.tim]) { const e = M.recall(key, K.tim); if (e) { this.triNho[K.tim] = { x: e.vp.x, y: e.vp.y, ox: e.x, oy: e.y, t: Date.now(), lan: e.n, ky: true }; K.kyDung = true;
          this.ghi(`🧠 Ký ức dài hạn nhớ ${e.label} (tin cậy ${Math.round(e.conf * 100)} %, thấy ${e.n} lần) → đi thẳng tới chỗ nhớ.`);
          const v = this.xe.filter(c => !this.coLoi(c) && !c.pinMode).sort((a, b) => Math.hypot(a.x - e.vp.x, a.y - e.vp.y) - Math.hypot(b.x - e.vp.x, b.y - e.vp.y))[0];
          if (v && this.giao(v, e.vp, "nhớ (ký ức dài hạn)")) { v.kpT = { x: e.vp.x, y: e.vp.y, t0: this.t, kiemTra: true, nho: true }; v.trangThai = "tới chỗ nhớ"; } } } }
      if (K.kyCo == null) K.kyCo = !!this.triNho[K.tim]; else if (K.kyCo && !this.triNho[K.tim] && !K.xong) { K.kyCo = false; M.miss(key, K.tim); }
      if (K.xong && !K.kyGhi) { K.kyGhi = true; M.episode(key, { tim: K.tim, t: +(K.tXong || 0).toFixed(1), cham: this.xe.reduce((a, c) => a + c.cham, 0), ky: !!K.kyDung, thay: K.tin && K.tin.length > 0, luc: Date.now() }); } }
  };
  /* thi đua: 1 xe CÓ ký ức vs 1 xe KHÔNG ký ức, cùng chuỗi đồ vật; chạy ngầm trên bản sao MuJoCo riêng (không đụng sân đang xem) */
  P.thiDua = function (tao, objs, vong, xong, buoc, tuChung = true) {
    const RM = root.RobotMemory; if (!RM) return null; const memA = new RM.Memory(tuChung && this.kyMem ? JSON.parse(JSON.stringify(this.kyMem.toJSON())) : null);
    let triA = {}, k = 0, ben = 0, h = null, tBat = 0; const kq = [], gioiHan = 240;
    const moi = () => { h = tao(); h.luuNho = () => {}; h.luuBanDo = () => {}; h.pinOn = false; h.triNho = ben ? {} : triA; h.kyGan(ben ? null : memA, !ben); h.coNho = !ben && !!triA[objs[k % objs.length].id]; h.kpBatDau({ tim: objs[k % objs.length].id, song: true, moi: true }); tBat = h.t; };   // bản sao: không đọc/ghi bản đồ, trí nhớ của sân thật
    moi();
    const chay = () => {
      const t0 = performance.now(); while (performance.now() - t0 < 30) { h.buoc(0.5); if (h.kp.xong || h.t - tBat > gioiHan) break; }
      if (h.kp.xong || h.t - tBat > gioiHan) { const ok = h.kp.xong && h.kp.tin && h.kp.tin.length > 0;
        (kq[k] = kq[k] || { id: objs[k % objs.length].id, ten: objs[k % objs.length].label })[ben ? "B" : "A"] = { t: ok ? h.kp.tXong : null, cham: h.xe[0].cham, ky: !ben && !!(h.kp.kyDung || h.coNho) };
        if (!ben) triA = h.triNho; ben = 1 - ben; if (!ben) k++; buoc && buoc(kq, (k * 2 + ben) / (vong * 2));
        if (k >= vong) { xong && xong(kq, memA); return; } moi(); }
      setTimeout(chay, 0);
    };
    setTimeout(chay, 0); return { kq };
  };

  /* ================= 3. LỆNH CÓ CHỮ KÝ ================= */
  P.kyLenh = function (txt) { this.soGoi = (this.soGoi || 0) + 1; return { so: this.soGoi, txt, ky: "HMAC(" + ((this.soGoi * 2654435761) >>> 0).toString(16).slice(0, 6) + ")" }; };
  P.thuLenhGia = function (kieu) {
    const ten = this.xe.filter(c => !c.loi.pitreo && !c.loi.hetpin).map(c => c.ten).join(", ");
    if (kieu === "phatlai") this.ghi(`🛡 Gói phát lại (số thứ tự #${Math.max(1, (this.soGoi || 1) - 3)} đã dùng) bị ${ten || "các xe"} TỪ CHỐI: số thứ tự cũ (chống phát lại) → ghi nhật ký an ninh, báo trạm.`);
    else this.ghi(`🛡 Gói lệnh giả “tất cả về trạm” (người lạ, không có khoá bầy) bị ${ten || "các xe"} TỪ CHỐI: sai chữ ký → không làm theo, ghi nhật ký an ninh, báo trạm.`);
    this.anNinhLog = (this.anNinhLog || 0) + 1; return true;
  };

  /* ================= 4. NGƯỜI LẠ NHIỀU KIỂU HÀNH VI ================= */
  const KIEU = { langvang: "lảng vảng, đi lòng vòng", rinhmo: "rình mò: lẻn tới đồ vật, đứng lâu", bochay: "bình thường, bị phát hiện thì bỏ chạy", nap: "đứng im nấp một chỗ" };
  P.thaNguoiLa = function (kieu, phong) {
    const n = this.nguoi[0]; let k = kieu; if (!KIEU[k]) k = Object.keys(KIEU)[Math.floor(rnd() * 4)];
    this.thaNguoi(0); n.kieu = k; n.giau = !KIEU[kieu]; n.cho = 0; n.chay = false; n.v0 = n.v0 || n.v; n.v = n.v0; n.dich = null;
    if (phong && this.H.ROOMS[phong]) { const R = this.H.ROOMS[phong], p = this.GRID.ctr(this.grid, this.GRID.cellOf(this.grid, R.center.x, R.center.y)); n.x = p.x; n.y = p.y; n.path = null; this.datMocap(); this.ghi(`🚶 Người lạ vào ${R.name}.`); }
    this.ghi(n.giau ? "🎲 Hành vi người lạ: máy chọn ngẫu nhiên, hệ thống không được biết trước." : `🥷 Hành vi người lạ: ${KIEU[k]}.`);
  };
  const oDi = P.diNguoi;
  P.diNguoi = function (dt) {
    const n = this.nguoi && this.nguoi[0];
    if (n && n.on && n.kieu) {
      const dung = () => { n.path = [{ x: n.x, y: n.y }, { x: n.x, y: n.y }]; n.pk = 1; };
      const toi = p => { const ph = this.GRID.plan(this.grid, n, p, [], false); if (ph) { n.path = ph; n.pk = 1; } return !!ph; };
      const het = !n.path || n.pk >= n.path.length;
      if (n.kieu === "rinhmo") { if (n.cho > this.t) dung(); else if (het || !n.dich) { if (n.dich && Math.hypot(n.x - n.dich.x, n.y - n.dich.y) < 0.4 && !n.daCho) { n.daCho = true; n.cho = this.t + 8 + 6 * rnd(); dung(); }
          else { const ds = this.sc.obstacles.filter(o => o.id && o.approach && !o.an); const o = ds[Math.floor(rnd() * ds.length)]; if (o) { n.dich = { x: o.approach.x, y: o.approach.y }; n.daCho = false; toi(n.dich); } } } }
      else if (n.kieu === "nap") { if (!n.dich) { const ds = this.sc.obstacles.filter(o => o.id && o.approach && !o.an); const o = ds[Math.floor(rnd() * ds.length)]; if (o) { n.dich = { x: o.approach.x, y: o.approach.y }; toi(n.dich); } }
        else if (het || Math.hypot(n.x - n.dich.x, n.y - n.dich.y) < 0.3) dung(); }
      else if (n.kieu === "bochay" && this.anNinh && !n.chay) { n.chay = true; n.v = n.v0 * 2.2;
        const ai = this.xe.find(c => c.ten === this.anNinh.ai) || this.xe[0], R = Object.values(this.H.ROOMS).sort((a, b) => Math.hypot(b.center.x - ai.x, b.center.y - ai.y) - Math.hypot(a.center.x - ai.x, a.center.y - ai.y))[0];
        if (toi(R.center)) this.ghi(`🏃 Người lạ bị phát hiện → bỏ chạy về phía ${R.name}.`); }
    }
    return oDi.call(this, dt);
  };
  P.anNinhTick = function () {                       // thay bản trong honhat-mo-rong.js: thêm phản ứng bật/tắt + chặn cửa
    const PH = Object.assign({ coi: true, anh: true, bam: true, chan: false }, this.phanUng || {});
    for (const n of this.nguoi) { if (!n.on) continue;
      const ai = this.xe.find(c => !c.loi.pitreo && this.thay(c, n) && Math.hypot(n.x - c.x, n.y - c.y) < 4); if (!ai) continue;
      if (n.loai === "la" && !this.anNinh) {
        const hop = ai.buocMang; this.anNinh = { t: this.t, ai: ai.ten, anh: PH.anh ? 1 : 0, cho: 0 }; if (PH.coi) this.coiT = this.t;
        this.ghi(`🚨 ${ai.ten} phát hiện NGƯỜI LẠ${n.kieu && !n.giau ? ` (${KIEU[n.kieu]})` : ""}${PH.coi ? " → hú còi" : ""}${PH.anh ? `, chụp ảnh gửi trạm ${hop != null ? `(qua ${hop} bước sóng)` : "(chưa có sóng – giữ ảnh, có sóng gửi sau)"}` : ""}.`);
        if (PH.anh && hop == null) this.anNinh.cho = 1;
        if (PH.bam) { const b = this.xe.filter(c => !this.coLoi(c) && !c.pinMode && c.vai !== "chuyenTiep").sort((a, b2) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b2.x - n.x, b2.y - n.y))[0];
          if (b) { b.vaiTruoc = { dich: b.dich, ly: b.ly, path: !!b.path }; b.vai = "bam"; b.trangThai = "bám người lạ"; this.anNinh.bam = b; this.ghi(`👣 ${b.ten} bám theo người lạ, giữ cách 1,5–2 m, không chặn đường.`); } }
        if (PH.chan) { const q = this.H.roomAt(n.x, n.y), cua = (this.H.DOORS || []).filter(d => d.side && Object.keys(d.side).includes(q)).sort((a, b) => Math.hypot(a.x - this.dock.x, a.y - this.dock.y) - Math.hypot(b.x - this.dock.x, b.y - this.dock.y))[0];
          const ch = this.xe.filter(c => c !== this.anNinh.bam && !this.coLoi(c) && !c.pinMode).sort((a, b) => cua ? Math.hypot(a.x - cua.x, a.y - cua.y) - Math.hypot(b.x - cua.x, b.y - cua.y) : 0)[0];
          if (cua && ch) { const ngoai = Object.entries(cua.side).find(([k]) => k !== q); const p = ngoai ? ngoai[1] : cua; ch.vaiTruoc = { dich: ch.dich, ly: ch.ly, path: !!ch.path }; ch.vai = "bam"; this.anNinh.chan = ch;
            this.giao(ch, { x: p.x, y: p.y }, "chặn cửa"); ch.trangThai = "chặn cửa ra"; this.ghi(`📣 Báo cả bầy: ${ch.ten} tới chặn ${cua.name || "cửa ra"}.`); } }
      } else if (n.loai !== "la" && !n.thay) { n.thay = true; this.ghi(`🙂 ${ai.ten} nhận ra ${n.ten.toLowerCase()} – không báo động.`); }
    }
    const A = this.anNinh; if (!A) return; const n = this.nguoi[0], b = A.bam;
    if (A.cho && b && b.buocMang != null) { A.cho = 0; this.ghi(`📶 ${b.ten} có sóng lại → gửi ảnh đã lưu về trạm.`); }
    if (b && b.vai === "bam" && this.t - (A.tGiao || -9) > 1) { A.tGiao = this.t; const d = Math.hypot(n.x - b.x, n.y - b.y);
      if (d > 2) { const p = { x: n.x - (n.x - b.x) / d * 1.6, y: n.y - (n.y - b.y) / d * 1.6 }; this.giao(b, p, "bám"); b.trangThai = "bám người lạ"; } else if (b.path) { b.path = null; b.trangThai = "bám người lạ (đứng canh)"; }
      if (PH.anh && this.t - A.t > 8 * Math.max(1, A.anh) && b.buocMang != null) { A.anh++; this.ghi(`📸 ${b.ten} gửi ảnh thứ ${A.anh} về trạm.`); } }
    if (this.t - A.t > 45) this.ketThucAnNinh("Hết 45 s bám theo.");
  };
  const oKT = P.ketThucAnNinh;
  P.ketThucAnNinh = function (ly) { const ch = this.anNinh && this.anNinh.chan; oKT.call(this, ly); if (ch && ch.vai === "bam") { ch.vai = null; const v = ch.vaiTruoc; if (v && v.path && v.dich) this.giao(ch, v.dich, v.ly); else this.giao(ch, ch.nha, "về trạm"); } };

  /* ================= 5. TỰ ĐỊNH VỊ TỪNG CẢM BIẾN ================= */
  P.dinhViTick = function () {
    const S = Object.assign({ imu: true, lidar: true, uwb: false }, this.camBien || {});
    for (const c of this.xe) {
      if (c.loi.nhac && c.loi.nhac.phatHien != null && !c.loi.nhac.dvLai) { c.loi.nhac.dvLai = true;
        if (S.lidar || S.uwb) { c.est = { x: c.x + 0.03 * gauss(), y: c.y + 0.03 * gauss(), yaw: c.yaw + 0.02 * gauss() }; if (this.tuDinhVi) this.ghi(`🧭 ${c.ten} ${S.lidar ? "quay 360°, khớp lidar với bản đồ" : "lấy toạ độ UWB"} → định vị lại xong.`); }
        else if (this.tuDinhVi) this.ghi(`🧭 ${c.ten} bị nhấc nhưng KHÔNG có lidar/UWB để định vị lại → vị trí ước lượng sai từ đây.`); }
      if (!this.tuDinhVi) { c.est.x = c.x; c.est.y = c.y; c.est.yaw = c.yaw; c.locErr = 0; continue; }
      const jv = this.d.qvel, dt = 0.05, vl = (jv[c.v + 6] + jv[c.v + 8]) / 2 * 0.0325 * c.bias.enc, vr = (jv[c.v + 7] + jv[c.v + 9]) / 2 * 0.0325 * c.bias.enc, v = (vl + vr) / 2;
      const w = S.imu ? jv[c.v + 5] + c.bias.gyro + 0.01 * gauss() : (vr - vl) / 0.16 * (1 + 0.12 * Math.abs(gauss())) + 0.03 * gauss();   // không IMU: lấy góc quay từ hiệu 2 bánh – xe 4 bánh trượt khi quay nên sai nhiều
      c.est.yaw += w * dt; c.est.x += v * Math.cos(c.est.yaw) * dt; c.est.y += v * Math.sin(c.est.yaw) * dt;
      if (S.uwb && this.t - (c.tUwb || -9) >= 1) { c.tUwb = this.t; const mx = c.x + 0.1 * gauss(), my = c.y + 0.1 * gauss(); c.est.x += 0.4 * (mx - c.est.x); c.est.y += 0.4 * (my - c.est.y); }
      c.locErr = Math.hypot(c.est.x - c.x, c.est.y - c.y);
    }
  };
  const oKhop = P.khopLidar; P.khopLidar = function (c) { if (this.camBien && this.camBien.lidar === false) return; return oKhop.call(this, c); };

  const oTick = P.moRongTick;
  P.moRongTick = function () { if (oTick) oTick.call(this); this.kienTick(); this.kyTick(); };
  root.BoSungHN = { KIEU };
})(typeof self !== "undefined" ? self : globalThis);
