/* Giao diện Điều phối bầy – NGUYỄN SỸ HIỆP, ICTU (mô-đun riêng, dùng dieuphoi.js; mặc định TẮT) */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), S = () => window.__rbd, LS = "rbd.dp";
  function ui() {
    const fault = $("hsFaultOn"); if (!fault) return setTimeout(ui, 300);
    const g = document.createElement("div"); g.className = "grp";
    g.innerHTML = `<div class="gt">🧭 Điều phối bầy<button class="hlp" data-help="hDp" title="Giải thích" aria-label="Giải thích">ⓘ</button></div>
      <label class="ck"><input type="checkbox" id="dpOn"><span class="ckt">Bật điều phối: bảng trạng thái chung, phân việc kiểu đấu giá, đồng thuận khi báo “đã thấy”</span></label>
      <label class="ck"><input type="checkbox" id="dpFake"><span class="ckt">📷 Giả lập camera nhận nhầm (thử xem bầy có chặn được tin sai không)</span></label>
      <div class="row" style="gap:6px;align-items:center;margin:6px 0"><span class="note" style="margin:0">Xem bảng của</span>
        <select id="dpWho" aria-label="Chọn robot" style="min-height:36px;border:1px solid var(--line);border-radius:9px;background:#fff;color:var(--navy2)"></select></div>
      <div id="dpBang" class="note" style="overflow-x:auto"></div>`;
    fault.closest(".grp").after(g);
    try { const j = JSON.parse(localStorage.getItem(LS) || "{}"); $("dpOn").checked = !!j.on; $("dpFake").checked = !!j.fake; } catch (e) { /* bỏ qua */ }
    const luu = () => { try { localStorage.setItem(LS, JSON.stringify({ on: $("dpOn").checked, fake: $("dpFake").checked })); } catch (e) { /* đầy */ } };
    $("dpOn").onchange = $("dpFake").onchange = luu;
    setInterval(ve, 1000);
  }
  function ve() {
    const s = S(); if (!s || !s.sw) return; const sw = s.sw;
    sw.dpOn = $("dpOn").checked; sw.dpFake = $("dpFake").checked && sw.dpOn;
    const sel = $("dpWho"), names = sw.robots.map(r => r.name);
    if (sel.options.length !== names.length) sel.innerHTML = names.map(n => `<option>${n}</option>`).join("");
    const E = $("dpBang");
    if (!sw.dpOn) { E.innerHTML = "Đang tắt – bầy chạy theo cách cũ."; return; }
    const r = sw.robots.find(x => x.name === sel.value) || sw.robots[0], B = (r && r.dpBang) || {};
    const rows = Object.keys(B).sort().map(k => { const v = B[k], tuoi = sw.t - v.t, mat = tuoi > 30;
      return `<tr style="border-top:1px solid var(--line);${mat ? "color:#8B1A1A" : ""}"><td><b>${k}</b></td><td>${v.phong && window.RobotHouse.ROOMS[v.phong] ? window.RobotHouse.ROOMS[v.phong].name : "–"}</td><td>${v.pin} %</td><td>${v.viec ? sw.dpTen(v.viec) : "rảnh"}</td><td>${mat ? "mất tích" : tuoi.toFixed(0) + " s"}</td></tr>`; }).join("");
    const d = sw.dpDem ? ` · tin nhầm đã chặn: <b>${sw.dpDem.nham}</b> · tin đã xác nhận: <b>${sw.dpDem.xacnhan}</b>` : "";
    E.innerHTML = `Bảng trạng thái mà <b>${r ? r.name : "–"}</b> đang biết${d}<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:4px"><tr style="text-align:left;color:#0B2545"><th>Xe</th><th>Ở</th><th>Pin</th><th>Việc</th><th>Tin cách đây</th></tr>${rows || '<tr><td colspan="5">Chưa có – hãy giao một nhiệm vụ.</td></tr>'}</table>`;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ui); else ui();
})();
