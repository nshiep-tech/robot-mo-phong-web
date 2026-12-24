/* honhat-tram-chuyen.js – GIỮ ĐƯỜNG SÓNG: xe tự đứng làm trạm chuyển tin khi bầy kiến khám phá đi xa (bật/tắt: hn.nhGiuSong).
   NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên. Xe thật: xe4wd/pi/tram_chuyen.py (chưa đo được cường độ sóng nên chỉ cử trạm SAU khi mất; web cử cả lúc sắp hết sóng).
   • Xin: xe đang ra biên thấy đường sóng về tổ YẾU (biên dự trữ < YEU) → xin 1 trạm đúng chỗ mình đang đứng (chỗ đó còn sóng).
     Mất hẳn (qua tường) ≥ MAT_S giây → xe còn lại trong vùng tổ tự mở đấu giá cho chỗ nghe thấy nó lần cuối.
   • Chọn: đấu giá như mọi việc – đường tới chỗ đứng + pin (pin ÍT được ưu tiên vì đứng yên tốn ít) ; pin < PIN_MIN không nhận.
   • Luôn chừa ít nhất 2 xe đi dò. Việc dò của xe làm trạm trả lại cho bầy (biên vẫn còn trên bản đồ, xe khác tự chọn).
   • Thả trạm: xe kia tự nối được về tổ không cần trạm, hết việc, đang về, im quá lâu; trạm yếu pin; hoặc quá HAN giây.
   Tắt = cách cũ: xe đi xa mất sóng rồi tự quay về tổ báo tin (honhat-ngang-hang.js). */
(function (root) {
  "use strict";
  const HN = root.HopNhat; if (!HN || !HN.prototype.nhKienTick || HN.prototype.nhTramTick) return;
  const P = HN.prototype, TS = { yeu: 0.25, toiDa: 9 }, MAT_S = 3, CHO_GIA = 1.2, PIN_MIN = 30, HAN = 90, NGHI = 15, IM = 25;

  /* chất lượng 1 chặng: 1 = sát nhau, 0 = hết tầm (tầm đã trừ suy hao tường) */
  P.nhChat = function (a, b) {
    if (!this.lienKet(a, b)) return 0; const d = Math.hypot(a.x - b.x, a.y - b.y);
    return Math.max(0, 1 - d / (this.nhTam * Math.pow(this.nhSuyHao ?? 0.6, this.nhSoTuong(a, b)))); };
  /* đường sóng tốt nhất từ mỗi xe về tổ (chặng yếu nhất trên đường); bo = xe không được dùng làm chặng giữa */
  P.nhDuongSong = function (bo) {
    const S = this.xe.filter(c => this.nhSong(c) && c !== bo), Q = new Map(S.map(c => [c, this.nhChat(c, this.nh.dt)])), con = new Set(S);
    while (con.size) { let u = null; for (const c of con) if (!u || Q.get(c) > Q.get(u)) u = c; con.delete(u); const q = Q.get(u); if (q <= 0) break;
      for (const v of con) { const w = Math.min(q, this.nhChat(u, v)); if (w > Q.get(v)) Q.set(v, w); } }
    return Q; };
  P.nhThaTram = function (r, ly) { r.nhTram = null; r.kpT = null; r.path = null; r.trangThai = "khám phá"; this.nhGhi(`📡 ${r.ten} thôi làm trạm chuyển tin (${ly}) → đi dò tiếp.`); };

  P.nhTramTick = function () {
    const K = this.kp, t = this.t, chay = this.ngangHang && this.nhGiuSong !== false && this.nhTam && K && !K.xong && this.kpKien;
    if (!chay) { for (const r of this.xe) if (r.nhTram) this.nhThaTram(r, K && K.xong ? "xong nhiệm vụ" : "đã tắt giữ sóng"); this.nhXin = null; return; }
    if (t - (this.nhTTram ?? -9) < 0.5) return; this.nhTTram = t;
    const Q = this.nhDuongSong(); this.nhXin = this.nhXin || [];
    // 1. thả trạm không còn cần
    for (const r of this.xe) { const T = r.nhTram; if (!T) continue; const c = this.xe[T.cho];
      if (r.kpT !== T.viec) { r.nhTram = null; continue; }                                  // đã bị giao việc khác (người ra lệnh, thoát kẹt…)
      if (Q.get(c) > 0) T.tNghe = t;
      const ly = !this.nhSong(r) ? "xe hỏng" : (r.pin ?? 100) < PIN_MIN ? "pin yếu" : t - T.t0 > HAN ? "hết hạn" : c.kpNo > 0 ? `${c.ten} hết việc ở xa` : c.kpT && c.kpT.veTo ? `${c.ten} đang về tổ`
        : t - T.tNghe > IM ? `không nghe ${c.ten} quá lâu` : null;
      if (ly) { this.nhThaTram(r, ly); continue; }
      T.du = (this.nhDuongSong(r).get(c) || 0) > TS.yeu ? (T.du ?? t) : null; if (T.du != null && t - T.du > 4) this.nhThaTram(r, `${c.ten} tự nối được về tổ`); }
    // 2. xin trạm
    for (const c of this.xe) { const q = Q.get(c) || 0; if (!this.nhSong(c)) continue;
      if (q > 0) { c.nhCuoi = { x: c.x, y: c.y }; c.nhTMat = null; } else c.nhTMat = c.nhTMat ?? t;
      if (c.nhTram || !c.path || !c.kpT || c.kpT.kiemTra || !c.nhCuoi || t - (c.nhTXin ?? -99) < NGHI || this.nhXin.some(x => x.c === c) || this.xe.some(r => r.nhTram && r.nhTram.cho === c.i)) continue;
      const mat = q <= 0; if (mat ? t - c.nhTMat < MAT_S : q >= TS.yeu) continue;
      c.nhTXin = t; this.nhXin.push({ c, p: { ...c.nhCuoi }, t, mat }); }
    // 3. chốt đấu giá (chỉ xe đang nối được với tổ nghe thấy lời xin)
    this.nhXin = this.nhXin.filter(x => { if (t - x.t < CHO_GIA) return true;
      const doXe = this.xe.filter(o => this.nhSong(o) && !o.nhTram); if (doXe.length <= 2 || this.xe.length - doXe.length >= TS.toiDa) return false;
      const ds = doXe.filter(o => o !== x.c && (Q.get(o) || 0) > 0 && (o.pin ?? 100) >= PIN_MIN && !o.pinMode && !(o.kpT && o.kpT.kiemTra))
        .map(o => ({ o, gia: Math.hypot(o.x - x.p.x, o.y - x.p.y) + (o.pin ?? 100) * 0.02 })).sort((a, b) => a.gia - b.gia || a.o.i - b.o.i);
      for (const { o, gia } of ds) if (this.giao(o, x.p, "làm trạm chuyển tin")) {
        o.kpT = { x: x.p.x, y: x.p.y, t0: t, kiemTra: true }; o.nhTram = { cho: x.c.i, viec: o.kpT, t0: t, tNghe: t }; o.trangThai = "📡 làm trạm chuyển tin"; this.nhSoTram = (this.nhSoTram || 0) + 1;
        this.nhGhi(`📡 ${x.c.ten} ${x.mat ? "mất sóng với tổ" : "sắp hết sóng"} → ${o.ten} thắng đấu giá (${gia.toFixed(1).replace(".", ",")}), ra đứng làm trạm chuyển tin.`); break; }
      return false; });
  };
  P.nhTsTram = TS;
  const oTick = P.moRongTick; P.moRongTick = function () { oTick.call(this); this.nhTramTick(); };
})(typeof window !== "undefined" ? window : globalThis);
