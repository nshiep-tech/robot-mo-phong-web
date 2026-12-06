/* Giao diện Ký ức dài hạn + Thi đua có/không ký ức – NGUYỄN SỸ HIỆP, ICTU (mô-đun riêng, dùng kyuc.js) */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), K = window.RobotMemory, LS = "rbd.kyuc";
  const S = () => window.__rbd, H = () => window.RobotHouse;
  let mem = null, savedRev = -1, race = null, sel = 0;

  function load() {
    try { const j = JSON.parse(localStorage.getItem(LS) || "null"); if (j && j.maps) { mem = new K.Memory(j); stat(); return; } } catch (e) { /* hỏng thì nạp lại */ }
    mem = new K.Memory(); fromGit(true);
  }
  async function fromGit(quiet) {
    try { const r = await fetch("kyuc/kyuc_chung.json?v=" + Date.now()); const j = await r.json(); mem.merge(j); save(); stat(quiet ? "" : "Đã nạp ký ức chung từ GitHub."); }
    catch (e) { stat("Không tải được ký ức chung (mất mạng?)."); }
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify(mem.toJSON())); savedRev = mem.rev; } catch (e) { /* đầy bộ nhớ */ } }
  function stat(msg) {
    const E = $("kyStat"); if (!E || !mem || !H()) return; const st = mem.stats(H().KEY || "nha"), M = mem.map(H().KEY || "nha");
    const objs = Object.values(M.objects).sort((a, b) => b.conf - a.conf).slice(0, 8).map(o => `${o.label} <small>(${Math.round(o.conf * 100)}%)</small>`).join(", ");
    E.innerHTML = (msg ? `<div><b>${msg}</b></div>` : "") + `Bản đồ này: nhớ <b>${st.objects}</b> đồ vật · <b>${st.hot}</b> ô từng va chạm · <b>${st.eps}</b> nhiệm vụ đã ghi.` + (objs ? `<div style="margin-top:2px">${objs}${st.objects > 8 ? "…" : ""}</div>` : "");
  }
  function sync() {   // gắn kho ký ức chung vào bầy đang chạy trên sân (bầy được tạo lại khi đổi bản đồ)
    const s = S(); if (!s || !s.sw || !mem) return;
    if (s.sw.mem !== mem) s.sw.mem = mem; s.sw.memOn = $("kyOn").checked;
    if (mem.rev !== savedRev) { save(); stat(); }
  }

  /* ---------- thi đua ---------- */
  function startRace() {
    const s = S(), brain = s && s.brains && (s.brains.hoc_thang_300k || s.brains[s.controllerId]);
    if (!brain) { alert("Bộ não chưa nạp xong, thử lại sau vài giây."); return; }
    const objs = K.raceObjects(H(), window.RobotCore); if (!objs.length) { alert("Bản đồ này không có đồ vật để thi."); return; }
    let q = 7; for (let i = objs.length - 1; i > 0; i--) { q = (q * 16807) % 2147483647; const j = q % (i + 1); [objs[i], objs[j]] = [objs[j], objs[i]]; }
    const start = $("kyFromGit").checked ? new K.Memory(JSON.parse(JSON.stringify(mem.toJSON()))) : null;
    race = K.makeRace({ C: window.RobotCore, H: H(), SW: window.RobotSwarm, brain, objs, rounds: +$("kyRounds").value, seed: 7, mem: start });
    $("kyRace").disabled = true; $("kyRace").textContent = "Đang chạy…"; $("kyRes").innerHTML = ""; sel = 0;
    const tick = () => { const done = race.step(500); $("kyProg").firstElementChild.style.width = (race.progress() * 100).toFixed(0) + "%";
      if (race.results.length && race.results[race.results.length - 1].B) show(false);
      if (!done) setTimeout(tick, 0); else { $("kyRace").disabled = false; $("kyRace").textContent = "▶ Chạy lại"; show(true);
        mem.merge(race.mem.toJSON()); save(); stat("Ký ức xe A sau thi đua đã gộp vào kho chung."); } };
    setTimeout(tick, 30);
  }
  const fmt = x => x.found ? x.t.toFixed(0) + " s" : "không thấy";
  function show(final) {
    const R = race.results.filter(r => r.A && r.B), E = $("kyRes"); if (!R.length) return;
    const tA = R.reduce((a, r) => a + (r.A.found ? r.A.t : 240), 0), tB = R.reduce((a, r) => a + (r.B.found ? r.B.t : 240), 0);
    const bA = R.reduce((a, r) => a + r.A.bumps, 0), bB = R.reduce((a, r) => a + r.B.bumps, 0), mx = Math.max(10, ...R.map(r => Math.max(r.A.t || 240, r.B.t || 240)));
    const W = 300, BH = 120, bw = W / R.length;
    const bars = R.map((r, i) => { const a = (r.A.found ? r.A.t : 240) / mx * BH, b = (r.B.found ? r.B.t : 240) / mx * BH, x = i * bw;
      return `<g data-i="${i}" style="cursor:pointer"><rect x="${x + bw * 0.12}" y="${BH - a}" width="${bw * 0.36}" height="${Math.max(1, a)}" fill="#0B2545"/><rect x="${x + bw * 0.52}" y="${BH - b}" width="${bw * 0.36}" height="${Math.max(1, b)}" fill="#8B1A1A"/><text x="${x + bw / 2}" y="${BH + 13}" font-size="10" text-anchor="middle" fill="#3D4A60">${i + 1}</text>${r.A.mem ? `<text x="${x + bw * 0.3}" y="${BH - a - 3}" font-size="9" text-anchor="middle" fill="#0B2545">🧠</text>` : ""}</g>`; }).join("");
    E.innerHTML = `<div class="note" style="margin:8px 0 4px">${final ? "<b>Kết quả:</b> " : "Đang chạy… "}tổng thời gian tìm – <b style="color:#0B2545">A: ${tA.toFixed(0)} s</b>, <b style="color:#8B1A1A">B: ${tB.toFixed(0)} s</b>${tB > 0 ? ` → A nhanh hơn <b>${Math.round((1 - tA / tB) * 100)}%</b>` : ""}; va chạm A ${bA}, B ${bB}.</div>
      <svg viewBox="0 0 ${W} ${BH + 18}" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">${bars}</svg>
      <div class="note" style="margin:2px 0 6px">Cột xanh = xe A (🧠 = lượt dùng ký ức), cột đỏ = xe B; cao = lâu. Bấm vào cột hoặc dòng để xem đường đi.</div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr style="text-align:left;color:#0B2545"><th>#</th><th>Tìm</th><th>A (ký ức)</th><th>B</th></tr>${R.map((r, i) => `<tr data-i="${i}" style="cursor:pointer;border-top:1px solid var(--line);${i === sel ? "background:#F4F7FC" : ""}"><td>${i + 1}</td><td>${r.A.label}</td><td>${fmt(r.A)}${r.A.mem ? " 🧠" : ""} · ${r.A.bumps} chạm</td><td>${fmt(r.B)} · ${r.B.bumps} chạm</td></tr>`).join("")}</table>
      <div class="row" style="gap:6px;margin-top:8px"><figure style="flex:1;margin:0"><canvas id="kyCA" width="300" height="220" style="width:100%;border:1px solid var(--line);border-radius:8px;background:#fff"></canvas><figcaption class="note" style="margin:2px 0 0;color:#0B2545">Xe A – có ký ức</figcaption></figure>
      <figure style="flex:1;margin:0"><canvas id="kyCB" width="300" height="220" style="width:100%;border:1px solid var(--line);border-radius:8px;background:#fff"></canvas><figcaption class="note" style="margin:2px 0 0;color:#8B1A1A">Xe B – không ký ức</figcaption></figure></div>
      <div id="kyLog" class="note" style="max-height:140px;overflow:auto"></div>`;
    E.querySelectorAll("[data-i]").forEach(n => n.onclick = () => { sel = +n.dataset.i; show(final); });
    if (sel >= R.length) sel = R.length - 1; drawTraj(R[sel]);
  }
  function drawTraj(r) {
    const h = H(), sc = h.buildScenario(h.START, null, []), B = sc.bounds;
    for (const [id, x, col] of [["kyCA", r.A, "#0B2545"], ["kyCB", r.B, "#8B1A1A"]]) {
      const cv = $(id); if (!cv) continue; const g = cv.getContext("2d"), W = cv.width, Hh = cv.height, s = Math.min(W / (B.x1 - B.x0), Hh / (B.y1 - B.y0)) * 0.95;
      const X = v => (W - (B.x1 - B.x0) * s) / 2 + (v - B.x0) * s, Y = v => Hh - ((Hh - (B.y1 - B.y0) * s) / 2 + (v - B.y0) * s);
      g.clearRect(0, 0, W, Hh); g.fillStyle = "#FAFAF7"; g.fillRect(0, 0, W, Hh);
      for (const o of sc.obstacles) { if (o.kind === "mover") continue; g.fillStyle = o.kind === "wall" ? "#8A94A6" : "#D9CDB8"; if (o.kind === "cyl") { g.beginPath(); g.arc(X(o.x), Y(o.y), o.r * s, 0, 7); g.fill(); } else g.fillRect(X(o.x - o.hx), Y(o.y + o.hy), 2 * o.hx * s, 2 * o.hy * s); }
      const tg = sc.obstacles.find(o => o.id === r.A.obj); if (tg) { g.strokeStyle = "#E3121B"; g.lineWidth = 2; g.strokeRect(X(tg.x - (tg.hx || tg.r)) - 2, Y(tg.y + (tg.hy || tg.r)) - 2, 2 * (tg.hx || tg.r) * s + 4, 2 * (tg.hy || tg.r) * s + 4); }
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); x.traj.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();
      if (x.traj.length) { const p = x.traj[0], q = x.traj[x.traj.length - 1]; g.fillStyle = "#1E7B4F"; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 4, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 4, 0, 7); g.fill(); }
      g.fillStyle = col; g.font = "bold 11px system-ui"; g.fillText(`${fmt(x)} · ${x.len.toFixed(1)} m`, 6, 14);
    }
    const L = $("kyLog"); if (L) L.innerHTML = "<b>Xe A nghĩ gì (lượt đang xem):</b><br>" + r.A.log.filter(m => /🧠|🎯|❓/.test(m)).map(m => m.replace(/</g, "&lt;")).join("<br>");
  }

  /* ---------- vẽ ký ức trên bản đồ 2D ---------- */
  function draw(g, sx, sy, sl) {
    if (!mem || !$("kyHeat") || !$("kyHeat").checked) return; const M = mem.map(H().KEY || "nha");
    for (const k in M.cost) { const [a, b] = k.split(",").map(Number), v = Math.min(1, M.cost[k] / 4); g.fillStyle = `rgba(227,18,27,${0.15 + 0.45 * v})`; g.fillRect(sx(a * K.CELL - K.CELL / 2), sy(b * K.CELL + K.CELL / 2), sl(K.CELL), sl(K.CELL)); }
    g.font = "bold 10px system-ui";
    for (const o of Object.values(M.objects)) { const al = 0.35 + 0.65 * o.conf; g.strokeStyle = `rgba(11,37,69,${al})`; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(sx(o.vp.x), sy(o.vp.y)); g.lineTo(sx(o.x), sy(o.y)); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgba(11,37,69,${al})`; g.beginPath(); g.arc(sx(o.vp.x), sy(o.vp.y), 3, 0, 7); g.fill(); g.fillText("🧠", sx(o.x) - 6, sy(o.y) + 4); }
  }

  function init() {
    if (!$("kyOn") || !K) return;
    $("kyOn").checked = localStorage.getItem("rbd.kyOn") === "1"; $("kyHeat").checked = localStorage.getItem("rbd.kyHeat") === "1";
    $("kyOn").onchange = () => { localStorage.setItem("rbd.kyOn", $("kyOn").checked ? "1" : "0"); sync(); };
    $("kyHeat").onchange = () => localStorage.setItem("rbd.kyHeat", $("kyHeat").checked ? "1" : "0");
    $("kyGit").onclick = () => fromGit(false);
    $("kySave").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(mem.toJSON(), null, 1)], { type: "application/json" })); a.download = "kyuc_chung.json"; a.click(); };
    $("kyLoad").onclick = () => $("kyFile").click();
    $("kyFile").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { mem.merge(JSON.parse(await f.text())); save(); stat("Đã gộp tệp ký ức."); } catch (er) { stat("Tệp không đúng định dạng."); } e.target.value = ""; };
    $("kyClear").onclick = () => { if (!confirm("Xóa toàn bộ ký ức lưu trên máy này? (bản trên GitHub không bị xóa)")) return; mem = new K.Memory(); save(); stat("Đã xóa ký ức máy này."); sync(); };
    $("kyRace").onclick = startRace;
    load(); setInterval(sync, 500); setInterval(() => stat(), 4000);
  }
  window.KyUcUI = { draw, get mem() { return mem; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
