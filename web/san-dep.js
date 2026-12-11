/* SÂN ĐẸP – vẽ nền sân 2D (lớp tĩnh, lưu đệm) và trang trí cảnh 3D cho bản Hợp nhất
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   • Sàn có hoa văn theo loại phòng (gỗ, gạch, thảm, lưới lab, cỏ), tường có bóng, đồ đạc bo góc có bóng đổ và màu theo loại,
     tên phòng dạng nhãn, chữ “ROBOT LINK” in ở chỗ trống của phòng rộng nhất, tên sân ở góc.
   • Lớp tĩnh 2D chỉ vẽ lại khi đổi sân/đổi cỡ/đổi đồ đạc → nhẹ hơn vẽ lại mọi khung hình (máy cũ chạy được).
   • 3D: sàn dán hoa văn, tường sáng có viền, bóng đổ mềm (tắt với sân rất lớn), chữ trên sàn, sương nhẹ tạo chiều sâu.
   • Mùi kiến (cảnh giới): ô vừa có xe quét → cam đậm, nhạt dần theo thời gian (hằng số = chu kỳ cảnh giới). */
(function (root) {
  "use strict";
  const CHU = "ROBOT LINK";
  function choChu(hn, H) {           // chỗ in chữ: phòng rộng nhất, vị trí ít đè lên đồ đạc nhất
    const R = Object.values(H.ROOMS).sort((a, b) => (b.rect[1] - b.rect[0]) * (b.rect[3] - b.rect[2]) - (a.rect[1] - a.rect[0]) * (a.rect[3] - a.rect[2]))[0];
    const [a, b, c, d] = R.rect, w = Math.min((b - a) * 0.62, 7), h = w / 6.5, do_ = hn.obs.filter(q => q.kind !== "wall").concat(hn.xe.map(c => ({ x: c.nha.x, y: c.nha.y, hx: 0.6, hy: 0.6 })), hn.dock ? [{ x: hn.dock.x, y: hn.dock.y, hx: 0.6, hy: 0.6 }] : []);
    let best = null; for (const fy of [0.5, 0.3, 0.7, 0.2, 0.8]) for (const fx of [0.5, 0.4, 0.6]) { const x = a + (b - a) * fx, y = c + (d - c) * fy;
      let de = 0; for (const q of do_) { const ex = q.kind === "cyl" ? q.r : q.hx, ey = q.kind === "cyl" ? q.r : q.hy; de += Math.max(0, Math.min(x + w / 2, q.x + ex) - Math.max(x - w / 2, q.x - ex)) * Math.max(0, Math.min(y + h / 2, q.y + ey) - Math.max(y - h / 2, q.y - ey)); }
      if (!best || de < best.de - 1e-6) best = { x, y, w, h, de }; }
    return best;
  }
  /* ---------- hoa văn sàn (ô 1 m × 1 m) ---------- */
  const cacheHV = {};
  function hoaVan(kind, px = 128) {
    const k = kind + px; if (cacheHV[k]) return cacheHV[k];
    const c = document.createElement("canvas"); c.width = c.height = px; const g = c.getContext("2d"), u = px;
    const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7 + kind.length * 131);
    if (kind === "wood") { const hang = 5, h = u / hang; for (let i = 0; i < hang; i++) { const lech = (i % 2) * u * 0.45;
        for (let x = -u; x < u * 2; x += u * 0.9) { const t = 236 - Math.floor(rnd() * 14); g.fillStyle = `rgb(${t},${t - 18},${t - 42})`; g.fillRect(x + lech, i * h, u * 0.9, h);
          g.strokeStyle = "rgba(150,110,70,.18)"; g.lineWidth = 1; for (let k2 = 0; k2 < 3; k2++) { g.beginPath(); const yy = i * h + h * (0.25 + 0.25 * k2) + rnd() * 2; g.moveTo(x + lech, yy); g.bezierCurveTo(x + lech + u * 0.3, yy - 2, x + lech + u * 0.6, yy + 2, x + lech + u * 0.9, yy); g.stroke(); }
          g.strokeStyle = "rgba(120,85,50,.35)"; g.strokeRect(x + lech + 0.5, i * h + 0.5, u * 0.9 - 1, h - 1); } } }
    else if (kind === "tile") { g.fillStyle = "#EEF2F6"; g.fillRect(0, 0, u, u); const n = 3, s = u / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = 242 + Math.floor(rnd() * 8); g.fillStyle = `rgb(${t - 4},${t},${t + 4 > 255 ? 255 : t + 4})`; g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2); }
      g.strokeStyle = "rgba(160,172,190,.55)"; g.lineWidth = 1.2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, u); g.moveTo(0, i * s); g.lineTo(u, i * s); g.stroke(); } }
    else if (kind === "carpet") { g.fillStyle = "#ECE8F2"; g.fillRect(0, 0, u, u); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${120 + rnd() * 60},${110 + rnd() * 50},${150 + rnd() * 60},.10)`; g.fillRect(rnd() * u, rnd() * u, 1.5, 1.5); }
      g.strokeStyle = "rgba(140,120,170,.12)"; g.lineWidth = 2; for (let x = -u; x < 2 * u; x += u / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + u, u); g.stroke(); } }
    else if (kind === "grid") { g.fillStyle = "#EEF1F5"; g.fillRect(0, 0, u, u); g.strokeStyle = "rgba(90,110,140,.18)"; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { const p = i * u / 4; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, u); g.moveTo(0, p); g.lineTo(u, p); g.stroke(); }
      g.strokeStyle = "rgba(90,110,140,.35)"; g.lineWidth = 1.6; g.strokeRect(0, 0, u, u); g.fillStyle = "rgba(220,170,40,.5)"; g.fillRect(u / 2 - 3, u / 2 - 0.7, 6, 1.4); g.fillRect(u / 2 - 0.7, u / 2 - 3, 1.4, 6); }
    else if (kind === "grass") { g.fillStyle = "#DDEBD3"; g.fillRect(0, 0, u, u); for (let i = 0; i < 700; i++) { g.strokeStyle = `rgba(${70 + rnd() * 40},${130 + rnd() * 50},${60 + rnd() * 30},.35)`; const x = rnd() * u, y = rnd() * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 2 - 1, y - 3); g.stroke(); } }
    else { g.fillStyle = "#EDEFF2"; g.fillRect(0, 0, u, u); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(120,128,140,${0.05 + rnd() * 0.06})`; g.fillRect(rnd() * u, rnd() * u, 2, 2); } }
    return (cacheHV[k] = c);
  }
  /* ---------- màu đồ đạc theo loại ---------- */
  const MAU = { sofa: "#9DB8D6", armchair: "#A9C2DE", bed: "#CDBDE6", fridge: "#E4E9EF", tv: "#4A5568", coffee: "#C9A47E", dining: "#C69C6D", chair: "#D8B48A", desk: "#C9A47E",
    shelf: "#B08968", wardrobe: "#A88B66", sink: "#CFE4F0", stove: "#9EA8B4", plant: "#7DB77B", rug: "#D9DEE8", generic: "#CEC1AA", bath: "#D3E7F2", toilet: "#EEF3F7" };
  const mauDo = o => MAU[o.model] || (o.kind === "cyl" ? "#B9C7B0" : "#CEC1AA");
  const toi = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  const bo = (g, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  /* ---------- lớp tĩnh 2D ---------- */
  let tinh = null;
  function veNen2D(g, o) {          // o: { hn, H, X, Y, S, dpr, W, Hh, nhan, ten }
    const { hn, H, S, dpr } = o, key = [hn && hn.kgv, o.W, o.Hh, S.toFixed(3), o.nhan, hn && hn.map, o.ten].join("|");
    if (!tinh || tinh.key !== key || tinh.hn !== hn) {
      const c = tinh && tinh.c || document.createElement("canvas"); c.width = o.W; c.height = o.Hh; const q = c.getContext("2d"); q.clearRect(0, 0, c.width, c.height);
      veTinh(q, o); tinh = { c, key, hn };
    }
    g.drawImage(tinh.c, 0, 0);
  }
  function veTinh(g, o) {
    const { hn, H, X, Y, S, dpr } = o, B = hn.bounds, x0 = X(B.x0), y0 = Y(B.y1), w = S * (B.x1 - B.x0), h = S * (B.y1 - B.y0);
    // nền ngoài sân: chấm lưới nhạt
    g.fillStyle = "#F3F5F9"; g.fillRect(0, 0, o.W, o.Hh); g.fillStyle = "rgba(120,135,160,.18)";
    const bc = 16 * dpr; for (let yy = bc / 2; yy < o.Hh; yy += bc) for (let xx = bc / 2; xx < o.W; xx += bc) g.fillRect(xx, yy, 1.2 * dpr, 1.2 * dpr);
    // đế sân + bóng
    g.save(); g.shadowColor = "rgba(11,37,69,.22)"; g.shadowBlur = 18 * dpr; g.shadowOffsetY = 6 * dpr; g.fillStyle = "#fff"; bo(g, x0 - 6 * dpr, y0 - 6 * dpr, w + 12 * dpr, h + 12 * dpr, 10 * dpr); g.fill(); g.restore();
    g.save(); bo(g, x0 - 6 * dpr, y0 - 6 * dpr, w + 12 * dpr, h + 12 * dpr, 10 * dpr); g.clip();
    g.fillStyle = "#ECEFF3"; g.fillRect(x0, y0, w, h);
    // sàn từng phòng
    const R = Object.values(H.ROOMS).sort((a, b) => (b.rect[1] - b.rect[0]) * (b.rect[3] - b.rect[2]) - (a.rect[1] - a.rect[0]) * (a.rect[3] - a.rect[2]));
    for (const r of R) { const [a, b, c, d] = r.rect, tile = hoaVan(r.floor || "concrete", 128), pat = g.createPattern(tile, "repeat");
      if (pat.setTransform && root.DOMMatrix) pat.setTransform(new DOMMatrix().translateSelf(X(0), Y(0)).scaleSelf(S / 128, S / 128));
      g.fillStyle = pat; g.fillRect(X(a), Y(d), S * (b - a), S * (d - c)); }
    // thảm trang trí
    for (const dc of (H.MAPS && H.MAPS[hn.map] && H.MAPS[hn.map].DECOR) || []) if (dc.model === "rug") { g.fillStyle = dc.color || "#D9DEE8"; g.globalAlpha = 0.75; bo(g, X(dc.x - dc.w / 2), Y(dc.y + dc.d / 2), S * dc.w, S * dc.d, 6 * dpr); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 2 * dpr; bo(g, X(dc.x - dc.w / 2) + 4 * dpr, Y(dc.y + dc.d / 2) + 4 * dpr, S * dc.w - 8 * dpr, S * dc.d - 8 * dpr, 4 * dpr); g.stroke(); }
    // chữ trên mặt sân: phòng rộng nhất, chỗ trống
    { const P0 = choChu(hn, H), cx = X(P0.x), cy = Y(P0.y); let fs = S * P0.w / (CHU.length * 0.74); g.save(); g.translate(cx, cy);
      g.font = `900 ${fs}px "Segoe UI",system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; if ("letterSpacing" in g) g.letterSpacing = `${fs * 0.1}px`;
      g.fillStyle = "rgba(139,26,26,.13)"; g.fillText(CHU, 0, 0); g.lineWidth = Math.max(1, fs * 0.025); g.strokeStyle = "rgba(139,26,26,.22)"; g.strokeText(CHU, 0, 0); g.restore(); }
    g.restore();
    // tường: bóng + thân + gờ sáng
    const tuong = hn.obs.filter(q => q.kind === "wall");
    g.save(); g.shadowColor = "rgba(11,37,69,.28)"; g.shadowBlur = 5 * dpr; g.shadowOffsetX = 1.5 * dpr; g.shadowOffsetY = 2.5 * dpr; g.fillStyle = "#24395A";
    for (const q of tuong) g.fillRect(X(q.x - q.hx), Y(q.y + q.hy), S * 2 * q.hx, S * 2 * q.hy); g.restore();
    g.fillStyle = "rgba(255,255,255,.18)"; for (const q of tuong) { const ww = S * 2 * q.hx, hh = S * 2 * q.hy; if (ww > hh) g.fillRect(X(q.x - q.hx), Y(q.y + q.hy), ww, Math.max(1, hh * 0.35)); else g.fillRect(X(q.x - q.hx), Y(q.y + q.hy), Math.max(1, ww * 0.35), hh); }
    // cửa: cung mở cửa nét đứt
    g.strokeStyle = "rgba(139,90,43,.35)"; g.lineWidth = 1.2 * dpr; g.setLineDash([3 * dpr, 3 * dpr]);
    for (const d of H.DOORS || []) { const r0 = S * (d.width || 0.9) * 0.5; g.beginPath(); g.arc(X(d.x), Y(d.y), r0, 0, Math.PI * 2); g.stroke(); } g.setLineDash([]);
    // đồ đạc
    for (const q of hn.obs) { if (q.kind === "wall") continue; let m = q.them === "cua" ? "#8B5A2B" : q.them === "vc" ? "#D9A441" : mauDo(q);
      g.save(); g.shadowColor = "rgba(11,37,69,.25)"; g.shadowBlur = 6 * dpr; g.shadowOffsetX = 2 * dpr; g.shadowOffsetY = 3 * dpr;
      if (q.kind === "cyl") { const r = Math.max(3 * dpr, S * q.r); g.fillStyle = m; g.beginPath(); g.arc(X(q.x), Y(q.y), r, 0, 7); g.fill(); g.restore();
        if (q.model === "plant") { g.fillStyle = "#5E9E5C"; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.ellipse(X(q.x) + r * 0.45 * Math.cos(a), Y(q.y) + r * 0.45 * Math.sin(a), r * 0.42, r * 0.22, a, 0, 7); g.fill(); } g.fillStyle = "#3F7A3E"; g.beginPath(); g.arc(X(q.x), Y(q.y), r * 0.2, 0, 7); g.fill(); }
        else { g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = dpr; g.beginPath(); g.arc(X(q.x), Y(q.y), r * 0.65, 0, 7); g.stroke(); }
      } else { const x = X(q.x - q.hx), y = Y(q.y + q.hy), ww = S * 2 * q.hx, hh = S * 2 * q.hy, rr = Math.min(6 * dpr, ww * 0.18, hh * 0.18);
        const gr = g.createLinearGradient(x, y, x, y + hh); gr.addColorStop(0, toi(m.startsWith("#") ? m : "#CEC1AA", 1.06)); gr.addColorStop(1, toi(m.startsWith("#") ? m : "#CEC1AA", 0.9));
        g.fillStyle = gr; bo(g, x, y, ww, hh, rr); g.fill(); g.restore();
        g.strokeStyle = "rgba(11,37,69,.18)"; g.lineWidth = dpr; bo(g, x + 0.5, y + 0.5, ww - 1, hh - 1, rr); g.stroke();
        chiTiet(g, q, x, y, ww, hh, dpr); }
    }
    // tên phòng + tên đồ
    g.textBaseline = "middle";
    for (const r of Object.values(H.ROOMS)) { const [a, , , d] = r.rect, fs = Math.max(9, Math.min(12.5, S * 0.28)) * dpr; g.font = `700 ${fs}px system-ui,sans-serif`; const tw = g.measureText(r.name).width;
      g.fillStyle = "rgba(255,255,255,.85)"; bo(g, X(a) + 6 * dpr, Y(d) + 6 * dpr, tw + 12 * dpr, fs + 8 * dpr, (fs + 8 * dpr) / 2); g.fill(); g.strokeStyle = "rgba(11,37,69,.12)"; g.lineWidth = dpr; g.stroke();
      g.fillStyle = "#334A6B"; g.fillText(r.name, X(a) + 12 * dpr, Y(d) + 6 * dpr + (fs + 8 * dpr) / 2); }
    if (o.nhan && S > 25) for (const q of hn.obs) if (q.label && q.kind !== "wall") { const fs = 10 * dpr; g.font = `600 ${fs}px system-ui,sans-serif`; const tw = g.measureText(q.label).width;
      g.fillStyle = "rgba(255,255,255,.78)"; bo(g, X(q.x) - tw / 2 - 4 * dpr, Y(q.y) - fs / 2 - 3 * dpr, tw + 8 * dpr, fs + 6 * dpr, 4 * dpr); g.fill(); g.fillStyle = "#3B4A62"; g.fillText(q.label, X(q.x) - tw / 2, Y(q.y)); }
    // tên sân
    if (o.ten) { const fs = 12 * dpr; g.font = `800 ${fs}px system-ui,sans-serif`; const s1 = "🏟 " + o.ten, tw = g.measureText(s1).width; const bx = x0, by = Math.max(4 * dpr, y0 - fs - 20 * dpr);
      if (y0 - fs - 20 * dpr > 2) { g.fillStyle = "#0B2545"; g.fillText(s1, bx, by + fs / 2 + 4 * dpr); g.fillStyle = "#8B1A1A"; g.fillRect(bx, by + fs + 8 * dpr, Math.min(tw, 60 * dpr), 2.5 * dpr); } }
  }
  function chiTiet(g, q, x, y, w, h, dpr) {          // vài nét cho dễ nhận ra đồ khi nhìn từ trên
    g.save(); g.strokeStyle = "rgba(255,255,255,.55)"; g.fillStyle = "rgba(255,255,255,.45)"; g.lineWidth = 1.2 * dpr; const m = q.model;
    if (m === "bed") { const doc = h > w, a = doc ? h : w, b = doc ? w : h; if (doc) { g.fillRect(x + w * 0.12, y + 4 * dpr, w * 0.32, h * 0.16); g.fillRect(x + w * 0.56, y + 4 * dpr, w * 0.32, h * 0.16); }
      else { g.fillRect(x + w - 4 * dpr - w * 0.16, y + h * 0.12, w * 0.16, h * 0.32); g.fillRect(x + w - 4 * dpr - w * 0.16, y + h * 0.56, w * 0.16, h * 0.32); } g.strokeRect(x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.84); }
    else if (m === "sofa" || m === "armchair") { const k = 0.2; g.fillStyle = "rgba(11,37,69,.10)"; if (w > h) { g.fillRect(x, y, w, h * k); g.fillRect(x, y, w * 0.08, h); g.fillRect(x + w * 0.92, y, w * 0.08, h); } else { g.fillRect(x, y, w * k, h); g.fillRect(x, y, w, h * 0.08); g.fillRect(x, y + h * 0.92, w, h * 0.08); } }
    else if (m === "dining" || m === "coffee" || m === "desk") { g.strokeRect(x + 3 * dpr, y + 3 * dpr, w - 6 * dpr, h - 6 * dpr); }
    else if (m === "fridge") { g.strokeStyle = "rgba(11,37,69,.25)"; g.beginPath(); g.moveTo(x + w * 0.15, y + h * 0.5); g.lineTo(x + w * 0.85, y + h * 0.5); g.stroke(); }
    else if (m === "tv") { g.fillStyle = "rgba(120,180,255,.35)"; g.fillRect(x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7); }
    else if (m === "sink" || m === "bath") { g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w * 0.3, h * 0.3, 0, 0, 7); g.fill(); }
    else if (m === "stove") { g.fillStyle = "rgba(30,35,45,.45)"; for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) { g.beginPath(); g.arc(x + w * a, y + h * b, Math.min(w, h) * 0.12, 0, 7); g.fill(); } }
    else if (m === "shelf" || m === "wardrobe") { g.strokeStyle = "rgba(11,37,69,.18)"; const doc = h > w, n = 3; for (let k = 1; k < n; k++) { g.beginPath(); if (doc) { g.moveTo(x, y + h * k / n); g.lineTo(x + w, y + h * k / n); } else { g.moveTo(x + w * k / n, y); g.lineTo(x + w * k / n, y + h); } g.stroke(); } }
    else if (m === "chair") { g.fillStyle = "rgba(11,37,69,.12)"; g.fillRect(x, y, w, h * 0.22); }
    g.restore();
  }

  /* ---------- mùi kiến 2D (cảnh giới) ---------- */
  let MUI = null;
  const coMui = hn => hn.tuanTra || (hn.kpKien && hn.kp && !hn.kp.xong), tauMui = hn => hn.tuanTra ? ((hn.tt && hn.tt.period) || 30) : 60;
  function muiCapNhat(hn, H) {
    const G0 = hn.grid; if (!G0) return null;
    if (!MUI || MUI.hn !== hn || MUI.n !== G0.nx * G0.ny) { const n = G0.nx * G0.ny, phong = new Array(n);
      for (let j = 0; j < G0.ny; j++) for (let i = 0; i < G0.nx; i++) phong[j * G0.nx + i] = H.roomAt(G0.x0 + (i + 0.5) * G0.cs, G0.y0 + (j + 0.5) * G0.cs);
      MUI = { hn, n, t: new Float32Array(n).fill(-1e9), phong, c: document.createElement("canvas"), tLuu: -1 }; MUI.c.width = G0.nx; MUI.c.height = G0.ny; }
    if (!coMui(hn)) return MUI;
    const R = 1.6, cs = G0.cs, rr = Math.ceil(R / cs);
    for (const c of hn.xe) { if (hn.coLoi(c) || c.loi.lidar) continue; const ci = Math.floor((c.x - G0.x0) / cs), cj = Math.floor((c.y - G0.y0) / cs), pq = H.roomAt(c.x, c.y);
      for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= G0.nx || j >= G0.ny || di * di + dj * dj > rr * rr) continue;
        const k = j * G0.nx + i; if (G0.occ[k] || MUI.phong[k] !== pq) continue; MUI.t[k] = hn.t; } }
    return MUI;
  }
  function veMui(g, hn, H, X, Y, S) {
    const M = muiCapNhat(hn, H); if (!M || !coMui(hn)) return; const G0 = hn.grid, tau = tauMui(hn);
    const fx = M.c.getContext("2d"), im = fx.createImageData(G0.nx, G0.ny), D = im.data;
    for (let j = 0; j < G0.ny; j++) for (let i = 0; i < G0.nx; i++) { const k = j * G0.nx + i, age = hn.t - M.t[k]; if (age > 4 * tau || G0.occ[k]) continue;
      const a = Math.exp(-age / tau), o = ((G0.ny - 1 - j) * G0.nx + i) * 4; D[o] = 240; D[o + 1] = 150 - 70 * a; D[o + 2] = 40; D[o + 3] = Math.round(120 * a); }
    fx.putImageData(im, 0, 0); g.save(); g.globalCompositeOperation = "multiply"; g.imageSmoothingEnabled = true; g.drawImage(M.c, X(G0.x0), Y(G0.y0 + G0.ny * G0.cs), S * G0.nx * G0.cs, S * G0.ny * G0.cs); g.restore();
  }
  function chuGiaiMui(g, hn, W, dpr, o_H) {
    if (!coMui(hn)) return; const tau = tauMui(hn), w = 196 * dpr, h = 12 * dpr, x = W - w - 18 * dpr, y = (o_H || 0) - 38 * dpr;
    g.save(); g.fillStyle = "rgba(255,255,255,.9)"; bo(g, x - 8 * dpr, y - 20 * dpr, w + 16 * dpr, h + 36 * dpr, 8 * dpr); g.fill(); g.strokeStyle = "rgba(11,37,69,.15)"; g.stroke();
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, "rgba(232,70,20,.7)"); gr.addColorStop(1, "rgba(232,120,20,.04)"); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = "#0B2545"; g.font = `700 ${10.5 * dpr}px system-ui`; g.fillText("🐜 Mùi kiến (vừa quét → nhạt dần)", x, y - 7 * dpr);
    g.font = `${9.5 * dpr}px system-ui`; g.fillStyle = "#55627A"; g.fillText("0 s", x, y + h + 11 * dpr); g.fillText(`${tau} s`, x + w * 0.25 - 6 * dpr, y + h + 11 * dpr); g.fillText(`${4 * tau} s`, x + w - 22 * dpr, y + h + 11 * dpr); g.restore();
  }

  /* ---------- 3D ---------- */
  function texHV(T, kind, w, h) { const t = new T.CanvasTexture(hoaVan(kind, 256)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w, h); t.anisotropy = 4; return t; }
  function texChu(T) { const c = document.createElement("canvas"); c.width = 2048; c.height = 512; const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle";
    g.font = '900 230px "Segoe UI",system-ui,sans-serif'; if ("letterSpacing" in g) g.letterSpacing = "26px"; g.fillStyle = "rgba(139,26,26,.22)"; g.fillText(CHU, 1024, 256); g.lineWidth = 5; g.strokeStyle = "rgba(139,26,26,.4)"; g.strokeText(CHU, 1024, 256);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }
  function trangTri3D(o) {          // o: { T, sc, goc, ren, hn, H } – gọi sau khi dựng cảnh: thay sàn, tường, ánh sáng, bóng
    const { T, sc, goc, ren, hn, H } = o, B = hn.bounds, L = Math.max(B.x1 - B.x0, B.y1 - B.y0), cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, bong = L <= 30;
    // bỏ đèn & sàn phẳng cũ
    for (const k of sc.children.slice()) if (k.isLight) sc.remove(k);
    for (const k of goc.children.slice()) if (k.isMesh && k.geometry && k.geometry.type === "PlaneGeometry") goc.remove(k);
    sc.background = new T.Color(0xEEF2F7); sc.fog = new T.Fog(0xEEF2F7, L * 1.4, L * 3.2);
    sc.add(new T.HemisphereLight(0xFFFFFF, 0xC9D2DE, 0.62));
    const dl = new T.DirectionalLight(0xFFF6E8, 0.62); dl.position.set(cx + L * 0.35, L * 0.9, -cy + L * 0.55); dl.target.position.set(cx, 0, -cy); sc.add(dl); sc.add(dl.target);
    if (bong && ren) { ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; dl.castShadow = true; const s = dl.shadow; s.mapSize.set(L > 16 ? 2048 : 1024, L > 16 ? 2048 : 1024);
      const k = L * 0.75; Object.assign(s.camera, { left: -k, right: k, top: k, bottom: -k, near: 0.5, far: L * 3 }); s.camera.updateProjectionMatrix(); s.bias = -0.0006; s.radius = 3; }
    else if (ren) ren.shadowMap.enabled = false;
    // nền ngoài + đế sân
    const nen = new T.Mesh(new T.PlaneGeometry(L * 6, L * 6), new T.MeshLambertMaterial({ map: texHV(T, "concrete", L * 3, L * 3), color: 0xF2F4F8 })); nen.position.set(cx, cy, -0.01); nen.receiveShadow = bong; goc.add(nen);
    const de = new T.Mesh(new T.BoxGeometry(B.x1 - B.x0 + 0.3, B.y1 - B.y0 + 0.3, 0.04), new T.MeshLambertMaterial({ color: 0xFFFFFF })); de.position.set(cx, cy, -0.021); de.receiveShadow = bong; goc.add(de);
    for (const r of Object.values(H.ROOMS)) { const [a, b, c, d] = r.rect, m = new T.Mesh(new T.PlaneGeometry(b - a, d - c), new T.MeshLambertMaterial({ map: texHV(T, r.floor || "concrete", b - a, d - c), color: r.floor === "wood" || r.floor === "grass" ? 0xFFFFFF : 0xDCE2EA }));
      m.position.set((a + b) / 2, (c + d) / 2, 0.0005 + 0.0001 * (r.floor === "carpet")); m.receiveShadow = bong; goc.add(m); }
    // chữ trên sàn: phòng rộng nhất, chỗ trống
    const P0 = choChu(hn, H), chu = new T.Mesh(new T.PlaneGeometry(P0.w, P0.w / 4), new T.MeshBasicMaterial({ map: texChu(T), transparent: true, depthWrite: false }));
    chu.position.set(P0.x, P0.y, 0.004); chu.renderOrder = 1; goc.add(chu);
    // tường sáng + gờ đỏ đô; đồ đạc đổ bóng
    goc.traverse(k => { if (!k.isMesh) return; if (k.userData.tuong) return; });
    for (const k of goc.children.slice()) if (k.isMesh && k.geometry && k.geometry.type === "BoxGeometry" && k.material && k.material.color && k.material.color.getHex() === 0x5B6B88) {
      k.material = new T.MeshLambertMaterial({ color: 0xF4F6F9 }); k.castShadow = bong; k.receiveShadow = bong; const p = k.geometry.parameters;
      const cap = new T.Mesh(new T.BoxGeometry(p.width + 0.002, p.height + 0.002, 0.03), new T.MeshLambertMaterial({ color: 0x24395A })); cap.position.set(k.position.x, k.position.y, p.depth + 0.015); goc.add(cap);
      const chan = new T.Mesh(new T.BoxGeometry(p.width + 0.004, p.height + 0.004, 0.05), new T.MeshLambertMaterial({ color: 0xC9D2DE })); chan.position.set(k.position.x, k.position.y, 0.025); goc.add(chan); }
    sc.traverse(k => { if (k.isMesh && !k.material.transparent) { k.castShadow = bong && k !== nen && k !== de; if (k.receiveShadow === false && k.geometry && k.geometry.type !== "PlaneGeometry") k.receiveShadow = bong; } });
    return dl;
  }
  root.SanDep = { hoaVan, veNen2D, veMui, chuGiaiMui, trangTri3D, CHU };
})(typeof self !== "undefined" ? self : globalThis);
