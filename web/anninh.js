/* =====================================================================
 * AN NINH – THẢ ĐỐI TƯỢNG LẠ, XEM PHẢN ỨNG CỦA BẦY ROBOT (mô-đun tách biệt)
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Tách biệt hoàn toàn với dữ liệu hiện có:
 *  - KHÔNG thêm vào danh mục đồ vật (H.FURNITURE), trí nhớ robot, bản đồ, lệnh, YOLO.
 *  - Đối tượng chỉ tồn tại trong bộ nhớ của mô-đun này + một "vật cản di động" tạm trong mô phỏng
 *    (để robot thấy bằng camera/siêu âm). Bấm "Kết thúc" là gỡ sạch, robot quay lại việc cũ.
 *  - Robot đang bám theo: việc cũ chỉ TẠM DỪNG (không xóa), xong thì làm tiếp.
 *
 * Đối tượng là người có hành vi CHƯA CÓ trong dữ liệu hệ thống. Robot không biết trước kiểu hành vi,
 * chỉ quan sát quỹ đạo (tốc độ, dừng lâu, áp sát đồ vật, đổi hướng gấp, bỏ chạy khi bị nhìn) để chấm
 * mức nghi vấn và mô tả đặc điểm – rồi phản ứng: còi, chụp ảnh gửi về trạm, bám theo 2 m, báo cả bầy chặn cửa.
 * ===================================================================== */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const S = () => window.__rbd, H = () => window.RobotHouse, G = () => window.SwarmGrid;
  const SEE = 4.0, NEAR = 1.2, KEEP = 2.0, SIREN = 1.5;
  let st = null, swRef = null, audio = null;

  const now = () => (S() && S().sw ? S().sw.t : 0);
  const roomName = (x, y) => { const q = H().roomAt(x, y); return q ? H().ROOMS[q].name.toLowerCase() : "ngoài"; };
  function log(msg) { if (!st) return; st.log.unshift(`<div><b>${now().toFixed(0)} s</b> · ${msg}</div>`); st.log.length = Math.min(st.log.length, 60); const L = $("anLog"); if (L) L.innerHTML = st.log.join(""); }

  /* ---------- đối tượng lạ ---------- */
  function freeSpot(room) {
    const sw = S().sw, g = sw.gridOf(), R = H().ROOMS[room], [x0, x1, y0, y1] = R.rect, cand = [];
    for (let k = 0; k < 400; k++) { const x = x0 + 0.4 + Math.random() * (x1 - x0 - 0.8), y = y0 + 0.4 + Math.random() * (y1 - y0 - 0.8), c = G().cellOf(g, x, y);
      if (c >= 0 && !g.occ[c] && !g.near[c] && H().roomAt(x, y) === room) cand.push({ x, y, d: Math.min(...sw.robots.map(r => Math.hypot(r.sim.x - x, r.sim.y - y))) }); }
    cand.sort((a, b) => b.d - a.d); return cand[0] || null;
  }
  function spawn() {
    const s = S(); if (!s || !s.sw) return; end(true);
    swRef = s.sw; const sw = s.sw, rooms = Object.keys(H().ROOMS);
    const room = $("anRoom").value && H().ROOMS[$("anRoom").value] ? $("anRoom").value : rooms[(Math.random() * rooms.length) | 0];
    const p = freeSpot(room); if (!p) { alert("Không tìm được chỗ trống để thả đối tượng."); return; }
    let beh = $("anBeh").value; const hidden = beh === "ngau"; if (hidden) beh = ["lang", "rinh", "chay", "dung"][(Math.random() * 4) | 0];
    const o = { kind: "mover", model: "person", label: "Đối tượng lạ", r: 0.2, speed: 9, intruder: true, x: p.x, y: p.y, vx: 0.01, vy: 0, path: [[p.x, p.y]], look: { shirt: 0x3A3F47, pants: 0x22262E, hair: 0x111111 } };
    for (const r of sw.robots) r.sim.sc.obstacles.push(Object.assign({}, o, { path: [[p.x, p.y]] }));
    st = { beh, hidden, o: sw.robots[0].sim.sc.obstacles[sw.robots[0].sim.sc.obstacles.length - 1], t0: now(), track: [], goal: null, path: null, k: 0, wait: 0, seen: null, seenBy: null,
      lastSeenT: null, lastSeen: null, follower: null, blocker: null, pics: [], queue: [], log: [], feat: { stop: 0, near: 0, turn: 0, flee: 0, dist: 0 }, sirenT: -9, fled: false, picT: -99, ended: false };
    log(`🚶 Thả đối tượng lạ vào <b>${roomName(p.x, p.y)}</b>. ${hidden ? "Hành vi: <i>ẩn – hệ thống không được biết</i>." : "Hành vi đặt: <i>" + $("anBeh").selectedOptions[0].text + "</i> (robot vẫn không được biết)."}`);
    $("anPics").innerHTML = ""; if (window.__rbdRebuild) window.__rbdRebuild(); if (!s.playing && window.__rbdPlay) window.__rbdPlay(); render();
  }
  function end(silent) {
    if (!st) return; const sw = swRef;
    if (sw) { for (const r of sw.robots) { r.sim.sc.obstacles = r.sim.sc.obstacles.filter(o => !o.intruder); release(r); } }
    if (!silent) log("⏹ Kết thúc. Gỡ đối tượng, robot quay lại việc cũ.");
    const keepLog = st.log; st = null; if (window.__rbdRebuild) window.__rbdRebuild();
    if (!silent) { $("anStat").innerHTML = "Đã kết thúc. " + (keepLog.length ? "Xem nhật ký bên dưới." : ""); $("anLog").innerHTML = keepLog.join(""); }
  }
  function setPos(x, y) { const sw = swRef; for (const r of sw.robots) for (const o of r.sim.sc.obstacles) if (o.intruder) { const dx = x - o.x, dy = y - o.y; if (dx || dy) { o.vx = dx; o.vy = dy; o.moving = true; o.walk = (o.walk || 0) + Math.hypot(dx, dy); } else o.moving = false; o.x = x; o.y = y; o.path = [[x, y]]; } }

  function planTo(from, to) { const sw = swRef, others = sw.robots.map(r => ({ x: r.sim.x, y: r.sim.y })); return G().plan(sw.gridOf(), from, to, others, true) || G().plan(sw.gridOf(), from, to, others, false); }
  function pickGoal() {
    const sw = swRef, o = st.o, b = st.beh, rooms = Object.keys(H().ROOMS);
    if (b === "dung") return null;
    if (b === "rinh") { const F = H().FURNITURE.filter(f => f.approach); const f = F[(Math.random() * F.length) | 0]; return f ? { x: f.approach.x, y: f.approach.y, stay: 8 + Math.random() * 8 } : null; }
    const q = b === "lang" && Math.random() < 0.5 ? H().roomAt(o.x, o.y) : rooms[(Math.random() * rooms.length) | 0], p = freeSpot(q); return p ? { x: p.x, y: p.y, stay: b === "lang" ? 2 + Math.random() * 4 : 1 } : null;
  }
  function moveIntruder(dt) {
    const o = st.o, sw = swRef; let speed = st.beh === "rinh" ? 0.18 : 0.28;
    if (st.fled) speed = 0.55;
    if (st.wait > 0) { st.wait -= dt; setPos(o.x, o.y); return; }
    if (!st.path || st.k >= st.path.length) {
      if (st.goal && st.goal.stay) { st.wait = st.goal.stay; st.goal = null; setPos(o.x, o.y); return; }
      st.goal = st.fled ? fleeGoal() : pickGoal(); if (!st.goal) { setPos(o.x, o.y); return; }
      st.path = planTo(o, st.goal); if (!st.path || st.path.length < 2) { st.path = null; st.wait = 1; return; } st.k = 1;
    }
    if (!st.path[st.k]) { st.path = null; return; }
    const T = st.path[st.k], dx = T.x - o.x, dy = T.y - o.y, d = Math.hypot(dx, dy), step = speed * dt;
    if (sw.robots.some(r => Math.hypot(r.sim.x - (o.x + dx / (d || 1) * step), r.sim.y - (o.y + dy / (d || 1) * step)) < 0.36)) { st.path = null; st.wait = 0.5; return; }   // không đi xuyên qua robot
    if (d <= step) { setPos(T.x, T.y); st.k++; } else setPos(o.x + dx / d * step, o.y + dy / d * step);
  }
  function fleeGoal() {   // bỏ chạy: tới chỗ trống xa robot gần nhất
    const sw = swRef, o = st.o; let best = null, bs = -1;
    for (const q of Object.keys(H().ROOMS)) { const p = freeSpot(q); if (!p) continue; const d = Math.min(...sw.robots.map(r => Math.hypot(r.sim.x - p.x, r.sim.y - p.y))) - 0.2 * Math.hypot(p.x - o.x, p.y - o.y); if (d > bs) { bs = d; best = p; } }
    return best && { x: best.x, y: best.y, stay: 3 };
  }

  /* ---------- robot quan sát + đánh giá hành vi ---------- */
  function observe(dt) {
    const sw = swRef, o = st.o, live = sw.robots.filter(r => !r.failed && !r.batMode && !r.deadBat);
    const seers = live.filter(r => r.sim.sees(o.x, o.y, SEE) || Math.hypot(r.sim.x - o.x, r.sim.y - o.y) < NEAR);
    if (seers.length) {
      const by = seers.sort((a, b) => Math.hypot(a.sim.x - o.x, a.sim.y - o.y) - Math.hypot(b.sim.x - o.x, b.sim.y - o.y))[0];
      if (!st.seen) { st.seen = now(); st.seenBy = by; log(`🚨 <b>${by.name}</b> phát hiện người lạ ở ${roomName(o.x, o.y)} – không khớp ai trong dữ liệu (không phải người nhà đã biết).`); onDetect(by); }
      st.lastSeenT = now(); st.lastSeen = { x: o.x, y: o.y };
      const last = st.track[st.track.length - 1];
      if (!last || now() - last.t >= 0.5) {
        st.track.push({ t: now(), x: o.x, y: o.y, by: by.name });
        const n = st.track.length; if (n >= 3) { const a = st.track[n - 3], b = st.track[n - 2], c = st.track[n - 1], v = Math.hypot(c.x - b.x, c.y - b.y) / 0.5;
          st.feat.dist += Math.hypot(c.x - b.x, c.y - b.y);
          if (v < 0.03) st.feat.stop += 0.5;
          const h1 = Math.atan2(b.y - a.y, b.x - a.x), h2 = Math.atan2(c.y - b.y, c.x - b.x), dh = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
          if (v > 0.1 && Math.hypot(b.x - a.x, b.y - a.y) > 0.05 && dh > 1.6) st.feat.turn++;
          if (v > 0.45) st.feat.flee += 0.5;
          if (H().FURNITURE.some(f => f.approach && Math.hypot(f.approach.x - c.x, f.approach.y - c.y) < 0.5) && v < 0.05) st.feat.near += 0.5; }
      }
      if (!st.fled && st.beh === "chay" && Math.hypot(by.sim.x - o.x, by.sim.y - o.y) < 3) { st.fled = true; st.path = null; st.wait = 0; }
    }
  }
  function judge() {   // chấm mức nghi vấn từ đặc điểm quan sát được (không biết trước hành vi)
    const f = st.feat, T = st.track.length ? st.track[st.track.length - 1].t - st.track[0].t : 0, tags = [];
    if (f.stop > 6) tags.push(`đứng im lâu ${f.stop.toFixed(0)} s`);
    if (f.near > 3) tags.push(`áp sát đồ vật ${f.near.toFixed(0)} s`);
    if (f.turn >= 3) tags.push(`đổi hướng gấp ${f.turn} lần`);
    if (f.flee > 1) tags.push(`chạy nhanh ${f.flee.toFixed(0)} s sau khi bị nhìn`);
    if (T > 30 && f.dist > 6) tags.push(`đi lòng vòng ${f.dist.toFixed(0)} m`);
    const score = Math.min(100, 35 + f.stop * 2 + f.near * 5 + f.turn * 6 + f.flee * 10 + (T > 30 && f.dist > 6 ? 10 : 0));
    return { score: Math.round(score), tags };
  }

  /* ---------- phản ứng ---------- */
  function onDetect(by) {
    const sw = swRef;
    if ($("anPhoto").checked) photo(by, "phát hiện lần đầu");
    if ($("anFollow").checked) take(by, "follow");
    if ($("anCall").checked) {
      const exits = (H().DOORS || []).filter(d => Object.keys(d.side).includes(H().roomAt(st.o.x, st.o.y)));
      const d = exits.sort((a, b) => Math.hypot(a.x - st.o.x, a.y - st.o.y) - Math.hypot(b.x - st.o.x, b.y - st.o.y))[0];
      const cand = sw.robots.filter(r => r !== by && !r.failed && !r.batMode && sw.linked && sw.linked(r, by));
      if (d && cand.length) {
        const other = Object.keys(d.side).find(k => k !== H().roomAt(st.o.x, st.o.y)), p = d.side[other] || d.side[Object.keys(d.side)[0]];
        const b = cand.sort((a, c) => Math.hypot(a.sim.x - p.x, a.sim.y - p.y) - Math.hypot(c.sim.x - p.x, c.sim.y - p.y))[0];
        take(b, "block", { x: p.x, y: p.y }); log(`📣 ${by.name} báo cả bầy qua mesh → <b>${b.name}</b> tới chặn ${d.name}.`);
      } else if (d) log(`📣 ${by.name} báo cả bầy nhưng không robot nào nghe được (mất sóng) → tự xử lý.`);
    }
  }
  function take(r, role, p) {   // tạm dừng việc cũ của robot (không xóa) để làm việc an ninh
    if (!r || r.secu) { if (r && r.secu) r.secu.role = role; return; }
    r.secu = { role, p, path: null, k: 0, replan: -9, back: 0 };
    if (role === "follow") { st.follower = r; log(`👣 <b>${r.name}</b> tạm dừng việc đang làm, bám theo đối tượng (giữ ${KEEP} m).`); }
    else st.blocker = r;
  }
  function release(r) { if (r && r.secu) { r.secu = null; } }
  function photo(r, why) {
    const sw = swRef, o = st.o, cv = document.createElement("canvas"), W = 240, Hh = 160; cv.width = W; cv.height = Hh;
    const c = cv.getContext("2d"), sc = 60, cx = o.x, cy = o.y, X = x => W / 2 + (x - cx) * sc, Y = y => Hh / 2 - (y - cy) * sc;
    c.fillStyle = "#F4F1EA"; c.fillRect(0, 0, W, Hh);
    for (const q of r.sim.allObstacles()) { if (q.proxy || q.intruder || q.kind === "mover") continue; c.fillStyle = q.kind === "wall" ? "#6E6A62" : "#C9B79A";
      if (q.kind === "cyl") { c.beginPath(); c.arc(X(q.x), Y(q.y), q.r * sc, 0, 7); c.fill(); } else c.fillRect(X(q.x - q.hx), Y(q.y + q.hy), q.hx * 2 * sc, q.hy * 2 * sc); }
    for (const q of sw.robots) { c.fillStyle = q.color; c.beginPath(); c.arc(X(q.sim.x), Y(q.sim.y), 0.11 * sc, 0, 7); c.fill(); }
    c.fillStyle = "#3A3F47"; c.beginPath(); c.ellipse(X(o.x), Y(o.y), 0.14 * sc, 0.24 * sc, -Math.atan2(o.vy || 0, o.vx || 1), 0, 7); c.fill();
    c.fillStyle = "#111"; c.beginPath(); c.arc(X(o.x), Y(o.y), 0.1 * sc, 0, 7); c.fill();
    c.strokeStyle = "#8B1A1A"; c.lineWidth = 2; c.strokeRect(X(o.x) - 22, Y(o.y) - 22, 44, 44);
    c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(0, 0, W, 18); c.fillStyle = "#8B1A1A"; c.font = "bold 11px system-ui"; c.fillText(`CAM ${r.name} · ${now().toFixed(0)} s · ${roomName(o.x, o.y)}`, 6, 13);
    const J = judge(); c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(0, Hh - 18, W, 18); c.fillStyle = "#3A2A2A"; c.font = "11px system-ui"; c.fillText(`Người lạ · nghi vấn ${J.score}/100`, 6, Hh - 5);
    const pic = { url: cv.toDataURL("image/png"), by: r.name, t: now(), why, sent: false };
    st.pics.push(pic); st.picT = now(); trySend();
  }
  function trySend() {
    const sw = swRef, reach = sw.reachable ? sw.reachable() : null; let n = 0;
    for (const p of st.pics) if (!p.sent) { const r = sw.robots.find(x => x.name === p.by); if (!reach || reach.has(p.by) || (r && Math.hypot(r.sim.x - sw.base.x, r.sim.y - sw.base.y) < 1.5)) { p.sent = now(); n++; } }
    if (n) { log(`📷 ${n} ảnh đã gửi về trạm (tổng ${st.pics.filter(p => p.sent).length}).`); drawPics(); }
  }
  function drawPics() { const P = $("anPics"); if (!P || !st) return; P.innerHTML = st.pics.filter(p => p.sent).slice(-6).reverse().map(p => `<figure style="margin:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff"><img src="${p.url}" alt="Ảnh ${p.by}" style="width:100%;display:block"><figcaption style="font-size:11px;padding:3px 6px;color:#3D4A60">${p.by} · ${p.t.toFixed(0)} s · ${p.why}</figcaption></figure>`).join(""); }
  function beep() {
    if (!$("anSound").checked) return;
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const t = audio.currentTime;
      for (let i = 0; i < 3; i++) { const os = audio.createOscillator(), gn = audio.createGain(); os.type = "square"; os.frequency.setValueAtTime(i % 2 ? 660 : 990, t + i * 0.18); gn.gain.setValueAtTime(0.05, t + i * 0.18); gn.gain.setValueAtTime(0, t + i * 0.18 + 0.15); os.connect(gn).connect(audio.destination); os.start(t + i * 0.18); os.stop(t + i * 0.18 + 0.16); } } catch (e) { /* trình duyệt chặn âm thanh */ }
  }

  /* ---------- lái robot đang làm việc an ninh ---------- */
  function target(r) {
    const s = r.secu, o = st.o;
    if (s.role === "block") return s.p;
    const seen = st.lastSeenT != null && now() - st.lastSeenT < 1.5, P = seen ? o : st.lastSeen;   // mất dấu → tới chỗ thấy lần cuối
    if (!P) return null; const d = Math.hypot(P.x - r.sim.x, P.y - r.sim.y);
    if (seen && d < KEEP + 0.3) return { x: r.sim.x, y: r.sim.y, face: P };            // đủ gần: đứng lại, quay mặt nhìn
    if (!seen) return P;
    const ux = (r.sim.x - P.x) / (d || 1), uy = (r.sim.y - P.y) / (d || 1); return { x: P.x + ux * KEEP, y: P.y + uy * KEEP };
  }
  function act(r) {
    if (!st || !r.secu || r.failed) return null; const s = r.secu, sim = r.sim, T = target(r); if (!T) return [0, 0.6];
    if (s.back > 0) { s.back--; return [-0.5, 0]; }
    if (sim.bumped) { s.back = 4; s.replan = -9; return [-0.5, 0]; }
    if (T.face) { let e = Math.atan2(T.face.y - sim.y, T.face.x - sim.x) - sim.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); return [0, Math.max(-1, Math.min(1, 1.5 * e))]; }
    if (Math.hypot(T.x - sim.x, T.y - sim.y) < 0.2) return [0, 0];
    if (!s.path || now() - s.replan > 1) { s.replan = now(); const others = swRef.robots.filter(x => x !== r).map(x => ({ x: x.sim.x, y: x.sim.y })).concat([{ x: st.o.x, y: st.o.y }]);
      s.path = G().plan(swRef.gridOf(), sim, T, others, true) || G().plan(swRef.gridOf(), sim, T, others, false); s.k = 0; }
    const p = s.path; if (!p || !p.length) return [0, 0.5];
    let best = s.k, bd = 1e9; for (let i = s.k; i < Math.min(p.length, s.k + 10); i++) { const d = Math.hypot(p[i].x - sim.x, p[i].y - sim.y); if (d < bd) { bd = d; best = i; } } s.k = best;
    let j = best, acc = 0; while (j < p.length - 1 && acc < 0.3) { acc += Math.hypot(p[j + 1].x - p[j].x, p[j + 1].y - p[j].y); j++; }
    let e = Math.atan2(p[j].y - sim.y, p[j].x - sim.x) - sim.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    return [Math.abs(e) > 0.7 ? 0 : 0.8 * (1 - Math.abs(e) / 0.7), Math.max(-1, Math.min(1, 1.6 * e))];
  }

  /* ---------- vòng chính (mỗi bước 0,1 s) ---------- */
  let acc = 0;
  function tick(dt) {
    const s = S(); if (!st) return; if (!s.sw || s.sw !== swRef) { st = null; return; }   // đổi bản đồ / khởi động lại → mô-đun tự gỡ
    moveIntruder(dt); acc += dt; if (acc < 0.5) return; acc = 0;
    observe(0.5); const o = st.o, F = st.follower;
    if (F && (F.failed || F.batMode)) { log(`⚠ ${F.name} ${F.failed ? "hỏng" : "phải về sạc"} → ngừng bám theo.`); release(F); st.follower = null;
      const nb = swRef.robots.filter(r => !r.failed && !r.batMode && !r.secu).sort((a, b) => Math.hypot(a.sim.x - o.x, a.sim.y - o.y) - Math.hypot(b.sim.x - o.x, b.sim.y - o.y))[0]; if (nb && $("anFollow").checked) take(nb, "follow"); }
    if (F && st.lastSeenT != null && now() - st.lastSeenT > 25) { log(`❓ ${F.name} mất dấu đối tượng 25 s → dừng bám, quay lại việc cũ. Ảnh và vị trí cuối đã lưu.`); release(F); st.follower = null; }
    if (!st.follower && st.seen && $("anFollow").checked && st.lastSeenT != null && now() - st.lastSeenT < 1) { const by = swRef.robots.filter(r => !r.failed && !r.batMode && r.sim.sees(o.x, o.y, SEE))[0]; if (by) take(by, "follow"); }
    const near = swRef.robots.filter(r => !r.failed && Math.hypot(r.sim.x - o.x, r.sim.y - o.y) <= SIREN);
    if (near.length && $("anSiren").checked && now() - st.sirenT > 6) { st.sirenT = now(); log(`🔊 ${near.map(r => r.name).join(", ")} phát còi cảnh báo (cách ${Math.hypot(near[0].sim.x - o.x, near[0].sim.y - o.y).toFixed(1)} m).`); beep(); }
    if (st.follower && $("anPhoto").checked && st.lastSeenT === now() && now() - st.picT > 30) photo(st.follower, "bám theo");
    if (st.pics.some(p => !p.sent)) trySend();
    render();
  }
  function render() {
    const E = $("anStat"); if (!E || !st) return; const o = st.o, J = judge();
    E.innerHTML = `<div>Đối tượng ở <b>${roomName(o.x, o.y)}</b> · ${st.seen ? `phát hiện sau <b>${(st.seen - st.t0).toFixed(0)} s</b> bởi ${st.seenBy.name}` : "<b>chưa robot nào thấy</b>"}</div>`
      + (st.seen ? `<div style="margin-top:4px">Đánh giá hành vi: <b style="color:#8B1A1A">chưa nhận diện</b> · mức nghi vấn <b style="color:#8B1A1A">${J.score}/100</b></div><div>Đặc điểm quan sát: ${J.tags.length ? J.tags.join(", ") : "đang thu thập…"}</div>` : "")
      + `<div style="margin-top:4px">Bám theo: <b>${st.follower ? st.follower.name : "—"}</b> · chặn cửa: <b>${st.blocker && st.blocker.secu ? st.blocker.name : "—"}</b> · ảnh về trạm: <b>${st.pics.filter(p => p.sent).length}</b>${st.pics.some(p => !p.sent) ? ` (chờ gửi ${st.pics.filter(p => !p.sent).length})` : ""}</div>`
      + (st.hidden ? "" : `<div style="color:#5A6B82;margin-top:4px">Hành vi thật (chỉ người thử biết): ${({ lang: "lảng vảng", rinh: "rình mò", chay: "bỏ chạy khi bị phát hiện", dung: "đứng nấp" })[st.beh]}</div>`);
  }
  function draw(g, sx, sy, sl) {
    if (!st) return; const o = st.o;
    g.strokeStyle = "#8B1A1A"; g.lineWidth = 2; g.beginPath(); g.arc(sx(o.x), sy(o.y), Math.max(12, sl(0.38)), 0, 7); g.stroke();
    g.fillStyle = "#8B1A1A"; g.font = "bold 11px system-ui"; g.textAlign = "center"; g.fillText(st.seen ? "NGƯỜI LẠ" : "?", sx(o.x), sy(o.y) - Math.max(16, sl(0.45))); g.textAlign = "left";
    if (st.track.length > 1) { g.strokeStyle = "rgba(139,26,26,.45)"; g.setLineDash([2, 4]); g.beginPath(); st.track.forEach((p, i) => i ? g.lineTo(sx(p.x), sy(p.y)) : g.moveTo(sx(p.x), sy(p.y))); g.stroke(); g.setLineDash([]); }
    for (const r of swRef.robots) if (r.secu) { g.strokeStyle = "#8B1A1A"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(sx(r.sim.x), sy(r.sim.y)); g.lineTo(sx(o.x), sy(o.y)); g.stroke(); g.setLineDash([]); }
  }
  function busy() { return !!st; }
  function fillRooms() { const R = $("anRoom"); if (!R || !H()) return; const v = R.value; R.innerHTML = `<option value="">Ngẫu nhiên</option>` + Object.entries(H().ROOMS).map(([k, q]) => `<option value="${k}">${q.name}</option>`).join(""); if ([...R.options].some(x => x.value === v)) R.value = v; }
  function init() {
    if (!$("anGo")) return; fillRooms();
    $("anGo").onclick = () => { fillRooms(); spawn(); };
    $("anEnd").onclick = () => end(false);
    document.querySelector('#rail button[data-tab="secu"]')?.addEventListener("click", fillRooms);
  }
  window.AnNinh = { tick, act, draw, busy, end, spawn, get state() { return st; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
