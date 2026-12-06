/* =====================================================================
 * GIAO THỨC RA LỆNH CHO BẦY (mô phỏng MQTT + mesh + màn LED trên xe) – mô-đun riêng
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Một lệnh → một GÓI JSON có mã số, chữ ký, thời hạn. Gói đi từ nguồn (điện thoại→trạm, hoặc nói thẳng với 1 xe)
 * rồi LAN qua mạng mesh (mỗi bước nhảy ~0,3 s, chỉ qua các cặp đang có sóng). Lệnh gửi cho 1 xe thì cả bầy vẫn
 * nhận được để biết ai đang làm gì. Mỗi xe báo lại: ✓ đã nhận → ▶ đang làm → ✔ xong (hoặc ✖ từ chối + lý do).
 * Màn LED ảo trên từng xe hiện lệnh vừa hiểu và trạng thái. Lệnh DỪNG KHẨN đi kênh ưu tiên.
 * Thực thi lệnh vẫn dùng đúng bộ xử lý lệnh sẵn có (sendCommand) – mô-đun này chỉ thêm lớp vận chuyển + xác nhận.
 * ===================================================================== */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), S = () => window.__rbd, H = () => window.RobotHouse;
  const HOP = 0.3, KEY = "khoa-anh-Hiep";
  let pk = [], n = 0, shown = null;

  const sign = s => { let h = 2166136261; for (const c of KEY + s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).slice(0, 6); };
  const now = () => (S() && S().sw ? S().sw.t : 0);
  function understand(text) {      // trạm "đọc lại" lệnh nó hiểu (để anh kiểm trước khi gửi)
    const h = H(), t = h.norm ? h.norm(text) : text.toLowerCase(), out = { cmd: "lenh", obj: null, then: [], label: text };
    const to = /^r\s*([1-4])\b/.exec(t); if (to) out.to = "R" + to[1];
    if (/\bdung\b|\bdung lai\b|\bstop\b/.test(t)) { out.cmd = "dung"; out.label = "DỪNG"; return out; }
    const hm = /\b(tim|do tham)\s+(.+)$/.exec(t);
    if (hm) { const q = h.parseCommand("tới " + hm[2].split(/\s(roi|,|sau do)\s/)[0], null); out.cmd = "tim"; out.obj = q && q.type === "object" ? q.id : null;
      const lab = q && q.type === "object" ? (h.FURNITURE.find(f => f.id === q.id) || {}).label : "?"; out.label = "TÌM: " + lab;
      if (/tap trung/.test(t)) out.then.push("TẬP TRUNG"); const w = /cho\s*(\d+)/.exec(t); if (w) out.then.push("CHỜ " + w[1] + "s"); if (/\bve\b/.test(t) && !/khong ve/.test(t)) out.then.push("VỀ TRẠM"); return out; }
    if (/canh gioi|tuan tra/.test(t)) { out.cmd = "canh"; out.label = "CẢNH GIỚI"; return out; }
    if (/kham pha/.test(t)) { out.cmd = "khampha"; out.label = "KHÁM PHÁ"; return out; }
    if (/ve tram|ve sac|ve nha/.test(t)) { out.cmd = "ve"; out.label = "VỀ TRẠM"; return out; }
    const q = h.parseCommand(text.replace(/^r\s*[1-4]\s*/i, ""), null); if (q) { out.cmd = "di"; out.label = "ĐI: " + (q.label || q.id || text); }
    return out;
  }
  function preview() {
    const txt = $("gtTxt").value.trim(), P = $("gtPrev"); if (!txt) { P.innerHTML = ""; return; }
    const u = understand(txt), to = $("gtTo").value === "*" ? (u.to || "*") : $("gtTo").value;
    P.innerHTML = `<div class="note" style="margin:4px 0">Trạm hiểu là: <b style="color:#8B1A1A">${u.label}${u.then.length ? " ▸ " + u.then.join(" ▸ ") : ""}</b> · gửi cho <b>${to === "*" ? "cả bầy" : to}</b>${u.cmd === "tim" && !u.obj ? ' · <b style="color:#E3121B">chưa rõ đồ vật!</b>' : ""}</div>
      <pre style="margin:0;font-size:11px;background:#F6F8FB;border:1px solid var(--line);border-radius:8px;padding:6px;white-space:pre-wrap;color:#24344F">${JSON.stringify({ id: "L" + String(n + 1).padStart(4, "0"), from: "anh_Hiep", to, cmd: u.cmd, obj: u.obj, then: u.then, ttl: 600, sig: sign(txt) })}</pre>`;
  }
  /** tạo gói; src = "tram" hoặc tên robot (nói thẳng với xe) */
  function send(text, opt = {}) {
    const sw = S().sw; if (!sw) return; const u = understand(text);
    const to = opt.to || (u.to || "*"), p = { id: "L" + String(++n).padStart(4, "0"), text, u, to, src: opt.src || "tram", fake: !!opt.fake, stop: u.cmd === "dung" || !!opt.stop,
      t0: now(), rx: {}, st: {}, sig: opt.fake ? null : sign(text), done: false, run: false };
    const origin = p.src === "tram" ? sw.base.name : p.src; p.rx[origin] = p.t0; pk.unshift(p); pk = pk.slice(0, 8); shown = p;
    if (p.src !== "tram") say(`🎙 Anh nói với ${p.src}: “${text}” → ${p.src} đóng gói ${p.id}, chuyển tiếp cho cả bầy.`);
    else say(`📱 Điện thoại gửi ${p.id} lên trạm: ${u.label}${u.then.length ? " ▸ " + u.then.join(" ▸ ") : ""} (${to === "*" ? "cả bầy" : to}).`);
    if (window.__rbdPlay) window.__rbdPlay(); render();
  }
  function say(m) { const sw = S().sw; if (sw) sw.say(m); }
  function tick() {
    const s = S(); if (!s || !s.sw || !pk.length) return; const sw = s.sw, t = now();
    for (const p of pk) {
      if (p.done) continue;
      // lan theo mesh: mỗi cặp đang có sóng, sau HOP giây
      for (const [a, b] of sw.links || []) for (const [x, y] of [[a, b], [b, a]]) if (p.rx[x.name] != null && p.rx[y.name] == null && t - p.rx[x.name] >= (p.stop ? HOP / 3 : HOP)) p.rx[y.name] = t;
      for (const r of sw.robots) {
        const got = p.rx[r.name] != null, st = p.st[r.name];
        if (!got || r.failed) continue;
        if (!st) {
          if (p.fake) { p.st[r.name] = { s: "✖", why: "không chữ ký – từ chối", t }; continue; }
          if (t - p.t0 > 600) { p.st[r.name] = { s: "✖", why: "quá hạn", t }; continue; }
          p.st[r.name] = { s: "✓", t };
          if (p.stop) { r.nav.reset(); r.gp = null; r.hold = false; p.st[r.name] = { s: "■", why: "đã dừng", t };
            for (const q of pk) if (q !== p && q.st[r.name] && "✓▶".includes(q.st[r.name].s)) q.st[r.name] = { s: "■", why: "bị dừng bởi " + p.id, t }; continue; }
          if (p.to !== "*" && p.to !== r.name) { p.st[r.name] = { s: "ⓘ", why: `${p.to} làm, mình chờ`, t }; continue; }
        }
      }
      // thực thi: lệnh cả bầy chạy khi trạm (hoặc xe nguồn) đã phát; lệnh riêng chạy khi xe đích nhận được
      if (!p.run && !p.fake) {
        const tgt = p.to === "*" ? null : sw.robots.find(r => r.name === p.to);
        const ready = p.stop ? false : p.to === "*" ? true : tgt && p.rx[tgt.name] != null;
        if (ready) { p.run = true; const txt = p.to !== "*" && !/^r\s*[1-4]/i.test(p.text) ? p.to + " " + p.text : p.text; if (window.__rbdSend) window.__rbdSend(txt); p.runT = t; }
        if (p.stop && sw.robots.every(r => r.failed || p.rx[r.name] != null)) { sw.mission = null; sw.homing = null; p.run = true; say(`🛑 ${p.id} DỪNG KHẨN: cả bầy đã dừng sau ${(t - p.t0).toFixed(1)} s.`); }
      }
      // trạng thái làm việc
      for (const r of sw.robots) { const st = p.st[r.name]; if (!st || st.s === "✖" || st.s === "ⓘ" || st.s === "■") continue;
        const busy = r.nav.busy || !!r.gp || !!r.secu;
        if (p.run && busy && st.s === "✓") p.st[r.name] = { s: "▶", t };
        else if (st.s === "▶" && !busy && !(sw.mission && (p.to === "*")) && !(sw.gridQ && sw.gridQ.list.includes(r))) { p.st[r.name] = { s: "✔", t }; }
        else if (st.s === "✓" && p.run && t - p.runT > 3 && !busy && !sw.mission) p.st[r.name] = { s: "✔", t }; }
      if (sw.robots.every(r => r.failed || (p.st[r.name] && "✔✖ⓘ■".includes(p.st[r.name].s)))) { p.done = true; p.tEnd = t; }
    }
    render();
  }
  const LBL = { "✓": "Đã nhận", "▶": "Đang làm", "✔": "Xong", "✖": "Từ chối", "ⓘ": "Đã biết", "■": "Dừng" };
  const COL = { "✓": "#0B2545", "▶": "#9A6200", "✔": "#1E7B4F", "✖": "#E3121B", "ⓘ": "#5A6B82", "■": "#E3121B" };
  function led(r, p) {   // 3 dòng màn LED trên xe
    if (!p) return ["", "Chờ lệnh", ""];
    const st = p.st[r.name], got = p.rx[r.name] != null, tot = S().sw.robots.filter(x => !x.failed).length, k = S().sw.robots.filter(x => p.rx[x.name] != null).length;
    if (!got) return [p.id, "…chưa nhận (ngoài sóng)", ""];
    return [(p.stop ? "DỪNG KHẨN" : p.u.label + (p.u.then.length ? " ▸ " + p.u.then.join(" ▸ ") : "")).toUpperCase().slice(0, 40), st ? `${st.s} ${LBL[st.s]}${st.why ? ": " + st.why : ""}` : "", `Bầy ${k}/${tot} đã biết · ${p.id}`];
  }
  function render() {
    const s = S(); if (!s || !s.sw) return; const p = shown, E = $("gtLed"); if (!E) return;
    E.innerHTML = s.sw.robots.map(r => { const L = led(r, p), st = p && p.st[r.name];
      return `<div style="border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:#fff;opacity:${r.failed ? 0.45 : 1}">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#5A6B82"><b style="color:${r.color}">${r.name}</b><span style="color:${st ? COL[st.s] : "#5A6B82"}">● ${st ? LBL[st.s] : "chờ"}</span></div>
        <div style="font-family:ui-monospace,Menlo,monospace;font-size:11.5px;line-height:1.35;background:#F4F6F0;border:1px solid #D9DED0;border-radius:4px;padding:4px 6px;margin-top:3px;color:#24344F;min-height:46px">${L.map(x => `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x || "&nbsp;"}</div>`).join("")}</div></div>`; }).join("");
    const Lg = $("gtLog"); if (Lg) Lg.innerHTML = pk.map(q => `<div style="padding:3px 0;border-top:1px solid var(--line);cursor:pointer" data-id="${q.id}"><b>${q.id}</b> ${q.fake ? "⚠ giả " : ""}${q.stop ? "🛑 " : ""}${q.u.label} → ${q.to === "*" ? "cả bầy" : q.to} · ${s.sw.robots.map(r => (q.st[r.name] || { s: "·" }).s).join(" ")}${q.done ? ` · xong ${(q.tEnd - q.t0).toFixed(0)} s` : ""}</div>`).join("");
    Lg && Lg.querySelectorAll("[data-id]").forEach(x => x.onclick = () => { shown = pk.find(q => q.id === x.dataset.id); render(); });
  }
  function draw(g, sx, sy, sl) {   // gói lệnh bay giữa các nút + bảng LED mini trên xe
    const s = S(); if (!s || !s.sw || !shown || !$("gtShow") || !$("gtShow").checked) return; const sw = s.sw, p = shown, t = now();
    if (t - p.t0 > 40) return;
    const pos = nm => nm === sw.base.name ? sw.base : (sw.robots.find(r => r.name === nm) || {}).sim;
    for (const [a, b] of sw.links || []) for (const [x, y] of [[a, b], [b, a]]) { const tx = p.rx[x.name], ty = p.rx[y.name];
      if (tx != null && ty != null && ty > tx && t - ty < 1.2) { const A = pos(x.name), B = pos(y.name); if (!A || !B) continue; const f = Math.min(1, (t - ty + HOP) / HOP);
        g.strokeStyle = "rgba(227,18,27,.5)"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(A.x), sy(A.y)); g.lineTo(sx(B.x), sy(B.y)); g.stroke();
        g.fillStyle = "#E3121B"; g.beginPath(); g.arc(sx(A.x + (B.x - A.x) * f), sy(A.y + (B.y - A.y) * f), 5, 0, 7); g.fill(); } }
    g.font = "bold 10px ui-monospace,monospace"; g.textAlign = "left"; g.textBaseline = "alphabetic";
    for (const r of sw.robots) { const st = p.st[r.name], L = led(r, p), x = sx(r.sim.x) + 12, y = sy(r.sim.y) - 30, w = 8 + Math.max(g.measureText(L[0].slice(0, 22)).width, g.measureText((L[1] || "").slice(0, 22)).width);
      g.fillStyle = "rgba(244,246,240,.95)"; g.strokeStyle = st ? COL[st.s] : "#5A6B82"; g.lineWidth = 1.5; g.fillRect(x, y, w, 26); g.strokeRect(x, y, w, 26);
      g.fillStyle = "#24344F"; g.fillText(L[0].slice(0, 22), x + 4, y + 11); g.fillStyle = st ? COL[st.s] : "#5A6B82"; g.fillText((L[1] || "").slice(0, 22), x + 4, y + 22); }
  }
  function init() {
    if (!$("gtSend")) return;
    $("gtTxt").oninput = preview; $("gtTo").onchange = preview;
    $("gtSend").onclick = () => { const txt = $("gtTxt").value.trim(); if (!txt) return; const src = $("gtSrc").value, to = $("gtTo").value;
      send(txt, { src, to: to === "*" ? undefined : to }); $("gtTxt").value = ""; preview(); };
    $("gtStop").onclick = () => send("dừng", { src: $("gtSrc").value, stop: true, to: "*" });
    $("gtFake").onclick = () => send("tất cả về trạm", { fake: true, src: "tram" });
    document.querySelectorAll("[data-gt]").forEach(b => b.onclick = () => { $("gtTxt").value = b.dataset.gt; preview(); });
    setInterval(tick, 200);
  }
  window.GiaoThuc = { send, draw, get packets() { return pk; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
