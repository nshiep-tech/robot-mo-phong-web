/* honhat-cho-dung.js – XẾP HÀNG KHI THIẾU CHỖ ĐỨNG quanh đích
   NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   Vấn đề (kiểm thử Kaggle 12/12/2026): quanh vật chỉ có 3 chỗ trống (nha3, Bồn rửa) mà có 4 xe → xe thừa không được giao việc,
   đứng "chờ lệnh" và nhiệm vụ không bao giờ báo xong, không ai được thông báo.
   Cách làm: xe thừa đi tới điểm chờ cách đích ~3–5 m (không cản các xe vào chỗ) và ghi rõ vào nhật ký. Nếu xe giữ chỗ hỏng/mất liên lạc
   thì xe đang chờ vào thay. Nhiệm vụ báo xong khi mọi xe đã vào chỗ hoặc xếp hàng. Tắt: hn.choDungBat = false. */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null); if (!HN) return;
  const P = HN.prototype; P.choDungBat = true;
  const oDG = P.dauGia;
  P.dauGia = function (dich) {
    for (const c of this.xe) { c.hangCho = null; c.slotCho = false; }
    const xe = this.xe.filter(c => !this.coLoi(c) && !this.matTich(c));
    if (!this.choDungBat || !dich.length || dich.length >= xe.length) return oDG.call(this, dich);
    const dat = new Set(), og = this.giao;
    this.giao = function (c, p, ly) { dat.add(c); return og.call(this, c, p, ly); };      // ghi nhận xe nào được giao chỗ
    try { oDG.call(this, dich); } finally { delete this.giao; }
    for (const c of dat) c.slotCho = true;
    const thua = xe.filter(c => !dat.has(c)); if (!thua.length) return;
    const g = this.grid, tam = dich[0], dung = dich.slice(), kq = [];
    for (const c of thua) {
      let best = null;
      for (let r = 3.0; r <= 5.0 && !best; r += 0.5) for (let a = 0; a < 2 * Math.PI; a += Math.PI / 6) {
        const q = { x: tam.x + r * Math.cos(a), y: tam.y + r * Math.sin(a) }, k = this.GRID.cellOf(g, q.x, q.y);
        if (k < 0 || g.occ[k] || g.near[k] || dung.some(o => Math.hypot(o.x - q.x, o.y - q.y) < 0.9)) continue;
        const gia = this.giaXe(c, q); if (gia < 1e3 && (!best || gia < best.gia)) best = { q, gia, r }; }
      const cho = best ? best.q : c.nha;
      if (this.giao(c, cho, best ? "xếp hàng chờ chỗ" : "chờ ở trạm")) { c.hangCho = { wait: c.dich }; dung.push(cho); kq.push(`${c.ten}${best ? "" : " (về trạm)"}`); }
    }
    this.ghi(`⏳ Quanh đích chỉ có ${dich.length} chỗ cho ${xe.length} xe: ${kq.join(", ") || thua.map(c => c.ten).join(", ")} xếp hàng chờ gần đó; xe giữ chỗ hỏng hoặc mất liên lạc thì xe chờ vào thay.`);
  };
  const oMR = P.moRongTick;
  P.moRongTick = function () {
    if (oMR) oMR.apply(this, arguments);
    if (!this.choDungBat) return;
    for (const q of this.xe) { const H = q.hangCho; if (!H) continue;
      if (q.dich !== H.wait) { q.hangCho = null; continue; }                // đã được giao việc khác (vd. điều phối giao lại)
      if (q.path || this.coLoi(q) || this.matTich(q)) continue;
      const h = this.xe.find(o => o.slotCho && !o.daNhuong && o.dich && (this.coLoi(o) || this.matTich(o))); if (!h) continue;
      h.daNhuong = true; q.hangCho = null; this.ghi(`🔁 ${h.ten} giữ chỗ nhưng gặp sự cố → ${q.ten} đang xếp hàng vào thay.`); this.giao(q, h.dich, "vào thay " + h.ten); }
  };
})(typeof window !== "undefined" ? window : globalThis);
