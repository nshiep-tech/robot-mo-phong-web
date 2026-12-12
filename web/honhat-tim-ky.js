/* honhat-tim-ky.js – "TÌM KỸ" khi khám phá tìm đồ vật chưa biết chỗ
   NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   Vấn đề (kiểm thử Kaggle 12/12/2026): bầy dừng khi BẢN ĐỒ lidar đủ, trong khi camera chỉ nhìn cung ±31°, tầm 3 m
   → 5/12 lần báo "phủ 100 %" mà chưa thấy vật (có lần xe qua cách vật 0,8 m).
   Cách làm: khi bản đồ đủ mà chưa chốt được vật, KHÔNG kết thúc; chia các điểm quét cách nhau ~2 m trên phần bản đồ đã biết là trống,
   mỗi xe đi tới điểm gần nhất rồi quay 360° (camera quét hết vòng 3 m). Có xe báo thấy → 2 xe khác tới nhìn lần 2 để chốt.
   Hết điểm (hoặc quá 300 s) mà vẫn không thấy → mới kết luận "chưa tìm thấy". Tắt: hn.tinKyBat = false. Chỉ tác động khi đang TÌM một đồ vật cụ thể. */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null); if (!HN) return;
  const P = HN.prototype, GIOI_HAN = 300, KHOANG = 2.0; P.tinKyBat = true;

  P.kpChanKetThuc = function (K) {                                       // móc trong honhat.js: true = chưa cho kết thúc khám phá
    if (!this.tinKyBat || !K.tim || !this.quetXe || !this.chung) return false;
    if (K.ky) return !K.ky.xong;
    const g = this.grid, pts = [];
    for (let k = 0; k < K.N; k++) { if (this.chung[k] !== 1 || g.occ[k]) continue; const p = this.GRID.ctr(g, k);
      if (!pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < KHOANG)) pts.push({ x: p.x, y: p.y, xong: false, ai: null }); }
    if (!pts.length) return false;
    const o = this.sc.obstacles.find(q => q.id === K.tim);
    K.ky = { t0: this.t, pts, xn: null, xong: false };
    this.ghi(`🔎 Tìm kỹ: bản đồ đã đủ nhưng chưa chốt được ${o ? o.label : "đồ vật"} (camera chỉ nhìn ±31°, 3 m) → quét 360° tại ${pts.length} điểm cách nhau ~${KHOANG} m.`);
    return true;
  };
  const oTick = P.kpTick;
  P.kpTick = function () { const K = this.kp; if (K && !K.xong && K.ky && !K.ky.xong) this.timKyTick(); return oTick.call(this); };

  P.timKyTick = function () {
    const K = this.kp, Y = K.ky, t = this.t, o = this.sc.obstacles.find(q => q.id === K.tim), xe = this.xe;
    const ket = (lyDo) => { Y.xong = true; for (const c of xe) if (c.kpT && c.kpT.ky) { c.kpT = null; c.path = null; c.quet = null; }
      this.ghi(`🔎 Tìm kỹ xong sau ${(t - Y.t0).toFixed(0)} s (${lyDo}): quét ${Y.pts.filter(q => q.xong).length}/${Y.pts.length} điểm.`); };
    if (t - Y.t0 > GIOI_HAN) return ket("quá " + GIOI_HAN + " s");
    if (Y.xn && t - Y.xn > 40) { Y.xn = null; K.tin = []; this.ghi("🔎 Chưa chốt được sau 40 s – bỏ tin, quét tiếp."); }
    // 1) có xe thấy vật → 2 xe khác tới nhìn lần 2
    if (K.tin.length && !Y.xn && o) { Y.xn = t; const da = new Set(K.tin.map(x => x.ai));
      const ds = xe.filter(c => !this.coLoi(c) && !da.has(c.ten)).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, 2);
      for (const c of ds) { if (c.kpT && c.kpT.pt) c.kpT.pt.ai = null; c.quet = null;
        const dich = o.approach || { x: o.x, y: o.y }; if (this.giao(c, dich, "xác nhận vật")) { c.kpT = { x: dich.x, y: dich.y, t0: t, kiemTra: true, ky: true }; c.trangThai = "tới nhìn lần 2"; } }
      this.ghi(`🔎 ${[...da].join(", ")} báo thấy ${o.label} → ${ds.map(c => c.ten).join(", ") || "(không còn xe rảnh)"} tới nhìn lần 2.`); }
    // 2) tiến trình từng xe: tới nơi → quay 360° → xong thì nhận điểm tiếp
    for (const c of xe) {
      if (this.coLoi(c) && !c.path) continue;
      const T = c.kpT;
      if (T && !T.ky) continue;                                           // việc khác (kiểm tra tin báo nhầm...) – không đụng
      if (T) { if (c.quet) continue;
        const d = Math.hypot(c.x - T.x, c.y - T.y), toi = d < 0.6 || (!c.path && t - T.t0 > 3);
        if (toi && !T.quetDa) { T.quetDa = true; this.quetXe([c]); continue; }
        if (T.quetDa || t - T.t0 > 45) { if (T.pt) T.pt.xong = true; c.kpT = null; c.path = null; } else continue; }
      if (c.quet) continue;
      let b = null, bd = 1e9; for (const q of Y.pts) { if (q.xong || q.ai) continue; const d = Math.hypot(q.x - c.x, q.y - c.y); if (d < bd) { bd = d; b = q; } }
      if (!b) continue;
      if (this.giao(c, b, "tìm kỹ")) { b.ai = c.ten; c.kpT = { x: b.x, y: b.y, t0: t, kiemTra: true, ky: true, pt: b }; c.trangThai = "tìm kỹ: tới điểm quét"; } else b.xong = true;
    }
    // 3) hết điểm và không xe nào còn việc
    if (!Y.xn && Y.pts.every(q => q.xong) && !xe.some(c => c.kpT && c.kpT.ky)) ket("đã quét hết");
  };
})(typeof window !== "undefined" ? window : globalThis);
