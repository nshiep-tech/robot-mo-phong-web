/* Giao diện Khám phá chung – NGUYỄN SỸ HIỆP, ICTU (tab riêng, dùng khampha.js; không đụng dữ liệu nhà/đồ vật/trí nhớ) */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), S = () => window.__rbd, LS = "rbd.kp";
  let cv = null, ver = "", opt = { fog: true, xem: "chung" };
  try { Object.assign(opt, JSON.parse(localStorage.getItem(LS) || "{}")); } catch (e) { /* bỏ qua */ }
  const luu = () => { try { localStorage.setItem(LS, JSON.stringify(opt)); } catch (e) { /* đầy */ } };
  const sw = () => S() && S().sw;

  function init() {
    if (!$("kpGo")) return setTimeout(init, 300);
    $("kpFog").checked = opt.fog;
    $("kpFog").onchange = () => { opt.fog = $("kpFog").checked; luu(); ver = ""; };
    $("kpXem").onchange = () => { opt.xem = $("kpXem").value; luu(); ver = ""; };
    $("kpGo").onclick = () => { const s = sw(); if (!s) return;
      if (!s.robots.some(r => !r.failed)) { alert("Không còn xe nào hoạt động."); return; }
      const v2 = $("v2d"); if (v2 && !v2.classList.contains("on")) v2.click();
      s.kpStart({ han: 900 }); ver = ""; if (window.__rbdPlay) window.__rbdPlay(); };
    $("kpStop").onclick = () => { const s = sw(); if (s && s.kp) { s.kpStop("⏹ Dừng khám phá chung."); if (s.gridReturn) s.gridReturn(s.robots.filter(r => !r.failed)); } };
    setInterval(bang, 1000);
  }
  function bang() {
    const s = sw(), E = $("kpStat"); if (!s || !E) return;
    const sel = $("kpXem"), ops = ["chung"].concat(s.robots.map(r => r.name));
    if (sel.options.length !== ops.length) { sel.innerHTML = ops.map(o => `<option value="${o}">${o === "chung" ? "Bản đồ chung (trạm)" : "Bản đồ riêng của " + o}</option>`).join(""); sel.value = ops.includes(opt.xem) ? opt.xem : "chung"; }
    const K = s.kp;
    if (!K) { E.innerHTML = "Chưa chạy. Bấm <b>▶ Bắt đầu</b>: bầy coi như chưa biết gì về nơi này."; $("kpBar").style.width = "0%"; $("kpChart").innerHTML = ""; return; }
    const t = (K.xong ? K.tXong : s.t - K.t0);
    $("kpBar").style.width = K.pct.toFixed(0) + "%";
    const rows = s.robots.map(r => `<tr style="border-top:1px solid var(--line)"><td><b style="color:${r.color || "#0B2545"}">${r.name}</b></td><td>${(r.kpPct || 0).toFixed(0)} %</td><td>${r.kpMap ? r.kpMap.moi : 0}</td><td>${r.failed ? "hỏng" : r.batMode ? "đi sạc" : K.xong ? "xong" : r.kpT ? "tới biên" : r.gp ? "nhường đường" : "tìm biên"}</td></tr>`).join("");
    E.innerHTML = `<b>${K.pct.toFixed(0)} %</b> mặt bằng · ${t.toFixed(0)} s${K.xong ? " · <b>đã xong</b>" : ""}
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px"><tr style="text-align:left;color:#0B2545"><th>Xe</th><th>Bản đồ riêng</th><th>Ô tự vẽ</th><th>Đang</th></tr>${rows}</table>`;
    const L = K.ls; if (L.length > 1) { const W = 300, Hh = 110, T = Math.max(60, L[L.length - 1].t);
      const pts = L.map(q => `${(q.t / T * W).toFixed(1)},${(Hh - q.pct / 100 * Hh).toFixed(1)}`).join(" ");
      $("kpChart").innerHTML = `<svg viewBox="-28 -6 ${W + 36} ${Hh + 26}" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">
        <line x1="0" y1="${Hh}" x2="${W}" y2="${Hh}" stroke="#C9D2E0"/><line x1="0" y1="${Hh * 0.05}" x2="${W}" y2="${Hh * 0.05}" stroke="#E3E8F0" stroke-dasharray="3 3"/>
        <text x="-4" y="${Hh * 0.05 + 4}" font-size="10" text-anchor="end" fill="#3D4A60">95%</text><text x="-4" y="${Hh + 3}" font-size="10" text-anchor="end" fill="#3D4A60">0</text>
        <polyline points="${pts}" fill="none" stroke="#8B1A1A" stroke-width="2"/><text x="${W}" y="${Hh + 16}" font-size="10" text-anchor="end" fill="#3D4A60">${T.toFixed(0)} s</text></svg>`; }
  }
  function draw(g, sx, sy, sl) {
    const s = sw(), K = s && s.kp; if (!K) return;
    const g0 = K.g0, src = opt.xem === "chung" ? K.chung : (s.robots.find(r => r.name === opt.xem) || {}).kpMap?.st || K.chung;
    if (!cv) cv = document.createElement("canvas");
    const key = opt.xem + "|" + opt.fog + "|" + Math.floor(s.t * 2);
    if (key !== ver) { ver = key; cv.width = g0.nx; cv.height = g0.ny; const cx = cv.getContext("2d"), im = cx.createImageData(g0.nx, g0.ny), d = im.data;
      for (let j = 0; j < g0.ny; j++) for (let i = 0; i < g0.nx; i++) { const v = src[j * g0.nx + i], o = ((g0.ny - 1 - j) * g0.nx + i) * 4;
        if (v === 2) { d[o] = 19; d[o + 1] = 49; d[o + 2] = 92; d[o + 3] = 235; } else if (v === 1) { d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = opt.fog ? 0 : 60; } else if (opt.fog) { d[o] = 214; d[o + 1] = 218; d[o + 2] = 226; d[o + 3] = 238; } }
      cx.putImageData(im, 0, 0); }
    g.save(); g.imageSmoothingEnabled = false; g.drawImage(cv, sx(g0.x0), sy(g0.y0 + g0.ny * g0.cs), sl(g0.nx * g0.cs), sl(g0.ny * g0.cs)); g.restore();
    for (const r of s.robots) if (r.kpT && !K.xong) { const x = sx(r.kpT.x), y = sy(r.kpT.y), k = Math.max(5, sl(0.09));
      g.fillStyle = r.color || "#8B1A1A"; g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - k); g.lineTo(x + k, y); g.lineTo(x, y + k); g.lineTo(x - k, y); g.closePath(); g.fill(); g.stroke(); }
  }
  window.KhamPha = { draw, busy: () => !!(sw() && sw().kpBusy && sw().kpBusy()) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
