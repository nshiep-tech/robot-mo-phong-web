/* honhat-ngang-hang.js – BẦY NGANG HÀNG, KHÔNG TRẠM (module riêng, bật/tắt: hn.ngangHang).
   Ý tưởng (giống mã xe thật xe4wd/pi/bay.py):
   • Không có máy chủ. Mỗi xe có "hộp thư" riêng; tin chỉ đi được giữa 2 xe đang có sóng với nhau (tầm sóng + tường),
     mỗi bước nhảy ~0,25 s. Tin lan dần cả bầy (flooding có chống trùng theo mã tin).
   • Lệnh vào từ BẤT KỲ đâu: điện thoại nối Wi-Fi với xe gần nhất, hoặc bấm/nói trực tiếp trên 1 xe.
   • 3 kiểu lệnh:
       - Gọi tên xe ("R3 tới bếp")          → tin tìm đường tới R3, R3 làm, báo lại.
       - Cả bầy / việc tập thể ("cả bầy về trạm", "khám phá", "tuần tra") → xe nào NHẬN được tin mới làm.
       - Việc 1 xe là đủ ("tìm tủ lạnh", "tới bếp") → ĐẤU GIÁ: mỗi xe tự tính giá (đường xa + pin yếu + đang bận),
         phát giá; sau 1,2 s mỗi xe tự kết luận ai rẻ nhất – xe đó nhận. Không ai ra lệnh cho ai.
   • Nhịp sống: mỗi xe phát 2 lần/s. 3 s không nghe một xe → coi là mất; nếu xe đó đang giữ việc → xe còn sống có mã nhỏ nhất
     mở đấu giá lại (không cần trạm, không cần xe trưởng cố định).
   Lưu ý trung thực: trong mô phỏng, phần lái/tìm đường/bản đồ khám phá vẫn dùng bộ não chung đã có; module này mô phỏng
   ĐƯỜNG ĐI CỦA TIN và AI QUYẾT ĐỊNH – xe chưa nhận được tin thì đứng chờ, không biết việc. */
(function (root) {
  "use strict";
  const HN = root.HopNhat; if (!HN || HN.prototype.__ngangHang) return;
  const P = HN.prototype; P.__ngangHang = true;
  let HOP = 0.25, CUA_SO = 1.2, MAT = 3, MAT_VIEC = 6, NHIP = 0.5, SO = (x, n = 1) => (+x).toFixed(n).replace(".", ",");
  // thông số dùng chung với xe thật + ARGoS: xe4wd/bay_thong_so.json (web chép ra web/bay_thong_so.json khi đăng)
  let CHO_NHAN = 2, LAC_TO = 8, TIN_MOI = 250, TIN_MOI_TL = 0.03, NGHI_SAU_VE = 30;
  try { if (typeof fetch === "function") fetch("bay_thong_so.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(T => { if (!T) return;
    HOP = T.buoc_nhay_s; CUA_SO = T.cua_so_dau_gia_s; MAT = T.mat_s; MAT_VIEC = T.mat_viec_s; NHIP = T.nhip_s; LAC_TO = T.lac_to_s; TIN_MOI = T.tin_moi_o; TIN_MOI_TL = T.tin_moi_ti_le ?? TIN_MOI_TL; NGHI_SAU_VE = T.nghi_sau_ve_s ?? NGHI_SAU_VE; CHO_NHAN = T.cho_nhan_s ?? CHO_NHAN; if (P.nhDatLap) P.nhDatLap(T.lap_lai_s, T.han_lap_s); }).catch(() => {}); } catch (e) {}
  const bo = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

  P.nhKhoiTao = function () {
    this.nh = { so: 0, tin: [], hieu: [], dt: { x: this.dock.x, y: this.dock.y }, cua: "dt", viec: [], tNhip: -9, nhatKy: [], baoDt: [] };
    for (const c of this.xe) { c.nhHop = new Map(); c.nhNghe = {}; c.nhGia = {}; c.nhDaLam = new Set(); c.nhNghe[c.i] = this.t; c.nhLamGi = {}; c.nhGiaGiu = {}; c.nhBietGiu = {}; c.nhChoChot = []; c.nhDuBi = []; c.nhThu = null; c.nhTBay = c.nhTGoi = null; } this.nhDem = null;
  };
  P.nhSong = function (c) { return !c.loi.pitreo && !c.loi.hetpin && !c.loi.honghan; };
  P.nhNoi = function (a, b) {          // đệm kết quả trong 1 bước mô phỏng (đỡ tính tia qua tường nhiều lần)
    if (a.i == null || b.i == null || a.ten == null || b.ten == null) return this.lienKet(a, b);
    const L = this.nhLK && this.nhLK.t === this.t ? this.nhLK : (this.nhLK = { t: this.t, m: new Map() }), k = a.i < b.i ? a.i * 64 + b.i : b.i * 64 + a.i;
    let v = L.m.get(k); if (v === undefined) { v = this.lienKet(a, b); L.m.set(k, v); } return v; };
  P.nhTruyen = () => true;             // tin gửi từ xe a sang xe b có tới không – honhat-mat-tin.js thay để mô phỏng mất tin
  P.nhGhi = function (s) { this.ghi("🕸 " + s); };

  /* ---------- gửi tin ---------- */
  P.nhTao = function (loai, tu, data, im) { const m = { id: ++this.nh.so, loai, tu, t0: this.t, im: !!im, ...data }; this.nh.tin.push(m); (this.nh.ma = this.nh.ma || new Map()).set(m.id, m); return m; };
  P.nhNhan = function (c, m, tu) {        // xe c nhận tin m (lần đầu)
    if (c.nhHop.has(m.id)) return; c.nhHop.set(m.id, this.t);
    if (tu && !m.im) this.nh.hieu.push({ a: { x: tu.x, y: tu.y }, b: c, t: this.t, loai: m.loai });
    this.nhXuLy(c, m);
  };
  /* điện thoại / nút trên xe → cửa vào */
  P.nhVao = function (txt) {
    const nh = this.nh; let cua = null;
    if (nh.cua === "dt") { let bd = 1e9; for (const c of this.xe) if (this.nhSong(c) && this.nhNoi(nh.dt, c)) { const d = Math.hypot(c.x - nh.dt.x, c.y - nh.dt.y); if (d < bd) { bd = d; cua = c; } }
      if (!cua) { this.nhGhi(`📵 Điện thoại không bắt được sóng xe nào – lệnh “${txt}” chưa gửi được.`); return "📵 Điện thoại không thấy xe nào trong tầm sóng."; } }
    else { cua = this.xe[+nh.cua]; if (!cua || !this.nhSong(cua)) return "Xe đó đang hỏng/tắt – không nhận lệnh trực tiếp được."; }
    const v = bo(this._vietLai ? this._vietLai(txt) : txt), ro = [...new Set((v.match(/\br(\d)\b/g) || []).map(s => +s.slice(1) - 1))].filter(i => this.xe[i]);
    const TT = /\b(kham pha|tuan tra|ve ban do|canh gioi|tim)\b/, tapThe = /\b(tat ca|ca bay|ca doi|ca dan|moi xe|toan bo|cac xe)\b/.test(bo(txt)) || TT.test(v);
    let kieu = ro.length ? "goi" : tapThe || /^(dung|huy|ve tram)\b/.test(v) ? "bay" : "giao";
    const m = this.nhTao("lenh", cua.i, { txt, kieu, den: ro, nguon: nh.cua === "dt" ? "📱" : "nút trên " + cua.ten });
    this.nhGhi(`${m.nguon} → ${cua.ten}: “${txt}” (${kieu === "goi" ? "gửi riêng " + ro.map(i => this.xe[i].ten).join(", ") : kieu === "bay" ? "cả bầy" : "đấu giá 1 xe"}) · tin #${m.id}`);
    if (kieu === "bay" && TT.test(v)) { nh.tapThe = m.id; }
    this.nhNhan(cua, m, null);
    return `📨 Lệnh vào ${cua.ten}, đang lan qua bầy (${kieu === "giao" ? "đấu giá" : kieu === "goi" ? "tới " + ro.map(i => this.xe[i].ten).join(", ") : "cả bầy"})…`;
  };
  /* thực thi (gọi bộ não chung – chỉ cho đúng xe đã nhận tin) */
  P.nhLam = function (c, txt, m) {
    if (c.nhDaLam.has(m.id)) return; c.nhDaLam.add(m.id);
    this.__nhQua = true; let kq = ""; try { kq = this.lenhChu(txt) || ""; } catch (e) { kq = "lỗi: " + e.message; } this.__nhQua = false;
    this.nhNhan(c, this.nhTao("bao", c.i, { cho: m.id, s: `${c.ten} nhận việc #${m.id}: ${txt}` }, false), null);
    return kq;
  };
  P.nhXuLy = function (c, m) {
    if (m.loai === "nhip") { if (m.t0 >= (c.nhNghe[m.tu] ?? -9)) { c.nhNghe[m.tu] = m.t0; (c.nhLamGi = c.nhLamGi || {})[m.tu] = m.viec; (c.nhGiaGiu = c.nhGiaGiu || {})[m.tu] = m.gv; } return; }
    if (m.loai === "gia") { (c.nhGia[m.cho] = c.nhGia[m.cho] || {})[m.tu] = m.gia; return; }
    if (m.loai === "xong") { const v = this.nh.viec.find(x => x.id === m.cho); if (v) v.xongBiet = (v.xongBiet || 0) + 1; return; }
    if (m.loai === "bao") { (c.nhBietGiu = c.nhBietGiu || {})[m.cho] = m.tu; return; }
    if (m.loai !== "lenh") return;
    if (m.t0 < (c.nhTBay ?? -1e9) - 0.01) return;      // lệnh cũ tới trễ, đã làm lệnh cả bầy mới hơn (vd "dừng") → không làm
    if (m.kieu === "goi") { if (m.den.includes(c.i) && m.t0 >= (c.nhTGoi ?? -1e9) - 0.01) { c.nhTGoi = m.t0; this.nhLam(c, m.den.length > 1 ? `${c.ten} ${m.txt.replace(/\b(r|xe|robot)\s*\d\b/gi, "").replace(/\b(và|va)\b/gi, "")}` : m.txt, m); } return; }
    if (m.kieu === "bay") {
      c.nhTBay = m.t0; c.nhChoChot = []; c.nhDuBi = []; for (const v of this.nh.viec) if (v.ai === c.i) v.xong = true;   // lệnh cả bầy thay cho việc đang giữ và mọi đấu giá dở
      if (m.id === this.nh.tapThe) { if (this.nh.daTapThe !== m.id) { this.nh.daTapThe = m.id; this.nhLam(c, m.txt, m); } else this.nhNhan(c, this.nhTao("bao", c.i, { cho: m.id, s: `${c.ten} nhận lệnh cả bầy #${m.id}, tham gia` }), null); }
      else this.nhLam(c, `${c.ten} ${m.txt.replace(/\b(tất cả|cả bầy|cả đàn|mọi xe|toàn bộ|các xe)\b/gi, "")}`, m);
      return;
    }
    if (m.kieu === "giao") {      // đấu giá
      if (this.t - m.t0 > CUA_SO) return;   // tin đấu giá tới quá muộn (xe vừa vào vùng sóng) → chỉ chuyển tiếp, không tham gia
      const dich = this.nhDich(m.txt, c), d = dich ? Math.hypot(dich.x - c.x, dich.y - c.y) : 0;
      const ban = c.path || c.cheTay || c.dungKhan ? 3 : 0, gia = this.nhSong(c) ? +(d + (100 - (c.pin ?? 100)) * 0.03 + ban).toFixed(2) : 1e9;
      m.giaHan = m.giaHan || {}; (c.nhGia[m.id] = c.nhGia[m.id] || {})[c.i] = gia;
      c.nhChoChot = c.nhChoChot || []; c.nhChoChot.push({ m, t: this.t });
      this.nhNhan(c, this.nhTao("gia", c.i, { cho: m.id, gia }, true), null);
    }
  };
  P.nhDich = function (txt, c) {
    const n = bo(txt);
    for (const o of this.sc.obstacles) if (o.label && n.includes(bo(o.label))) return { x: o.x, y: o.y };
    for (const r of Object.values(this.H.ROOMS)) if (r.name && n.includes(bo(r.name))) return r.center || { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    return null;
  };

  /* ---------- mỗi bước mô phỏng ---------- */
  P.nhTick = function () {
    const nh = this.nh, t = this.t;
    if (t - nh.tNhip >= NHIP) { nh.tNhip = t; for (const c of this.xe) if (this.nhSong(c)) { c.nhNghe[c.i] = t; const vv = nh.viec.find(v => !v.xong && v.ai === c.i); this.nhNhan(c, this.nhTao("nhip", c.i, { viec: vv ? vv.goc : null, gv: vv ? vv.gia : null }, true), null); } }
    // lan tin: mỗi cặp xe có sóng, tin đã giữ ≥ HOP giây thì chuyển sang
    const S = this.xe.filter(c => this.nhSong(c));
    for (let i = 0; i < S.length; i++) for (let j = 0; j < S.length; j++) { if (i === j) continue; const a = S[i], b = S[j]; if (!this.nhNoi(a, b)) continue;
      for (const [id, tr] of a.nhHop) if (!b.nhHop.has(id) && t - tr >= HOP) { const m = nh.ma.get(id); if (m && this.nhTruyen(a, b, m)) this.nhNhan(b, m, a); } }
    // điện thoại nhận báo cáo từ xe gần mình
    for (const c of S) if (this.nhNoi(nh.dt, c)) for (const [id] of c.nhHop) { const m = nh.ma.get(id); if (m && m.loai === "bao" && !nh.baoDt.includes(id)) { nh.baoDt.push(id); this.nhGhi(`📱 nhận báo: ${m.s} (sau ${SO(t - m.t0)} s)`); } }
    // chốt đấu giá – MỖI XE TỰ KẾT LUẬN từ những giá nó nghe được
    const nhanViec = (c, m, ly) => { nh.viec = nh.viec.filter(x => !(x.id === m.id && x.ai === c.i)); nh.viec.push({ id: m.id, goc: m.goc || m.id, txt: m.txt, ai: c.i, t, xongBiet: 0, gia: (c.nhGia[m.id] || {})[c.i] });
      this.nhGhi(ly); this.nhLam(c, `${c.ten} ${m.txt}`, m); };
    for (const c of S) { if (!c.nhChoChot || !c.nhChoChot.length) continue;
      c.nhChoChot = c.nhChoChot.filter(({ m, t: t0 }) => { if (t - t0 < CUA_SO) return true;
        const G = c.nhGia[m.id] || {}, ds = Object.entries(G).filter(([k]) => t - (c.nhNghe[k] ?? -9) < MAT || +k === c.i).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
        const w = ds.length ? +ds[0][0] : c.i;
        if (w === c.i) nhanViec(c, m, `🔨 ${c.ten} tự kết luận thắng đấu giá #${m.id} (giá nghe được: ${ds.map(([k, g]) => this.xe[k].ten + " " + SO(g)).join(" · ")})`);
        else if (this.nhLap !== false) (c.nhDuBi = c.nhDuBi || []).push({ m, luc: t + ds.findIndex(([k]) => +k === c.i) * CHO_NHAN });
        return false; }); }
    // dự bị: tới lượt mà vẫn chưa nghe ai nhận (xe rẻ nhất hỏng, hoặc tin bị mất) → tự nhận
    for (const c of S) if (c.nhDuBi && c.nhDuBi.length) c.nhDuBi = c.nhDuBi.filter(({ m, luc }) => {
      if ((c.nhBietGiu || {})[m.id] != null || Object.entries(c.nhLamGi || {}).some(([k, g]) => +k !== c.i && g === (m.goc || m.id))) return false;
      if (t < luc) return true; nhanViec(c, m, `🔨 ${c.ten} chưa nghe ai nhận việc #${m.id} → nhận thay`); return false; });
    // hai xe cùng giữ một việc (vì từng mất sóng nhau) → khi nghe lại nhau, xe GIÁ CAO hơn nhường (bằng giá → nhận sau nhường)
    for (const v of nh.viec) { if (v.xong) continue; const c = this.xe[v.ai]; if (!this.nhSong(c)) continue;
      for (const o of S) { if (o === c || !c.nhLamGi || c.nhLamGi[o.i] !== v.goc || t - (c.nhNghe[o.i] ?? -9) > 1) continue;
        const vo = nh.viec.find(x => !x.xong && x.ai === o.i && x.goc === v.goc); if (!vo) continue;
        const g1 = v.gia, g2 = (c.nhGiaGiu || {})[o.i], khac = g1 != null && g2 != null && g1 !== g2;
        const nhuong = khac ? (g1 > g2 ? v : vo) : v.t > vo.t || (v.t === vo.t && c.i > o.i) ? v : vo, xn = this.xe[nhuong.ai], xg = this.xe[nhuong === v ? o.i : c.i];
        nhuong.xong = true; this.__nhQua = true; try { this.lenhChu(`${xn.ten} dừng`); } catch (e) {} this.__nhQua = false;
        this.nhGhi(`🤝 ${xn.ten} nghe lại ${xg.ten} – thấy cùng làm việc #${v.goc} → ${xn.ten} nhường, đứng chờ việc khác`); break; } }
    // việc đang làm: xong? người giữ việc mất? → đấu giá lại
    for (const v of nh.viec) { if (v.xong) continue; const c = this.xe[v.ai];
      if (t - v.t > 2 && !c.path && this.nhSong(c) && !/đang|đi/.test(c.trangThai || "")) { v.xong = true; this.nhNhan(c, this.nhTao("xong", c.i, { cho: v.id }, true), null); this.nhGhi(`✅ ${c.ten} xong việc #${v.id}`); continue; }
      const ban = S.filter(o => o !== c && o.nhHop.has(v.id) && t - (o.nhNghe[c.i] ?? -9) > MAT_VIEC).sort((a, b) => a.i - b.i)[0];
      if (ban) { v.xong = true;
        this.nhGhi(`⚠ ${ban.ten}: ${MAT_VIEC} s không nghe ${c.ten} (đang giữ việc #${v.id}) → mở đấu giá lại`);
        const m2 = this.nhTao("lenh", ban.i, { txt: v.txt, kieu: "giao", den: [], nguon: "đấu giá lại", goc: v.goc }); this.nhNhan(ban, m2, null); } }
    nh.viec = nh.viec.filter(v => !v.xong || t - v.t < 120);
    // dọn tin cũ
    if (nh.tin.length > 4000) { const giu = t - 40; nh.tin = nh.tin.filter(m => m.t0 > giu); nh.ma = new Map(nh.tin.map(m => [m.id, m])); for (const c of this.xe) for (const [id, tr] of c.nhHop) if (tr < giu) c.nhHop.delete(id); }
    nh.hieu = nh.hieu.filter(h => t - h.t < HOP * 1.6);
  };

  /* ---------- móc vào bộ não ---------- */
  const oDung = P.moRongDung; P.moRongDung = function () { if (oDung) oDung.call(this); this.nhKhoiTao(); };
  const oTick = P.moRongTick; P.moRongTick = function () { if (oTick) oTick.call(this); if (!this.nh) this.nhKhoiTao(); if (this.ngangHang) { if (this.nhTam) { this.songTam = this.nhTam; this.songTuong = this.nhTuong; } this.chuyenTiep = false; this.nhNhomTinh(); this.nhTick(); this.nhKienTick(); } };
  const oBuoc = P.buoc; P.buoc = function () { this.__trongBuoc = true; try { return oBuoc.apply(this, arguments); } finally { this.__trongBuoc = false; } };
  const oChu = P.lenhChu; P.lenhChu = function (txt) { if (this.ngangHang && !this.__nhQua && !this.__trongBuoc) { if (!this.nh) this.nhKhoiTao(); return this.nhVao(txt); } return oChu.call(this, txt); };
  const oThoat = P.thoatTick; P.thoatTick = function (c) {
    if (this.ngangHang && this.nh && this.nh.tapThe && !c.nhHop.has(this.nh.tapThe) && !c.cheTay) { const ct = this.d.ctrl; for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; c.trangThai = "📵 chưa nhận lệnh cả bầy (ngoài sóng)"; return true; }
    return oThoat ? oThoat.call(this, c) : false;
  };

  /* ---------- chia sẻ thông tin (mùi tuần tra, điều phối) chỉ trong cùng "nhóm sóng" xe↔xe, không qua trạm ---------- */
  P.nhNhomTinh = function () { const S = this.xe.filter(c => this.nhSong(c)); for (const c of this.xe) c.nhNhom = null; let k = 0;
    for (const s0 of S) { if (s0.nhNhom != null) continue; s0.nhNhom = ++k; const q = [s0]; while (q.length) { const u = q.shift(); for (const v of S) if (v.nhNhom == null && this.nhNoi(u, v)) { v.nhNhom = k; q.push(v); } } }
    const nhomTo = new Set(); if (this.nh) for (const c of S) if (this.nhNoi(this.nh.dt, c)) nhomTo.add(c.nhNhom); for (const c of this.xe) c.nhVeTo = c.nhNhom != null && nhomTo.has(c.nhNhom); };
  const oLL = P.ttLienLac; P.ttLienLac = function (a, b) { if (this.ngangHang) return a === b || (a.nhNhom != null && a.nhNhom === b.nhNhom); return oLL.call(this, a, b); };
  const oCM = P.cungMang; P.cungMang = function (a, b) { if (this.ngangHang) return a.nhNhom != null && a.nhNhom === b.nhNhom; return oCM.call(this, a, b); };

  /* ---------- SÓNG THỰC TẾ: tầm sóng giảm theo mỗi bức tường (chỉ khi bật ngang hàng) ---------- */
  const catTuong = (ax, ay, bx, by, w) => {      // đoạn AB có cắt hộp tường w (x,y,hx,hy) không
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
    for (const [p, q, lo, hi] of [[ax, dx, w.x - w.hx, w.x + w.hx], [ay, dy, w.y - w.hy, w.y + w.hy]]) {
      if (Math.abs(q) < 1e-9) { if (p < lo || p > hi) return false; continue; }
      let a = (lo - p) / q, b = (hi - p) / q; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false; }
    return t1 > 1e-6 && t0 < 1 - 1e-6;
  };
  P.nhSoTuong = function (a, b) { let n = 0; for (const w of this.obs) if (w.kind === "wall" && w.hx != null && catTuong(a.x, a.y, b.x, b.y, w)) n++; return n; };
  const oLK2 = P.lienKet; P.lienKet = function (a, b) {
    if (!this.ngangHang || !this.nhTam) return oLK2.call(this, a, b);
    if (this.nhieu || (a && a.matSong) || (b && b.matSong)) return false;
    const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 0.05) return true; if (d > this.nhTam) return false;
    return d <= this.nhTam * Math.pow(this.nhSuyHao ?? 0.6, this.nhSoTuong(a, b));
  };

  /* ---------- KIẾN TRINH THÁM: khám phá kiểu kiến, bản đồ riêng từng con, trộn khi cùng nhóm sóng, đi xa thì về tổ báo tin ---------- */
  const oKp = P.kpBatDau; P.kpBatDau = function (opt = {}) {
    if (!this.ngangHang) return oKp.call(this, opt);
    const r = oKp.call(this, Object.assign({}, opt, { kien: true }));
    if (this.kp) { this.kp.song = true; this.kp.nhTo = new Uint8Array(this.kp.N); }   // trộn bản đồ qua sóng – nhưng chỉ trong cùng nhóm (cungMang đã thay)
    this.ghi("🐜 Kiến trinh thám: mỗi con tự toả ra từ tổ, bản đồ RIÊNG; chỉ trộn bản đồ + mùi với con cùng nhóm sóng; đi xa mất sóng → mang tin về tổ.");
    return r;
  };
  P.nhKienTick = function () {
    const K = this.kp, t = this.t; if (!K || K.xong || !this.kpKien || !K.nhTo) return; if (t - (this.nhTKien || -9) < 0.5) return; this.nhTKien = t;
    const N = K.N, To = K.nhTo;
    // tổ nhận bản đồ của mọi con đang nối được về tổ
    for (const c of this.xe) if (c.nhVeTo && c.ban) for (let k = 0; k < N; k++) if (c.ban[k] && !To[k]) To[k] = c.ban[k];
    // mùi: trộn trong cùng nhóm sóng (mỗi cặp tối đa 1 lần / 5 s)
    this.nhGapMui = this.nhGapMui || {};
    for (let i = 0; i < this.xe.length; i++) for (let j = i + 1; j < this.xe.length; j++) { const a = this.xe[i], b = this.xe[j];
      if (a.nhNhom == null || a.nhNhom !== b.nhNhom || !a.muiBiet || !b.muiBiet) continue; const kk = i + "-" + j; if (t - (this.nhGapMui[kk] || -99) < 5) continue; this.nhGapMui[kk] = t;
      const gop = (x, y) => { const S = new Set(x.map(m => m.t + "," + m.ai)); for (const m of y) if (!S.has(m.t + "," + m.ai)) x.push(m); }; gop(a.muiBiet, b.muiBiet); gop(b.muiBiet, a.muiBiet); }
    // trinh thám về tổ báo tin
    for (const c of this.xe) { if (!this.nhSong(c) || !c.ban) continue;
      if (c.nhVeTo) { c.nhTLac = null; if (c.kpT && c.kpT.veTo) { const moi = c.kpT.moi; c.kpT = null; c.path = null; c.nhTVeXong = t; this.ghi(`🐜 ${c.ten} về tới vùng sóng của tổ – trao ${moi} ô bản đồ mới, quay lại trinh thám.`); } continue; }
      if (c.nhTLac == null) c.nhTLac = t;
      if (c.kpT && c.kpT.veTo) { if (t - c.kpT.t0 > 90) { c.kpT = null; c.path = null; } continue; }
      if (t - c.nhTLac < LAC_TO || t - (c.nhTVeXong ?? -99) < NGHI_SAU_VE) continue;
      let moi = 0, biet = 0; for (let k = 0; k < N; k++) { if (c.ban[k] === 1) biet++; if (c.ban[k] && !To[k]) moi++; }
      const NG = Math.max(TIN_MOI, Math.round(TIN_MOI_TL * biet));
      if (moi < NG && !(moi >= NG / 10 && t - c.nhTLac >= 4 * LAC_TO)) continue;   // như ARGoS: nhiều tin mới, hoặc ít nhưng giữ đã lâu
      const to = this.nh.dt; if (this.giao(c, to, "về tổ báo tin")) { c.kpT = { x: to.x, y: to.y, t0: t, kiemTra: true, veTo: true, moi }; c.trangThai = "🐜 mang tin về tổ";
        this.ghi(`🐜 ${c.ten} mất sóng với tổ ${Math.round(t - c.nhTLac)} s, đang giữ ${moi} ô bản đồ tổ chưa biết → quay về tổ báo tin.`); }
    }
  };

  /* ---------- TỔ (kiến): trong chế độ ngang hàng, "trạm" đổi thành "tổ" = điểm cạnh điện thoại ---------- */
  P.nhDatTo = function (p) {           // đặt tổ ở ô trống gần p nhất (không đè đồ đạc)
    if (!this.nhDockGoc) this.nhDockGoc = { x: this.dock.x, y: this.dock.y };
    const g = this.grid; let q = { x: p.x, y: p.y };
    if (g) { let bd = 1e9; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const k = j * g.nx + i; if (g.occ[k] || g.near[k]) continue; const x = g.x0 + (i + .5) * g.cs, y = g.y0 + (j + .5) * g.cs, d = (x - p.x) ** 2 + (y - p.y) ** 2; if (d < bd) { bd = d; q = { x, y }; } } }
    this.dock.x = q.x; this.dock.y = q.y; if (this.nh) this.nh.dt = { x: q.x, y: q.y };
  };
  P.nhTraTram = function () { if (this.nhDockGoc) { this.dock.x = this.nhDockGoc.x; this.dock.y = this.nhDockGoc.y; this.nhDockGoc = null; } };
  const oGhi = P.ghi; P.ghi = function (s) { if (this.ngangHang) s = String(s).replace(/trạm sạc/g, "tổ").replace(/Trạm/g, "Tổ").replace(/trạm/g, "tổ"); return oGhi.call(this, s); };
  const oChu2 = P.lenhChu; P.lenhChu = function (txt) { return oChu2.call(this, String(txt).replace(/\b(về|ve)\s+(tổ|to|ổ)\b/gi, "về trạm")); };

  /* ---------- vẽ 2D ---------- */
  root.NgangHang = {
    ve(g, hn, X, Y, S, dpr) {
      if (!hn.ngangHang || !hn.nh) return; const nh = hn.nh, t = hn.t, A = hn.xe.filter(c => hn.nhSong(c));
      g.save(); g.lineWidth = 2 * dpr;
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (hn.nhNoi(A[i], A[j])) { g.strokeStyle = "rgba(26,127,55,.55)"; g.beginPath(); g.moveTo(X(A[i].x), Y(A[i].y)); g.lineTo(X(A[j].x), Y(A[j].y)); g.stroke(); }
      for (const c of A) if (hn.nhNoi(nh.dt, c)) { g.strokeStyle = "rgba(31,95,214,.5)"; g.setLineDash([4 * dpr, 4 * dpr]); g.beginPath(); g.moveTo(X(nh.dt.x), Y(nh.dt.y)); g.lineTo(X(c.x), Y(c.y)); g.stroke(); g.setLineDash([]); }
      if (hn.songTam < 18) { g.strokeStyle = "rgba(26,127,55,.12)"; g.lineWidth = dpr; for (const c of A) { g.beginPath(); g.arc(X(c.x), Y(c.y), S * hn.songTam, 0, 7); g.stroke(); } }
      for (const h of nh.hieu) { const k = Math.min(h.mat ? 0.5 : 1, (t - h.t) / HOP), x = h.a.x + (h.b.x - h.a.x) * k, y = h.a.y + (h.b.y - h.a.y) * k;
        if (h.mat) { const r = 6 * dpr; g.strokeStyle = "#fff"; g.lineWidth = 5 * dpr; for (let q = 0; q < 2; q++) { g.beginPath(); g.moveTo(X(x) - r, Y(y) - r); g.lineTo(X(x) + r, Y(y) + r); g.moveTo(X(x) + r, Y(y) - r); g.lineTo(X(x) - r, Y(y) + r); g.stroke(); g.strokeStyle = "#C0392B"; g.lineWidth = 2.5 * dpr; } continue; }
        g.fillStyle = h.loai === "lenh" ? "#C0392B" : h.loai === "bao" ? "#1A7F37" : "#E08A00"; g.beginPath(); g.arc(X(x), Y(y), 5 * dpr, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.5 * dpr; g.stroke(); }
      g.font = `${16 * dpr}px system-ui`; g.textAlign = "center"; g.fillText("📱", X(nh.dt.x) + 12 * dpr, Y(nh.dt.y) - 8 * dpr); g.font = `700 ${11 * dpr}px system-ui`; g.fillStyle = "#7A4B00"; g.fillText("🐜 TỔ", X(nh.dt.x), Y(nh.dt.y) + 22 * dpr);
      g.font = `600 ${9.5 * dpr}px system-ui`;
      for (const c of hn.xe) { const biet = hn.xe.filter(o => o !== c && t - (c.nhNghe[o.i] ?? -9) < MAT).map(o => o.ten.slice(1)).join(","), s = hn.nhSong(c) ? `nghe: ${biet || "–"}${c.nhVeTo ? "" : " · lạc tổ"}` : "tắt";
        const w = g.measureText(s).width + 8 * dpr; g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(X(c.x) - w / 2, Y(c.y) + 10 * dpr, w, 13 * dpr); g.fillStyle = biet ? "#1A5E35" : "#B03A2E"; g.fillText(s, X(c.x), Y(c.y) + 20 * dpr); }
      g.restore();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
