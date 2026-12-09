/* honhat-manhinh.js – mô phỏng giao diện người–máy thật:
   (1) màn OLED 1,3" 128×64 trên mỗi xe, (2) vòng 12 LED WS2812, (3) màn hình trạm (điện thoại / máy tính / LCD 3,5" trên robot chủ).
   Chỉ ĐỌC trạng thái của HopNhat, không thay đổi hành vi xe. Dùng để thiết kế firmware hiển thị ngoài đời. */
(function (root) {
  "use strict";
  const LOI = { dongco: "KẸT ĐỘNG CƠ", lidar: "MẤT LIDAR", sutap: "SỤT ÁP", pitreo: "PI TREO", nhac: "BỊ NHẤC LÊN", hetpin: "HẾT PIN" };
  // Bảng trạng thái hiển thị: mã → màu LED, kiểu nháy, ý nghĩa (dùng chung cho xe thật và chú thích)
  const KIEU = {
    loi:     { mau: "#E3121B", kieu: "nháy nhanh 4 Hz", y: "Lỗi phần cứng – cần người xem" },
    ket:     { mau: "#E3121B", mau2: "#F08C00", kieu: "đỏ–cam chạy vòng nhanh", y: "Bị kẹt – đang ưu tiên thoát (kẹt cứng: đỏ đứng yên)" },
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
    else if (c.ket) { ma = "ket"; chinh = c.ket.cung ? "⛔ KẸT CỨNG" : "⛔ THOÁT KẸT"; phu = c.ket.cung ? "cần người hỗ trợ · tự thử lại sau 20 s" : `lùi / xoay / tiến ra · lần ${c.ket.lan}`; }
    else if (/người lạ/.test(tt)) { ma = "baodong"; chinh = "🚨 NGƯỜI LẠ"; phu = "đang bám theo, chụp ảnh"; }
    else if (c.pinMode === "sac") { ma = "sac"; chinh = "⚡ SẠC " + Math.round(c.pin) + "%"; phu = "đầy 95% thì quay lại việc"; }
    else if (c.pinMode === "ve" || c.pinMode === "cho") { ma = "vesac"; chinh = "PIN YẾU " + Math.round(c.pin) + "%"; phu = c.pinMode === "cho" ? "chờ trạm trống" : "về sạc · còn " + dist.toFixed(1).replace(".", ",") + " m"; }
    else if (ack && hn.t - ack.t < 1.6) { ma = "nhan"; chinh = ack.ok ? "✓ ĐÃ NHẬN LỆNH" : "✖ CHƯA NHẬN"; phu = ack.ok ? ack.txt : "mất sóng – lệnh không tới"; }
    else if (c.vai === "chuyenTiep") { ma = "tram"; chinh = "📡 CHUYỂN TIẾP"; phu = c.choAi ? "nối sóng cho " + c.choAi.ten : "giữ sóng cho bầy"; }
    else if (/chờ xe|nhường|chờ trạm/.test(tt)) { ma = "cho"; chinh = "⏸ NHƯỜNG ĐƯỜNG"; phu = tt; }
    else if (c.path) { ma = /khám phá|biên|quét/.test(tt) ? "mua" : "di"; chinh = ma === "mua" ? "🗺 KHÁM PHÁ" : "▶ ĐANG ĐI"; phu = (ly ? ly + " · " : "") + "còn " + dist.toFixed(1).replace(".", ",") + " m"; }
    else { ma = "xong"; chinh = tt === "xong" ? "✔ ĐÃ TỚI" : "● SẴN SÀNG"; phu = tt === "xong" ? "chờ lệnh mới" : "chờ lệnh"; }
    const huong = con.length ? Math.atan2(con[0].y - c.y, con[0].x - c.x) - c.yaw : null;
    return { ma, chinh, phu, dist, huong, song: c.buocMang, pin: c.pin ?? 100, ...KIEU[ma] };
  }
  /* ---- OLED 128×64: vẽ chữ lên khung 128×64 rồi lượng tử 1 bit cho giống màn thật ---- */
  const off = typeof document !== "undefined" ? document.createElement("canvas") : null; if (off) { off.width = 128; off.height = 64; }
  function veOLED(cv, c, s, hn) {
    const g = off.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#000"; g.fillRect(0, 0, 128, 64); g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.textBaseline = "top";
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
        case "ket": col = (i - Math.floor(t * 14) + 120) % 12 < 4 ? s.mau : s.mau2; a = s.chinh.includes("CỨNG") ? 1 : 0.9; break;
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
/* ==== Màn hình trạm có MENU (điều hướng bằng phím hoặc chạm) ====
   Mô hình: chồng trang (stack). Trang nào cũng = phần thông tin + danh sách mục chọn được, nên một bộ 4 phím
   (▲ ▼ OK ◀) đủ dùng cho mọi trang – khớp với LCD robot chủ có 4 nút + 1 nút đỏ DỪNG KHẨN. */
(function (root) {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
  const TENNV = { vat: "Tới đồ vật", phong: "Tới phòng", kp: "Khám phá", tram: "Về trạm", diem: "Tới điểm", tuantra: "Tuần tra" };
  const f1 = x => (+x).toFixed(1).replace(".", ","), s0 = x => (+x).toFixed(0);
  class Tram {
    constructor(el, api) {
      this.el = el; this.api = api; this.st = [{ id: "home" }]; this.sel = [0]; this.xn = null; this.thongBao = null; this.daBiet = new Set();
      el.tabIndex = 0; el.setAttribute("role", "application"); el.setAttribute("aria-label", "Màn hình trạm – dùng phím mũi tên, Enter, Esc");
      el.addEventListener("keydown", e => this.phim(e));
      el.addEventListener("click", e => { const b = e.target.closest("[data-i],[data-nut]"); if (!b) return; el.focus({ preventScroll: true });
        if (b.dataset.nut) return this.nut(b.dataset.nut); const i = +b.dataset.i; this.sel[this.sel.length - 1] = i; this.chon(); });
    }
    get hn() { return this.api.hn(); }
    /* ---------- tình huống: cảnh báo đang mở ---------- */
    canhBao() {
      const hn = this.hn, A = []; if (!hn) return A;
      if (hn.anNinh) A.push({ k: "anninh", muc: 3, s: `🚨 Người lạ – ${hn.anNinh.ai} đang bám theo, ${hn.anNinh.anh || 1} ảnh` });
      for (const c of hn.xe) { const L = Object.keys(c.loi || {});
        if (L.includes("hetpin")) A.push({ k: "hp" + c.i, muc: 3, c, s: `🪫 ${c.ten} hết pin giữa đường` });
        else if (c.ket) A.push({ k: "ket" + c.i + (c.ket.cung ? "c" : ""), muc: c.ket.cung ? 3 : 2, c, s: `⛔ ${c.ten} ${c.ket.cung ? "KẸT CỨNG – cần hỗ trợ" : "bị kẹt, đang tự thoát"}` });
        else if (L.length) A.push({ k: "loi" + c.i + L[0], muc: 2, c, s: `⚠ ${c.ten}: ${root.ManHinh.trangThai(hn, c).chinh.replace("⚠ ", "")}` });
        if (c.buocMang == null && !L.length) A.push({ k: "song" + c.i, muc: 1, c, s: `📡 ${c.ten} mất sóng với trạm` });
        if (hn.pinOn && c.pin < 20 && c.pinMode !== "sac" && !L.length) A.push({ k: "pin" + c.i, muc: 1, c, s: `🔋 ${c.ten} pin ${s0(c.pin)} %` }); }
      return A.sort((a, b) => b.muc - a.muc);
    }
    giaiDoan() { const hn = this.hn, N = hn.nhiemVu; if (hn.tuanTra) return "trong"; if (!N) return "truoc"; if (hn.kp && !hn.kp.xong) return "trong"; return N.tXong == null ? "trong" : "sau"; }
    /* ---------- các trang ---------- */
    trang(p) {
      const hn = this.hn, api = this.api, gd = this.giaiDoan(), cb = this.canhBao(), M = root.ManHinh;
      const xeOk = c => c.buocMang != null && !c.loi.pitreo && !c.loi.hetpin;
      const gui = (txt, fn) => { const r = api.goi(fn, txt); const ko = hn.xe.filter(c => !xeOk(c)).map(c => c.ten);
        this.thongBao = `› ${txt}${ko.length ? ` · ⚠ ${ko.join(", ")} không nhận được (mất sóng/hỏng)` : " · cả bầy đã nhận"}${typeof r === "string" ? " · " + r : ""}`; this.home(); };
      switch (p.id) {
        case "home": {
          const tag = { truoc: "TRƯỚC hành trình", trong: "ĐANG hành trình", sau: "SAU hành trình" }[gd];
          return { td: "Menu chính", info: `<div class="mt-pha mt-${gd}">${tag}</div>`, muc: [
            { n: "📊 Tổng quan bầy", p: `${hn.xe.filter(xeOk).length}/${hn.xe.length} xe liên lạc được`, di: { id: "tongquan" } },
            { n: "▶ Giao nhiệm vụ", p: gd === "trong" ? "lệnh mới sẽ thay nhiệm vụ đang chạy" : "chọn việc → chọn xe → gửi", di: { id: "giao" }, noi: gd !== "trong" },
            { n: "🚦 Điều khiển hành trình", p: gd === "trong" ? "tạm dừng, gọi về, hủy" : "chưa có hành trình", di: { id: "dieukhien" }, noi: gd === "trong" },
            { n: "🚗 Từng xe", p: "chi tiết, gọi về sạc, đánh dấu đã sửa", di: { id: "dsxe" } },
            { n: "⚠ Cảnh báo & sự cố", p: cb.length ? `${cb.length} việc cần xử lý` : "không có", di: { id: "canhbao" }, so: cb.length, noi: cb.some(a => a.muc >= 2) },
            { n: "📋 Báo cáo sau hành trình", p: gd === "sau" ? "đã xong – xem kết quả" : "xem kết quả lần gần nhất", di: { id: "baocao" }, noi: gd === "sau" },
            { n: "⚙ Bật / tắt tính năng", p: "pin, sóng, định vị, điều phối", di: { id: "caidat" } },
          ] };
        }
        case "tongquan": return { td: "Tổng quan bầy", info: `<div class="mt-luoi">${hn.xe.map(c => this.the(c, M.trangThai(hn, c))).join("")}</div>`,
          muc: hn.xe.map(c => ({ n: `${c.ten} – chi tiết`, di: { id: "xe", i: c.i } })) };
        case "giao": return { td: "Giao nhiệm vụ – bước 1/3: chọn việc", muc: [
          { n: "🎯 Tới một đồ vật", p: "cả bầy đứng quanh đồ vật", di: { id: "chonVat", loai: "vat" } },
          { n: "🚪 Tới một phòng", di: { id: "chonPhong" } },
          { n: "🔍 Tìm đồ vật (nơi chưa biết)", p: "khám phá, chốt khi 2 xe cùng thấy", di: { id: "chonVat", loai: "tim" } },
          { n: "🗺 Khám phá, vẽ bản đồ", di: { id: "chonXe", viec: { loai: "kp", ten: "Khám phá" } } },
          { n: "🛡 Tuần tra canh nhà", di: { id: "chonXe", viec: { loai: "tuan", ten: "Tuần tra" } } },
          { n: "🏠 Về trạm", di: { id: "chonXe", viec: { loai: "tram", ten: "Về trạm" } } } ] };
        case "chonVat": { const nho = hn.triNho || {}; return { td: `Bước 2/3: chọn đồ vật${p.loai === "tim" ? " cần tìm" : ""}`,
          muc: hn.sc.obstacles.filter(o => o.id).map(o => ({ n: o.label, p: nho[o.id] ? "🧠 đã nhớ chỗ" : p.loai === "tim" ? "chưa biết chỗ" : "", di: { id: "chonXe", viec: { loai: p.loai, id: o.id, ten: (p.loai === "tim" ? "Tìm " : "Tới ") + o.label } } })) }; }
        case "chonPhong": return { td: "Bước 2/3: chọn phòng", muc: Object.entries(hn.H.ROOMS).map(([k, R]) => ({ n: R.name, di: { id: "chonXe", viec: { loai: "phong", id: k, ten: "Tới " + R.name } } })) };
        case "chonXe": { const v = p.viec, caBay = ["tim", "kp", "tuan"].includes(v.loai);
          const lam = c => () => { if (!c) { if (v.loai === "vat" || v.loai === "phong") return gui(v.ten + " (cả bầy)", () => hn.lenh(v.loai, v.id));
              if (v.loai === "tim") return gui(v.ten, () => hn.kpBatDau({ tim: v.id, song: true })); if (v.loai === "kp") return gui(v.ten, () => hn.kpBatDau({ song: true }));
              if (v.loai === "tuan") return gui(v.ten, () => hn.lenhChu("tuần tra")); return gui("Cả bầy về trạm", () => hn.lenh("tram")); }
            const q = v.loai === "vat" ? (o => o.approach || o)(hn.sc.obstacles.find(o => o.id === v.id)) : v.loai === "phong" ? hn.H.ROOMS[v.id].center : c.nha;
            gui(`${c.ten}: ${v.ten}`, () => hn.lenh("diem", { i: c.i, p: { x: q.x, y: q.y } })); };
          return { td: `Bước 3/3: ai làm “${v.ten}”?`, info: caBay ? `<p class="mt-g">Việc này cần cả bầy phối hợp.</p>` : "", muc: [{ n: "👥 Cả bầy", p: `${hn.xe.filter(xeOk).length} xe nhận được`, lam: lam(null), xn: `Gửi “${v.ten}” cho cả bầy?` }]
            .concat(caBay ? [] : hn.xe.map(c => ({ n: c.ten, p: M.trangThai(hn, c).chinh + (xeOk(c) ? "" : " · không nhận được"), tat: !xeOk(c) || !!Object.keys(c.loi).length, lam: lam(c) }))) }; }
        case "dieukhien": { const chay = api.chay(); const N = hn.nhiemVu, kp = hn.kp;
          return { td: "Điều khiển hành trình", info: `<p class="mt-g">${hn.tuanTra ? "Đang tuần tra" : N ? `Nhiệm vụ: <b>${esc(TENNV[N.loai] || N.loai)}</b> · ${s0(hn.t - N.t0)} s` : "Chưa có nhiệm vụ"}${kp && !kp.xong ? ` · bản đồ ${s0(kp.pct)} %` : ""}${chay ? "" : " · <b>ĐANG TẠM DỪNG</b>"}</p>`, muc: [
            { n: chay ? "⏸ Tạm dừng cả bầy" : "▶ Chạy tiếp", lam: () => { api.chay(!chay); this.thongBao = chay ? "⏸ Cả bầy đứng yên tại chỗ" : "▶ Cả bầy chạy tiếp"; } },
            { n: "⏹ Dừng hẳn, hủy nhiệm vụ", p: "xe đứng tại chỗ", lam: () => gui("Dừng tất cả", () => hn.lenhChu("dừng lại")), xn: "Hủy nhiệm vụ đang chạy?" },
            { n: "🏠 Gọi cả bầy về trạm", lam: () => gui("Cả bầy về trạm", () => hn.lenh("tram")), xn: "Gọi cả bầy về trạm?" },
            { n: "🚗 Gọi riêng một xe…", di: { id: "dsxe" } },
            { n: "▶ Đổi sang nhiệm vụ khác…", di: { id: "giao" } } ] }; }
        case "dsxe": return { td: "Từng xe", muc: hn.xe.map(c => { const s = M.trangThai(hn, c); return { n: `${c.ten} · ${s.chinh}`, p: `${hn.pinOn ? s0(c.pin) + " % · " : ""}${s.song == null ? "mất sóng" : "sóng " + (s.song <= 1 ? "trực tiếp" : s.song - 1 + " chặng")}`, di: { id: "xe", i: c.i }, noi: s.ma === "loi" || s.ma === "hetpin" }; }) };
        case "xe": { const c = hn.xe[p.i], s = M.trangThai(hn, c), L = Object.keys(c.loi), ok = xeOk(c);
          return { td: `${c.ten} – chi tiết`, info: this.the(c, s, true), muc: [
            { n: "🏠 Về trạm", tat: !ok || !!L.length, lam: () => gui(`${c.ten} về trạm`, () => hn.lenhChu(`${c.ten} về trạm`)) },
            { n: "⚡ Về sạc ngay", tat: !ok || !hn.pinOn || c.pinMode === "sac" || !!L.length, p: hn.pinOn ? "" : "đang tắt mô phỏng pin", lam: () => { c.pinMode = "ve"; gui(`${c.ten} về sạc`, () => hn.toiTram ? hn.toiTram(c) : hn.lenhChu(`${c.ten} về trạm`)); } },
            { n: "🆘 Ưu tiên thoát kẹt", p: c.ket ? "đang kẹt" : "lùi, xoay, tiến ra khỏi chỗ hẹp", tat: !!(c.loi.pitreo || c.loi.hetpin), lam: () => { hn.thoatKet(c.i, true); this.thongBao = `🆘 ${c.ten}: ưu tiên thoát kẹt`; } },
            { n: "⏹ Dừng xe này", tat: !ok || !c.path, lam: () => { c.path = null; c.trangThai = "dừng"; this.thongBao = `› ${c.ten} dừng tại chỗ`; } },
            { n: "🎯 Gửi tới phòng…", tat: !ok || !!L.length, di: { id: "chonPhongXe", i: c.i } },
            L.includes("hetpin") ? { n: "🔋 Đã thay pin xong", lam: () => { hn.khoiPhuc(c.i); c.pin = 100; c.pinMode = null; this.thongBao = `🔋 ${c.ten} đã thay pin`; } }
              : { n: "🔧 Đánh dấu đã sửa xong", tat: !L.length, p: L.length ? "xe sẽ nhận việc trở lại" : "xe không có lỗi", lam: () => { api.goi(() => hn.khoiPhuc(c.i), `${c.ten} đã sửa`); this.thongBao = `🔧 ${c.ten} hoạt động lại`; } } ] }; }
        case "chonPhongXe": { const c = hn.xe[p.i]; return { td: `${c.ten} tới phòng nào?`, muc: Object.entries(hn.H.ROOMS).map(([k, R]) => ({ n: R.name, lam: () => gui(`${c.ten}: tới ${R.name}`, () => hn.lenh("diem", { i: c.i, p: { x: R.center.x, y: R.center.y } })) })) }; }
        case "canhbao": return { td: "Cảnh báo & sự cố", info: cb.length ? "" : `<p class="mt-g">✔ Không có cảnh báo.</p>`, muc: cb.flatMap(a => {
            if (a.k === "anninh") return [{ n: a.s, p: "OK: đã biết, tắt còi – xe quay lại việc", lam: () => { this.daBiet.add(a.k); hn.ketThucAnNinh("Đã xác nhận tại trạm."); this.thongBao = "🔕 Đã tắt còi"; } },
              { n: "   ↳ Người lạ đã rời đi", lam: () => { hn.boNguoi(0); this.thongBao = "✅ Kết thúc báo động"; } }];
            if (a.c && a.k.startsWith("ket")) return [{ n: a.s, p: "OK: ra lệnh ưu tiên thoát kẹt ngay", lam: () => { hn.thoatKet(a.c.i, true); this.thongBao = `🆘 ${a.c.ten}: ưu tiên thoát kẹt`; } }];
            if (a.c && (a.k.startsWith("loi") || a.k.startsWith("hp"))) return [{ n: a.s, p: "OK: mở xe này", di: { id: "xe", i: a.c.i } }];
            if (a.k.startsWith("song")) return [{ n: a.s, p: hn.chuyenTiep ? "bầy đang tự cử xe làm trạm chuyển tiếp" : "OK: bật tự chuyển tiếp sóng", lam: () => { if (!hn.chuyenTiep) api.dat("ctOn", true); } }];
            return [{ n: a.s, p: "OK: gọi về sạc", di: { id: "xe", i: a.c.i } }]; }) };
        case "baocao": { const N = hn.nhiemVu, kp = hn.kp, ev = hn.nhatKy.filter(e => /⚠|🪫|🚨|💥|📡/.test(e.s)), nho = Object.keys(hn.triNho || {}).length;
          return { td: "Báo cáo sau hành trình", info: N ? `<table class="mt-tb"><tr><td>Nhiệm vụ</td><td>${esc(TENNV[N.loai] || N.loai)} · ${N.tXong != null ? "xong sau " + s0(N.tXong) + " s" : "chưa xong"}</td></tr>${kp ? `<tr><td>Bản đồ</td><td>${s0(kp.pct)} % mặt bằng</td></tr>` : ""}<tr><td>Quãng đường</td><td>${hn.xe.map(c => `${c.ten} ${f1(c.quang || 0)} m`).join(" · ")}</td></tr><tr><td>Va chạm</td><td>${hn.xe.map(c => `${c.ten} ${c.cham}`).join(" · ")}</td></tr>${hn.pinOn ? `<tr><td>Pin còn</td><td>${hn.xe.map(c => `${c.ten} ${s0(c.pin)}%`).join(" · ")}</td></tr>` : ""}<tr><td>Sự cố</td><td>${ev.length} lần</td></tr><tr><td>Đồ vật đã nhớ</td><td>${nho}</td></tr></table>` : `<p class="mt-g">Chưa có hành trình nào.</p>`, muc: [
            { n: "🏠 Cả bầy về trạm & sạc", lam: () => gui("Cả bầy về trạm", () => hn.lenh("tram")) },
            { n: "📜 Xem sự cố trong hành trình", tat: !ev.length, di: { id: "sucol" } },
            { n: "🧠 Xem đồ vật đã nhớ", tat: !nho, di: { id: "nho" } },
            { n: "💾 Tải nhật ký (.txt)", lam: () => { api.taiNhatKy(); this.thongBao = "💾 Đã tải nhật ký"; } },
            { n: "🗑 Xoá trí nhớ đồ vật", tat: !nho, xn: "Xoá toàn bộ trí nhớ đồ vật? Không hoàn tác được.", lam: () => { api.quen(); this.thongBao = "🗑 Đã xoá trí nhớ"; } } ] }; }
        case "sucol": return { td: "Sự cố trong hành trình", info: `<div class="mt-ds">${hn.nhatKy.filter(e => /⚠|🪫|🚨|💥|📡/.test(e.s)).slice(-12).reverse().map(e => `<div>${s0(e.t)} s · ${esc(e.s)}</div>`).join("")}</div>`, muc: [] };
        case "nho": { const T = hn.triNho || {}; return { td: "Đồ vật đã nhớ", muc: Object.entries(T).map(([id, m]) => { const o = hn.sc.obstacles.find(q => q.id === id); return { n: o ? o.label : id, p: `thấy ${m.lan || 1} lần`, di: { id: "chonXe", viec: { loai: "vat", id, ten: "Tới " + (o ? o.label : id) } } }; }) }; }
        case "caidat": { const b = (id, n, p2) => { const v = api.lay(id); return { n: `${v ? "☑" : "☐"} ${n}`, p: p2, lam: () => { api.dat(id, !v); this.thongBao = `${n}: ${!v ? "BẬT" : "TẮT"}`; } }; };
          const vong = (id, n) => { const o = api.chonLua(id); return { n: `${n}: ${o.ten}`, p: "OK để đổi", lam: () => { api.doi(id); this.thongBao = `${n}: ${api.chonLua(id).ten}`; } }; };
          return { td: "Bật / tắt tính năng", info: `<p class="mt-g">Đổi được cả khi bầy đang chạy.</p>`, muc: [
            b("dpOn", "Điều phối bầy (đấu giá, nhịp 1 Hz)"), b("pinOn", "Hao pin & tự về sạc"), vong("pinMul", "Tốc độ hao pin"), vong("song", "Tầm sóng"),
            b("ctOn", "Tự làm trạm chuyển tiếp"), b("dvOn", "Tự định vị (lidar)", "tắt = coi như biết vị trí thật"), b("kpMat", "Khám phá khi mất sóng", "chỉ trao bản đồ khi gặp nhau"), b("cuOn", "So sánh với bản cũ", "dựng lại từ đầu") ] }; }
        case "xn": return { td: "Xác nhận", info: `<p class="mt-xnq">${esc(p.q)}</p>`, muc: [{ n: "✔ Đồng ý", lam: () => { this.st.pop(); this.sel.pop(); p.lam(); } }, { n: "✖ Hủy", lam: () => this.lui() }] };
      }
      return { td: "?", muc: [] };
    }
    the(c, s, chiTiet) {
      const hn = this.hn, L = Object.keys(c.loi || {});
      return `<div class="mt-xe" style="border-left:5px solid ${s.ma === "xong" ? "#1A9E45" : s.mau === "#FFFFFF" ? "#9AA3B2" : s.mau}"><div class="mt-h"><b style="color:${c.mau}">${c.ten}</b><span>${esc(s.chinh)}</span></div>
        <div class="mt-p">${esc(s.phu)}</div><div class="mt-b"><span><i style="width:${Math.round(s.pin)}%;background:${s.pin < 25 ? "#E3121B" : "#1A9E45"}"></i></span><em>${hn.pinOn ? Math.round(s.pin) + "%" : "–"}</em><em>${s.song == null ? "✖ sóng" : "📶 " + (s.song <= 1 ? "trực tiếp" : s.song - 1 + " chặng")}</em></div>
        ${chiTiet ? `<div class="mt-p">Đã đi ${f1(c.quang || 0)} m · chạm ${c.cham} · ${hn.tuDinhVi ? "sai số định vị ±" + Math.round(100 * (c.locErr || 0)) + " cm" : "biết vị trí thật"}${L.length ? " · lỗi: " + L.join(", ") : ""}</div>` : ""}</div>`;
    }
    /* ---------- điều hướng ---------- */
    cur() { return this.trang(this.st[this.st.length - 1]); }
    home() { this.st = [{ id: "home" }]; this.sel = [0]; this.xn = null; this.ve(); }
    lui() { if (this.st.length > 1) { this.st.pop(); this.sel.pop(); } this.ve(); }
    vao(p) { this.st.push(p); this.sel.push(0); this.ve(); }
    chon() { const P = this.cur(), m = P.muc[this.sel[this.sel.length - 1]]; if (!m || m.tat) return;
      if (m.xn) return this.vao({ id: "xn", q: m.xn, lam: m.lam }); if (m.di) return this.vao(m.di); if (m.lam) { m.lam(); this.ve(); } }
    nut(k) { if (k === "khan") { this.api.goi(() => this.hn.lenhChu("dừng lại"), "DỪNG KHẨN"); this.thongBao = "🛑 DỪNG KHẨN – cả bầy đứng yên"; this.home(); }
      else if (k === "len" || k === "xuong") this.phim({ key: k === "len" ? "ArrowUp" : "ArrowDown", preventDefault() {} });
      else if (k === "ok") this.chon(); else if (k === "lui") this.lui(); else if (k === "nha") this.home(); }
    phim(e) {
      const P = this.cur(), n = P.muc.length, d = this.sel.length - 1; let used = true;
      const buoc = dir => { if (!n) return; let i = this.sel[d]; for (let k = 0; k < n; k++) { i = (i + dir + n) % n; if (!P.muc[i].tat) break; } this.sel[d] = i; this.ve(); };
      switch (e.key) {
        case "ArrowDown": buoc(1); break; case "ArrowUp": buoc(-1); break;
        case "Enter": case "ArrowRight": case " ": this.chon(); break;
        case "Escape": case "ArrowLeft": case "Backspace": this.lui(); break;
        case "Home": case "h": this.home(); break;
        case "s": case "S": this.nut("khan"); break;
        default: if (/^[1-9]$/.test(e.key) && +e.key <= n) { this.sel[d] = +e.key - 1; this.chon(); } else used = false;
      }
      if (used && e.preventDefault) e.preventDefault();
    }
    ve() {
      const hn = this.hn; if (!hn) return; const P = this.cur(), d = this.sel.length - 1; if (this.sel[d] >= P.muc.length) this.sel[d] = Math.max(0, P.muc.length - 1);
      const cb = this.canhBao(), lcd = this.el.classList.contains("lcd"), duong = this.st.map(p => p.id === "home" ? "Menu" : this.trang(p).td.split(" – ")[0].split(":")[0]).join(" › ");
      const moi = cb.find(a => a.muc >= 2 && !this.daBiet.has(a.k));
      this.el.innerHTML = `<div class="mt-top"><b>🏠 TRẠM</b><span>${hn.xe.length} xe · ${cb.length ? `<b style="color:#E3121B">${cb.length} cảnh báo</b>` : "ổn định"}</span><span>${s0(hn.t)} s</span></div>
        ${moi && P.td !== "Cảnh báo & sự cố" ? `<div class="mt-canh" data-i="-1" style="cursor:pointer">${esc(moi.s)} <u data-nut="cb">xem</u></div>` : ""}
        <div class="mt-duong">${esc(duong)}</div><div class="mt-td">${esc(P.td)}</div>${P.info || ""}
        <div class="mt-menu" role="listbox">${P.muc.map((m, i) => `<div class="mt-muc${i === this.sel[d] ? " on" : ""}${m.tat ? " tat" : ""}${m.noi ? " noi" : ""}" data-i="${i}" role="option" aria-selected="${i === this.sel[d]}"><span class="mt-so">${i < 9 ? i + 1 : ""}</span><span class="mt-n">${esc(m.n)}${m.so ? ` <b class="mt-bad">${m.so}</b>` : ""}${m.p && !lcd ? `<small>${esc(m.p)}</small>` : ""}</span>${m.di ? "<span>›</span>" : ""}</div>`).join("") || `<div class="mt-g">— không có mục —</div>`}</div>
        ${this.thongBao ? `<div class="mt-tb2">${esc(this.thongBao)}</div>` : ""}
        <div class="mt-phim"><button data-nut="lui" aria-label="Quay lại">◀</button><button data-nut="len" aria-label="Lên">▲</button><button data-nut="xuong" aria-label="Xuống">▼</button><button data-nut="ok">OK</button><button data-nut="nha" aria-label="Menu chính">≡</button><button data-nut="khan" class="mt-khan">🛑 DỪNG</button></div>
        <div class="mt-goiy">Phím: ▲▼ chọn · Enter mở · Esc lùi · 1–9 chọn nhanh · H menu · S dừng khẩn</div>`;
      const cbEl = this.el.querySelector("[data-nut=cb]"); if (cbEl) cbEl.parentElement.onclick = ev => { ev.stopPropagation(); this.daBiet.add(moi.k); this.st = [{ id: "home" }, { id: "canhbao" }]; this.sel = [4, 0]; this.ve(); };
    }
  }
  root.ManHinh.Tram = Tram;
  root.ManHinh.CSS += `.mt-duong{font-size:11px;color:#7A8699;margin-bottom:2px}.mt-td{font-weight:700;margin-bottom:6px}
  .mt-pha{display:inline-block;border-radius:12px;padding:2px 10px;font-weight:700;font-size:12px;margin-bottom:6px}.mt-truoc{background:#EAF0FB;color:#1F5FD6}.mt-trong{background:#FDF3D7;color:#8A6400}.mt-sau{background:#EAF7EE;color:#1A7F37}
  .mt-menu{border:1px solid #E3E8EF;border-radius:10px;overflow:hidden;margin:6px 0}.mt-muc{display:flex;gap:8px;align-items:center;padding:8px 10px;border-top:1px solid #EEF1F6;cursor:pointer;min-height:40px}.mt-muc:first-child{border-top:0}
  .mt-muc.on{background:#E8EEF8;box-shadow:inset 4px 0 0 #8B1A1A}.mt-muc.tat{opacity:.45;cursor:not-allowed}.mt-muc.noi .mt-n{font-weight:700}.mt-n{flex:1}.mt-n small{display:block;color:#7A8699;font-size:11px}
  .mt-so{width:16px;color:#9AA3B2;font-size:11px}.mt-bad{background:#E3121B;color:#fff;border-radius:9px;padding:0 6px;font-size:11px}
  .mt-tb2{background:#F1F4F9;border-radius:8px;padding:5px 8px;font-size:12px;margin:4px 0}.mt-g{color:#55627A;font-size:12px;margin:4px 0}.mt-xnq{font-weight:700;color:#8B1A1A}
  .mt-phim{display:flex;gap:4px;margin-top:6px}.mt-phim button{flex:1;padding:8px 0;font-size:14px;min-width:0}.mt-phim .mt-khan{flex:2;background:#E3121B;color:#fff;border-color:#B30E15;font-weight:700}
  .mt-goiy{font-size:10.5px;color:#9AA3B2;margin-top:4px;text-align:center}.mt-tb{width:100%;font-size:12px;border-collapse:collapse}.mt-tb td{padding:3px 4px;border-top:1px solid #EEF1F6;vertical-align:top}.mt-tb td:first-child{color:#55627A;white-space:nowrap}
  .mt-ds{font-size:11.5px;max-height:220px;overflow:auto}.mt-man:focus{outline:2px solid #8B1A1A;outline-offset:2px}.mt-man.lcd .mt-goiy,.mt-man.lcd .mt-duong{display:none}`;
})(typeof globalThis !== "undefined" ? globalThis : this);
