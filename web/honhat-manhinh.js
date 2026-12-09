/* honhat-manhinh.js – mô phỏng giao diện người–máy thật:
   (1) màn OLED 1,3" 128×64 trên mỗi xe, (2) vòng 12 LED WS2812, (3) màn hình trạm (điện thoại / máy tính / LCD 3,5" trên robot chủ).
   Chỉ ĐỌC trạng thái của HopNhat, không thay đổi hành vi xe. Dùng để thiết kế firmware hiển thị ngoài đời. */
(function (root) {
  "use strict";
  const LOI = { dongco: "KẸT ĐỘNG CƠ", lidar: "MẤT LIDAR", sutap: "SỤT ÁP", pitreo: "PI TREO", nhac: "BỊ NHẤC LÊN", hetpin: "HẾT PIN" };
  // Bảng trạng thái hiển thị: mã → màu LED, kiểu nháy, ý nghĩa (dùng chung cho xe thật và chú thích)
  const KIEU = {
    loi:     { mau: "#E3121B", kieu: "nháy nhanh 4 Hz", y: "Lỗi phần cứng – cần người xem" },
    baodong: { mau: "#E3121B", mau2: "#1F5FD6", kieu: "đỏ / xanh xen kẽ", y: "Phát hiện người lạ" },
    hetpin:  { mau: "#E3121B", kieu: "1 LED đỏ sáng yếu", y: "Hết pin giữa đường" },
    vesac:   { mau: "#F08C00", kieu: "số LED cam = % pin", y: "Pin yếu, đang tự về sạc / chờ trạm" },
    sac:     { mau: "#1A9E45", kieu: "xanh lá dâng dần", y: "Đang sạc" },
    nhan:    { mau: "#FFFFFF", kieu: "trắng nháy 2 lần", y: "Đã nhận lệnh (ACK)" },
    tram:    { mau: "#8A3FD1", kieu: "tím quay vòng", y: "Làm trạm chuyển tiếp sóng" },
    cho:     { mau: "#E0A800", kieu: "vàng sáng đều", y: "Dừng nhường đường / chờ" },
    di:      { mau: "#1F5FD6", kieu: "xanh dương, LED sáng nhất chỉ hướng sắp đi", y: "Đang đi làm nhiệm vụ" },
    mua:     { mau: "#1F5FD6", kieu: "xanh dương quét qua lại", y: "Đang khám phá / quét" },
    xong:    { mau: "#1A9E45", kieu: "xanh lá thở chậm", y: "Sẵn sàng / đã xong" },
  };
  function trangThai(hn, c, ack) {
    const L = Object.keys(c.loi || {}), tt = c.trangThai || "", con = c.path ? c.path.slice(c.k || 0) : [];
    let dist = 0, p0 = c; for (const q of con) { dist += Math.hypot(q.x - p0.x, q.y - p0.y); p0 = q; }
    const ly = (c.ly || "").replace(/^nhiệm vụ$/, "").trim();
    let ma, chinh, phu;
    if (L.includes("hetpin")) { ma = "hetpin"; chinh = "HẾT PIN"; phu = "cần người kéo về"; }
    else if (L.length) { ma = "loi"; chinh = "⚠ " + LOI[L[0]]; phu = c.loi[L[0]].phatHien != null ? "đã báo trạm" : "đang kiểm tra…"; }
    else if (/người lạ/.test(tt)) { ma = "baodong"; chinh = "🚨 NGƯỜI LẠ"; phu = "đang bám theo, chụp ảnh"; }
    else if (c.pinMode === "sac") { ma = "sac"; chinh = "⚡ SẠC " + Math.round(c.pin) + "%"; phu = "đầy 95% thì quay lại việc"; }
    else if (c.pinMode === "ve" || c.pinMode === "cho") { ma = "vesac"; chinh = "PIN YẾU " + Math.round(c.pin) + "%"; phu = c.pinMode === "cho" ? "chờ trạm trống" : "về sạc · còn " + dist.toFixed(1).replace(".", ",") + " m"; }
    else if (ack && hn.t - ack.t < 1.6) { ma = "nhan"; chinh = ack.ok ? "✓ ĐÃ NHẬN LỆNH" : "✖ CHƯA NHẬN"; phu = ack.ok ? ack.txt : "mất sóng – lệnh không tới"; }
    else if (c.vai === "chuyenTiep") { ma = "tram"; chinh = "📡 CHUYỂN TIẾP"; phu = c.choAi ? "nối sóng cho " + c.choAi.ten : "giữ sóng cho bầy"; }
    else if (/chờ|nhường/.test(tt)) { ma = "cho"; chinh = "⏸ NHƯỜNG ĐƯỜNG"; phu = tt; }
    else if (c.path) { ma = /khám phá|biên|quét/.test(tt) ? "mua" : "di"; chinh = ma === "mua" ? "🗺 KHÁM PHÁ" : "▶ ĐANG ĐI"; phu = (ly ? ly + " · " : "") + "còn " + dist.toFixed(1).replace(".", ",") + " m"; }
    else { ma = "xong"; chinh = tt === "xong" ? "✔ ĐÃ TỚI" : "● SẴN SÀNG"; phu = tt === "xong" ? "chờ lệnh mới" : "chờ lệnh"; }
    const huong = con.length ? Math.atan2(con[0].y - c.y, con[0].x - c.x) - c.yaw : null;
    return { ma, chinh, phu, dist, huong, song: c.buocMang, pin: c.pin ?? 100, ...KIEU[ma] };
  }
  /* ---- OLED 128×64: vẽ chữ lên khung 128×64 rồi lượng tử 1 bit cho giống màn thật ---- */
  const off = typeof document !== "undefined" ? document.createElement("canvas") : null; if (off) { off.width = 128; off.height = 64; }
  function veOLED(cv, c, s, hn) {
    const g = off.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 128, 64); g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.textBaseline = "top";
    g.font = "bold 10px 'DejaVu Sans Mono',monospace"; g.fillText(c.ten, 1, 1);
    const sb = s.song == null ? 0 : s.song <= 1 ? 4 : s.song === 2 ? 3 : 2;                 // vạch sóng
    for (let i = 0; i < 4; i++) { const h = 2 + 2 * i; if (i < sb) g.fillRect(62 + 4 * i, 10 - h, 3, h); else g.strokeRect(62.5 + 4 * i, 10.5 - h, 2, h - 1); }
    if (s.song == null) { g.font = "9px monospace"; g.fillText("x", 79, 1); }
    g.strokeRect(92.5, 2.5, 22, 8); g.fillRect(115, 4, 2, 4); g.fillRect(94, 4, Math.round(19 * Math.max(0, Math.min(100, s.pin)) / 100), 5);
    if (hn.pinOn) { g.font = "9px monospace"; g.fillText(Math.round(s.pin) + "%", 22 + (c.ten.length - 2) * 6, 2); }
    g.fillRect(0, 13, 128, 1);
    g.font = "bold 12px system-ui,sans-serif"; g.fillText(s.chinh, 1, 17, 126);
    g.font = "10px system-ui,sans-serif"; g.fillText(s.phu, 1, 34, 126);
    if (s.ma === "di" || s.ma === "vesac") { const d0 = c.__d0 && c.__dich === c.dich ? c.__d0 : (c.__dich = c.dich, c.__d0 = Math.max(s.dist, 0.01)); const f = 1 - Math.min(1, s.dist / d0);
      g.strokeRect(0.5, 52.5, 100, 8); g.fillRect(2, 54, Math.round(97 * f), 5); g.font = "9px monospace"; g.fillText(Math.round(100 * f) + "%", 104, 52); }
    else if (s.ma === "sac") { g.strokeRect(0.5, 52.5, 100, 8); g.fillRect(2, 54, Math.round(97 * s.pin / 100), 5); }
    else { g.font = "9px monospace"; g.fillText(s.ma === "loi" || s.ma === "baodong" ? "[A] đã biết  [B] tắt còi" : "[A] xác nhận  [B] hủy", 1, 53); }
    // 1 bit
    const im = g.getImageData(0, 0, 128, 64), D = im.data; const x = cv.getContext("2d"), W = cv.width, k = W / 128;
    x.fillStyle = "#EAF3F6"; x.fillRect(0, 0, W, cv.height); x.fillStyle = "#0B2545";
    for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) if (D[(j * 128 + i) * 4] > 110) x.fillRect(i * k, j * k, k - (k > 2 ? 0.4 : 0), k - (k > 2 ? 0.4 : 0));
  }
  /* ---- vòng 12 LED: LED 0 ở mũi xe, theo chiều kim đồng hồ ---- */
  function veVong(cv, s, t) {
    const x = cv.getContext("2d"), W = cv.width, R = W * 0.36, r = W * 0.065, cx = W / 2, cy = W / 2;
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, W); x.strokeStyle = "#CBD2DC"; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, R + r * 1.6, 0, 7); x.stroke();
    x.fillStyle = "#9AA3B2"; x.font = `${W * 0.07}px system-ui`; x.textAlign = "center"; x.fillText("▲ mũi xe", cx, cy - R * 0.2); x.fillText(s.ma, cx, cy + R * 0.25); x.textAlign = "left";
    const on = [], b = [];
    for (let i = 0; i < 12; i++) { let col = null, a = 1;
      switch (s.ma) {
        case "loi": col = s.mau; a = Math.floor(t * 8) % 2 ? 1 : 0.08; break;
        case "baodong": col = (Math.floor(t * 6) + i) % 2 ? s.mau : s.mau2; break;
        case "hetpin": col = i === 0 ? s.mau : null; a = 0.45; break;
        case "vesac": col = i < Math.ceil(12 * s.pin / 100) ? s.mau : null; a = 0.6 + 0.4 * Math.abs(Math.sin(t * 3)); break;
        case "sac": { const n = Math.ceil(12 * s.pin / 100), m = Math.floor(t * 4) % (n + 1); col = i < Math.max(m, 1) ? s.mau : null; break; }
        case "nhan": col = "#FFFFFF"; a = Math.floor(t * 6) % 2 ? 1 : 0.1; break;
        case "tram": col = s.mau; a = (i - Math.floor(t * 10) + 120) % 12 < 3 ? 1 : 0.12; break;
        case "cho": col = s.mau; a = 0.8; break;
        case "di": { const k = s.huong == null ? 0 : Math.round(((-s.huong / (2 * Math.PI)) * 12 + 120)) % 12, d = Math.min((i - k + 12) % 12, (k - i + 12) % 12); col = s.mau; a = d === 0 ? 1 : d === 1 ? 0.45 : 0.1; break; }
        case "mua": { const k = Math.round(6 + 5 * Math.sin(t * 2)) % 12; col = s.mau; a = i === k ? 1 : 0.12; break; }
        default: col = s.mau; a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2));
      }
      if (s.song == null && i === 6 && Math.floor(t * 2) % 2) { col = "#E0A800"; a = 1; }     // LED sau xe nháy vàng = mất sóng
      on.push(col); b.push(a);
    }
    for (let i = 0; i < 12; i++) { const ang = -Math.PI / 2 + i * Math.PI / 6, px = cx + R * Math.cos(ang), py = cy + R * Math.sin(ang);
      x.globalAlpha = 1; x.fillStyle = "#E6E9EE"; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      if (on[i]) { x.globalAlpha = b[i]; x.fillStyle = on[i]; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); if (on[i] === "#FFFFFF") { x.globalAlpha = 1; x.strokeStyle = "#9AA3B2"; x.lineWidth = 1; x.stroke(); } }
    }
    x.globalAlpha = 1;
  }
  /* ---- màn hình trạm ---- */
  const esc = s => String(s).replace(/[&<>]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[m]);
  function htmlTram(hn, ds, lenhCuoi, kieu) {
    const chay = ds.filter(s => s.s.ma !== "xong").length, hong = ds.filter(s => s.s.ma === "loi" || s.s.ma === "hetpin");
    const canh = [];
    if (hn.anNinh) canh.push(`🚨 Người lạ – ${esc(hn.anNinh.ai)} đang bám theo, đã gửi ${hn.anNinh.anh || 1} ảnh`);
    for (const { c, s } of ds) if (s.ma === "loi" || s.ma === "hetpin") canh.push(`⚠ ${c.ten}: ${esc(s.chinh.replace("⚠ ", ""))}${c.viecGiaoLai ? "" : ""} – việc đã chuyển cho xe khác`);
    for (const { c, s } of ds) if (s.song == null && s.ma !== "hetpin") canh.push(`📡 ${c.ten} mất sóng với trạm`);
    const nho = kieu === "lcd";
    const the = ({ c, s }) => `<div class="mt-xe" style="border-left:5px solid ${s.ma === "xong" ? "#1A9E45" : s.mau === "#FFFFFF" ? "#9AA3B2" : s.mau}">
      <div class="mt-h"><b style="color:${c.mau}">${c.ten}</b><span>${esc(s.chinh)}</span></div>
      ${nho ? "" : `<div class="mt-p">${esc(s.phu)}</div>`}
      <div class="mt-b"><span title="Pin"><i style="width:${Math.round(s.pin)}%;background:${s.pin < 25 ? "#E3121B" : "#1A9E45"}"></i></span><em>${hn.pinOn ? Math.round(s.pin) + "%" : "–"}</em><em>${s.song == null ? "✖ sóng" : s.song <= 1 ? "📶 trực tiếp" : "📶 " + (s.song - 1) + " chặng"}</em>${hn.tuDinhVi && !nho ? `<em>±${Math.round(100 * (c.locErr || 0))} cm</em>` : ""}</div></div>`;
    return `<div class="mt-top"><b>🏠 TRẠM</b><span>${ds.length} xe · ${chay} đang hoạt động${hong.length ? ` · <b style="color:#E3121B">${hong.length} lỗi</b>` : ""}</span><span>${hn.t.toFixed(0)} s</span></div>
      ${canh.length ? `<div class="mt-canh">${canh.slice(0, nho ? 1 : 3).map(x => `<div>${x}</div>`).join("")}</div>` : `<div class="mt-ok">✔ Không có cảnh báo</div>`}
      ${lenhCuoi ? `<div class="mt-lenh">› <b>${esc(lenhCuoi.txt)}</b> <span>${ds.map(({ c }) => { const a = lenhCuoi.ack[c.i]; return `${c.ten}${a ? "✓" : "✖"}`; }).join(" ")}</span></div>` : ""}
      <div class="mt-luoi">${ds.map(the).join("")}</div>
      <div class="mt-nut"><button data-mt="dừng lại">⏹ Dừng tất cả</button><button data-mt="về trạm">🏠 Về trạm</button><button data-mt="tuần tra">🛡 Tuần tra</button>${nho ? "" : `<button data-mt="khám phá">🗺 Khám phá</button>`}</div>`;
  }
  const CSS = `.mt-man{background:#fff;border:1px solid #CBD2DC;border-radius:14px;padding:10px;margin:6px auto;font-size:13px;color:#0E1A2B;box-shadow:0 2px 8px rgba(11,37,69,.08)}
  .mt-man.dt{max-width:330px;border-radius:26px;border-width:6px;border-color:#D5DBE4}.mt-man.lcd{max-width:300px;font-size:11px;border-radius:4px;border-width:5px;border-color:#B9C1CD}
  .mt-top{display:flex;gap:6px;align-items:center;justify-content:space-between;border-bottom:1px solid #EEF1F6;padding-bottom:6px;margin-bottom:6px}
  .mt-canh{background:#FDECEC;border:1px solid #F3B4B4;border-radius:8px;padding:6px 8px;margin-bottom:6px;color:#8B1A1A}.mt-ok{background:#EAF7EE;color:#1A7F37;border-radius:8px;padding:4px 8px;margin-bottom:6px}
  .mt-lenh{background:#F1F4F9;border-radius:8px;padding:5px 8px;margin-bottom:6px}.mt-lenh span{float:right;color:#55627A}
  .mt-luoi{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px}.mt-man.lcd .mt-luoi{grid-template-columns:1fr 1fr}
  .mt-xe{background:#F7F9FC;border-radius:8px;padding:6px 8px}.mt-h{display:flex;justify-content:space-between;gap:4px}.mt-h span{font-weight:600;font-size:.92em;text-align:right}
  .mt-p{color:#55627A;font-size:.9em;margin:2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mt-b{display:flex;gap:6px;align-items:center;font-size:.85em;color:#3D4A60}.mt-b span{flex:1;height:6px;background:#E6E9EE;border-radius:3px;overflow:hidden;min-width:30px}.mt-b i{display:block;height:100%}.mt-b em{font-style:normal}
  .mt-nut{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.mt-nut button{flex:1 1 auto;font-size:.95em;padding:6px}
  .mt-chu{display:grid;grid-template-columns:18px 1fr;gap:2px 6px;font-size:12px;color:#3D4A60;margin-top:6px}.mt-chu i{width:12px;height:12px;border-radius:50%;display:inline-block;margin-top:2px;border:1px solid #CBD2DC}`;
  root.ManHinh = { trangThai, veOLED, veVong, htmlTram, KIEU, CSS };
})(typeof globalThis !== "undefined" ? globalThis : this);
