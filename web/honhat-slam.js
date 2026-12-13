/* honhat-slam.js – MÔ HÌNH ĐỊNH VỊ THẬT: trôi vị trí và SLAM đóng vòng (module riêng, bật/tắt). – NGUYỄN SỸ HIỆP, ICTU
   Mô phỏng vốn "biết" vị trí thật của xe → bản đồ luôn đẹp. Ngoài đời xe chỉ ƯỚC LƯỢNG vị trí, sai số cộng dồn.
   4 chế độ (hn.dvCheDo):
     "ly_tuong"  – như trước: xe biết đúng vị trí (mặc định, không đổi hành vi cũ)
     "odo"       – chỉ encoder + IMU: lệch tỉ lệ bánh, lệch con quay → trôi nhanh, không ai sửa
     "lidar"     – như xe thật hiện nay (pi/dinh_vi.py): khớp lidar kéo vị trí về dần, nhưng không đóng vòng
     "slam"      – slam_toolbox: khớp lidar + ĐÓNG VÒNG (quay lại chỗ cũ → nhận ra → xoá sai số cộng dồn)
   Bản đồ riêng của từng xe (khám phá) được vẽ bằng VỊ TRÍ ƯỚC LƯỢNG → trôi thì tường bị nhân đôi, phòng méo.
   Đây là mô hình hoá để thấy tác dụng; số liệu sai số dựa trên cỡ thường gặp của encoder/IMU giá rẻ. */
(function (root) {
  "use strict";
  const HN = root.HopNhat; if (!HN || HN.prototype.__slam) return;
  const P = HN.prototype; P.__slam = true;
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261213);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const goc = a => Math.atan2(Math.sin(a), Math.cos(a));

  P.dvKhoiTao = function (c) {
    c.dv = { x: c.x, y: c.y, yaw: c.yaw, px: c.x, py: c.y, pyaw: c.yaw,
      tiLe: 1 + 0.03 * gauss(),            // lệch tỉ lệ bánh ~3 % (lốp mòn, trượt)
      lechQuay: 0.02 * gauss(),            // lệch hệ số quay ~2 %
      troiGyro: 0.004 * gauss(),           // trôi con quay ~0,2°/s
      nut: [], tNut: -9, soDong: 0, saiMax: 0 };
  };
  P.dvSai = function (c) { return c.dv ? Math.hypot(c.dv.x - c.x, c.dv.y - c.y) : 0; };

  P.dvTick = function (dt) {
    const md = this.dvCheDo || "ly_tuong";
    for (const c of this.xe) {
      if (!c.dv) this.dvKhoiTao(c);
      const D = c.dv;
      if (md === "ly_tuong") { D.x = c.x; D.y = c.y; D.yaw = c.yaw; D.px = c.x; D.py = c.y; D.pyaw = c.yaw; continue; }
      // odometry: lấy chuyển động thật trong khung xe, cộng sai số rồi tích phân vào vị trí ước lượng
      const dx = c.x - D.px, dy = c.y - D.py, dth = goc(c.yaw - D.pyaw); D.px = c.x; D.py = c.y; D.pyaw = c.yaw;
      const tien = dx * Math.cos(c.yaw) + dy * Math.sin(c.yaw), ngang = -dx * Math.sin(c.yaw) + dy * Math.cos(c.yaw);
      const t2 = tien * D.tiLe, q = dth * (1 + D.lechQuay) + D.troiGyro * dt * (Math.abs(tien) > 1e-4 || Math.abs(dth) > 1e-4 ? 1 : 0.3);
      D.yaw = goc(D.yaw + q); D.x += t2 * Math.cos(D.yaw) - ngang * Math.sin(D.yaw); D.y += t2 * Math.sin(D.yaw) + ngang * Math.cos(D.yaw);
      if (md === "lidar" || md === "slam") {
        // khớp lidar với bản đồ: kéo dần về (chỉ sửa được phần sai ngắn hạn, phần đã cộng dồn vẫn còn một ít)
        const k = md === "slam" ? 0.10 : 0.03;          // mỗi giây kéo về 10 % (SLAM) / 3 % (khớp với bản đồ của chính mình – vốn đã méo)
        D.x += (c.x - D.x) * k * dt; D.y += (c.y - D.y) * k * dt; D.yaw = goc(D.yaw + goc(c.yaw - D.yaw) * k * dt);
      }
      if (md === "slam") {
        // đóng vòng: lưu "nút" hành trình mỗi 1 m; quay lại gần nút cũ (>25 s trước) → nhận ra chỗ cũ → xoá sai số
        const n = D.nut[D.nut.length - 1];
        if (!n || Math.hypot(c.x - n.x, c.y - n.y) > 1.0) D.nut.push({ x: c.x, y: c.y, t: this.t });
        if (this.t - D.tNut > 3) for (const m of D.nut) if (this.t - m.t > 25 && Math.hypot(c.x - m.x, c.y - m.y) < 0.6) {
          const sai = this.dvSai(c); D.tNut = this.t;
          if (sai > 0.05) { D.x = c.x + 0.01 * gauss(); D.y = c.y + 0.01 * gauss(); D.yaw = c.yaw; D.soDong++;
            this.ghi(`🔁 ${c.ten} ĐÓNG VÒNG: nhận ra chỗ đã qua lúc ${m.t.toFixed(0)} s → sửa sai số ${(sai * 100).toFixed(0)} cm.`); }
          break; }
        if (D.nut.length > 400) D.nut.splice(0, 100);
      }
      D.saiMax = Math.max(D.saiMax, this.dvSai(c));
    }
  };
  // bản đồ riêng (khám phá) vẽ theo VỊ TRÍ ƯỚC LƯỢNG
  const oQuet = P.kpQuet;
  P.kpQuet = function (c) {
    if (!c.dv || (this.dvCheDo || "ly_tuong") === "ly_tuong") return oQuet.call(this, c);
    const x = c.x, y = c.y, yaw = c.yaw;
    // tia lidar vẫn bắn từ chỗ THẬT (thế giới thật), nhưng ghi vào bản đồ theo chỗ xe TƯỞNG mình đứng:
    // dời các vật cản đi đúng bằng độ lệch → tương đương quét từ vị trí ước lượng
    const D = c.dv, dth = goc(D.yaw - yaw), co = Math.cos(dth), si = Math.sin(dth), obs0 = this.obs;
    this.obs = obs0.map(o => { const rx = o.x - x, ry = o.y - y, nx = D.x + rx * co - ry * si, ny = D.y + rx * si + ry * co;
      if (o.kind === "cyl") return Object.assign({}, o, { x: nx, y: ny });
      const quay = Math.abs(si) > 0.38;                // xoay > ~22° thì đổi trục hộp (gần đúng)
      return Object.assign({}, o, { x: nx, y: ny, hx: quay ? o.hy : o.hx, hy: quay ? o.hx : o.hy }); });
    c.x = D.x; c.y = D.y; c.yaw = D.yaw;
    try { return oQuet.call(this, c); } finally { c.x = x; c.y = y; c.yaw = yaw; this.obs = obs0; }
  };
  const oTick = P.moRongTick;
  P.moRongTick = function () { if (oTick) oTick.call(this); const dt = this.t - (this.__dvT ?? this.t); this.__dvT = this.t; if (dt > 0 && dt < 1) this.dvTick(dt); };

  root.SlamVe = {
    ve(g, hn, X, Y, S, dpr) {
      if (!hn.dvCheDo || hn.dvCheDo === "ly_tuong") return;
      g.save(); g.font = `600 ${10 * dpr}px system-ui`; g.textAlign = "center";
      for (const c of hn.xe) { const D = c.dv; if (!D) continue; const sai = hn.dvSai(c);
        g.strokeStyle = c.mau; g.globalAlpha = 0.9; g.setLineDash([3 * dpr, 3 * dpr]); g.lineWidth = 1.5 * dpr;
        g.beginPath(); g.arc(X(D.x), Y(D.y), Math.max(5 * dpr, 0.12 * S), 0, 7); g.stroke();
        g.beginPath(); g.moveTo(X(c.x), Y(c.y)); g.lineTo(X(D.x), Y(D.y)); g.stroke(); g.setLineDash([]);
        g.fillStyle = sai > 0.3 ? "#B03A2E" : sai > 0.1 ? "#A35D00" : "#1F6B3A"; g.fillText(`sai ${(sai * 100).toFixed(0)} cm`, X(D.x), Y(D.y) - 12 * dpr); }
      g.restore();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
