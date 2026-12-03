/* Giao diện Phòng thí nghiệm robot ảo – NGUYỄN SỸ HIỆP – ICTU
 * Hai chế độ: Nhà thông minh (ra lệnh) và Sân huấn luyện 5 cấp. */
{
  const C = window.RobotCore, H = window.RobotHouse, RM = window.RobotModels, SWM = window.RobotSwarm, LOC = window.RobotLoc;
  try { H.use(localStorage.getItem("rlab.hmap") || "nha3"); } catch (e) { H.use("nha3"); }
  const $ = id => document.getElementById(id);
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "–");
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("robotlab:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("robotlab:" + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } },
  };
  const COL = { navy: "#0B2545", navy2: "#13315C", navy3: "#1F4E8C", sky: "#EAF0F8", red: "#D62839", ok: "#1E7B4F", amber: "#E0A100", wood: "#C99A68", woodD: "#8C623B", woodL: "#E2C9A6", white: "#FFFFFF", gray: "#9AA6B8" };

  // ------------------------------------------------------------ trạng thái
  const BUILTIN_BRAINS = [
    { id: "ban2_phat_lui", file: "brains/ban2_phat_lui.json" },
    { id: "hoc_thang_300k", file: "brains/hoc_thang_300k.json" },
    { id: "cap3_kaggle_5cap", file: "brains/cap3_kaggle_5cap.json" },
    { id: "cap2_kaggle_5cap", file: "brains/cap2_kaggle_5cap.json" },
    { id: "cap1_kaggle_5cap", file: "brains/cap1_kaggle_5cap.json" },
  ];
  const S = {
    mode: store.get("mode", "house"),
    cfg: Object.assign({}, C.DEFAULT_CFG, store.get("cfg", {})),
    level: store.get("level", 3), seed: store.get("seed2", 6),
    brains: {}, controllerId: store.get("controller3", "ban2_phat_lui"),
    customFn: null, keys: { up: 0, down: 0, left: 0, right: 0 },
    playing: false, speed: 2, acc: 0, view: "3d", tool: "none",
    stats: { ep: 0, dich: 0, vacham: 0, hetgio: 0 }, lastBench: null, robots: {},
    hStart: store.get("hStart_" + H.KEY, H.START), nav: new H.Navigator(), logShown: -1, cmdAt: 0,
    layout: store.get("layout_" + H.KEY, null), movers: store.get("movers", ["nguoi_khach"]), moveSel: null,
    loc: Object.assign({ on: true, imu: true, lidar: true, uwb: true, map: false }, store.get("loc", {})), locs: [], smap: null,
    nRobots: store.get("nRobots", 3), netCmd: store.get("netCmd", true), extra: [], extraNav: [], sw: null, swEv: 0,
    tabs: store.get("tabs", {}), sideOpen: false, labels: store.get("labels", true),
  };
  let sim = new C.Sim(S.cfg), scenario = null;

  // --------------------------------------------------------- bộ điều khiển
  /* Lớp gỡ kẹt đặt trên bộ não (core.makeUnstuck): kẹt góc → lùi, quét, chọn hướng thoáng, nhớ điểm kẹt */
  S.unstuck = store.get("unstuck", true);
  const useUnstuck = () => S.unstuck && S.controllerId !== "manual";
  S.us = C.makeUnstuck(o => controller(o), S.cfg);
  function controller(obs) {
    const id = S.controllerId;
    if (id === "manual") { const k = S.keys; return [(k.up ? 1 : 0) - (k.down ? 1 : 0), (k.left ? 1 : 0) - (k.right ? 1 : 0)]; }
    if (id === "custom") {
      if (!S.customFn) return [0, 0];
      try { const a = S.customFn(obs, { level: S.level, cfg: S.cfg }); $("codeErr").textContent = ""; return [+a[0] || 0, +a[1] || 0]; }
      catch (e) { $("codeErr").textContent = "Lỗi khi chạy mã: " + e.message; return [0, 0]; }
    }
    const b = S.brains[id];
    return b ? b.act(obs) : [0, 0];
  }
  const isHouse = () => S.mode === "house";

  // ---------------------------------------------------------- vòng đời
  function buildHouse() { scenario = H.buildScenario(S.hStart, S.layout, S.movers); }
  function newScenario(seed) {
    if (isHouse()) { buildHouse(); return restart(); }
    S.seed = seed ?? S.seed; $("inSeed").value = S.seed;
    scenario = C.generateScenario(S.level, S.seed, S.cfg);
    store.set("level", S.level); store.set("seed2", S.seed);
    restart();
  }
  function restart(keepNav) { S.us && S.us.reset();
    if (isHouse()) {
      sim.load(scenario, { seed: 7, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: $("hsBump").checked });
      S.nav.reset(); S.logShown = -1;                     // trí nhớ đồ vật (nav.mem) vẫn giữ
      setupSwarm();
    } else sim.load(scenario, { seed: S.seed, randomize: $("chkNoise").checked });
    S.acc = 0; three.rebuild(); updateMapInfo(); render(); updatePanel(); updateHouse(true);
  }
  function setupSwarm() {                               // R2..R4: sim + bộ điều phối riêng, cùng bộ não
    S.sw = new SWM.Swarm(H); S.extra = []; S.swEv = 0;
    const starts = H.MAPS[H.KEY].STARTS || SWM.STARTS[H.KEY] || [];
    for (let k = 1; k < S.nRobots; k++) {
      const sim2 = new C.Sim(S.cfg), sc = JSON.parse(JSON.stringify(scenario)); sc.start = Object.assign({}, starts[k - 1] || H.START);
      sim2.load(sc, { seed: 7 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: $("hsBump").checked });
      const nav2 = S.extraNav[k] || (S.extraNav[k] = new H.Navigator()); nav2.reset();
      S.extra.push({ sim: sim2, nav: nav2 });
    }
    S.sw.setup({ sim, nav: S.nav }, S.extra);
    if (S.sec) S.sec.beep(false);
    S.sec = window.SEC ? new SEC.Security(H, S.sw, { say: (m, k) => S.nav.say(m, k), rebuild: () => { three.rebuild(); render(); } }) : null;   // kịch bản an ninh (người lạ)
    if (S.sec) { S.sec.mode = S.secMode || "bam"; S.sec.canChase = S.secChase !== false; S.sec.sound = S.secSound !== false; } S.sw.relayOn = $("hsRelay").checked; S.sw.batOn = $("hsBatOn").checked; S.sw.batMul = +$("hsBatMul").value; S.sw.offlineTakeover = $("hsOffTake").checked; S.sw.mesh();
    S.smap = new LOC.SharedMap(H.BOUNDS); S.smapVer = -1;
    S.locs = S.sw.robots.map((r, k) => { if (!S.loc.on) { r.sim.est = null; return null; } return new LOC.Localizer(r.sim, k + 1); });
    $("hsBatWho").innerHTML = S.sw.robots.map(r => `<option value="${r.i}">${r.name}</option>`).join("") + (S.nRobots > 1 ? '<option value="all">Cả bầy</option>' : "");
    const to = $("hsTo"); to.innerHTML = S.sw.robots.map(r => `<option value="${r.i}">${r.name}</option>`).join(""); to.style.display = S.nRobots > 1 ? "" : "none";
  }
  function endEpisode() {
    S.stats.ep++; S.stats[sim.result]++; updateStats();
    if ($("chkAuto").checked) setTimeout(() => { if (S.playing && !isHouse()) newScenario(S.seed + 1); }, 600 / S.speed);
    else setPlaying(false);
  }
  function stepOnce() {
    if (isHouse()) {
      if (sim.done) { setPlaying(false); return; }
      const nav = S.nav, sw = S.sw, hz = sim.cfg.control_hz; nav.tNow = sim.steps / hz;
      if (sw && sw.n > 1) { sw.radioOn = !S.jam; sw.sync(); sw.coordinate(1 / hz); if (sim.steps % 5 === 0) { sw.mesh(); sw.relay(); sw.missionTick(); } }
      else if (sw && sim.steps % 5 === 0) { sw.t = sim.steps / hz; sw.mesh(); sw.missionTick(); }
      if (sw && sim.steps % 5 === 0) { sw.limit = +$("hsLimit").value; sw.recallOn = $("hsRecall").checked; sw.batOn = $("hsBatOn").checked; sw.batMul = +$("hsBatMul").value; sw.watch(); }
      if (S.sec && S.sec.I) S.sec.tick(1 / hz);          // người lạ + phản ứng an ninh của bầy
      const secFace = r => (S.sec && S.sec.I ? S.sec.face(r) : [0, 0]);
      let a = [0, 0];
      if (S.controllerId === "manual") a = controller(sim.obs);
      else if (nav.busy && !(sw && (sw.robots[0].hold || sw.robots[0].failed))) a = nav.act(sim, controller);
      else if (sw && !sw.robots[0].failed) a = secFace(sw.robots[0]);
      sim.step(a);
      for (const r of S.extra) {
        r.nav.tNow = r.sim.steps / hz;
        r.sim.step(!r.failed && r.nav.busy && !r.hold && S.controllerId !== "manual" ? r.nav.act(r.sim, controller) : !r.failed && !r.nav.busy ? secFace(r) : [0, 0]);
      }
      if (sw && S.loc.on) {                              // lớp 4: mỗi xe tự định vị sau bước vừa đi
        const opt = { imu: S.loc.imu, lidar: S.loc.lidar, uwb: S.loc.uwb || H.GPS, gps: H.GPS }, b = sw.base;
        sw.robots.forEach((r, k) => { const L = S.locs[k]; if (!L) return;
          const anchors = [{ x: b.x, y: b.y, ax: b.x, ay: b.y }].concat(H.UWB.map(a => ({ x: a.x, y: a.y, ax: a.x, ay: a.y })), sw.robots.filter((o, j) => o !== r && !o.nav.busy && o.sim.est && S.locs[j] && S.locs[j].lidOk).map(o => ({ x: o.sim.x, y: o.sim.y, ax: o.sim.est.x, ay: o.sim.est.y })));
          L.update(r.sim, opt, anchors, S.smap); });
      }
      if (sw) for (; S.swEv < sw.events.length; S.swEv++) nav.say("🛰 " + sw.events[S.swEv].msg, "info");
      if (sw && sw.events.length >= 60) { sw.events.length = 0; S.swEv = 0; }
      const anyBusy = !!(S.sec && S.sec.I) || nav.busy || S.extra.some(r => r.nav.busy) || !!(sw && (sw.homing || (sw.mission && sw.mission.mode === "canh"))) || !!(sw && sw.mission && (sw.mission.hunt || (sw.mission.mode === "kien" && sw.mission.tDone == null && sw.robots.some(r => !r.failed && !r.antDone))));
      if (S.exploreT0 != null && !anyBusy && !(sw && sw.cmds.some(c => !c.done)) && !(sw && sw.mission && sw.mission.mode === "kien" && sw.robots.some(r => !r.failed && !r.antDone))) {
        nav.say(`🗺️ Khám phá xong sau ${fmt((sim.steps - S.exploreT0) / hz, 0)} s · bản đồ lidar chung phủ ${S.smap ? S.smap.pct : 0}% sân.`, "ok"); S.exploreT0 = null; }
      if (!anyBusy && !(sw && sw.cmds.some(c => !c.done)) && S.controllerId !== "manual" && (nav.phase !== "rong" || S.extra.some(r => r.nav.phase !== "rong"))) setPlaying(false);
      return;
    }
    if (sim.done) return;
    sim.step(useUnstuck() ? S.us(sim.obs, sim) : controller(sim.obs));
    if (sim.done) endEpisode();
  }

  // ------------------------------------------------------------- vòng lặp
  let last = performance.now();
  function loop(t) {
    const dt = Math.min((t - last) / 1000, 0.1); last = t;
    if (S.playing && !(sim.done && !isHouse())) {
      S.acc += dt * S.speed;
      const ctl = 1 / sim.cfg.control_hz;
      let n = 0;
      while (S.acc >= ctl && S.playing && n < 200) { stepOnce(); S.acc -= ctl; n++; }
      if (n) { updatePanel(); updateHouse(); }
    }
    render();
    requestAnimationFrame(loop);
  }
  function setPlaying(p) {
    if (S.sec) S.sec.beep(!!p && S.sec.alarm);           // còi chỉ kêu khi đang chạy
    S.playing = p;
    if (p && sim.done && !isHouse()) restart();
    $("btnPlay").textContent = p ? "⏸" : "▶"; $("btnPlay").title = p ? "Dừng" : "Chạy";
  }

  // ============================================================ VẼ 2D
  const c2d = $("c2d"), g = c2d.getContext("2d");
  let VT = { s: 1, ox: 0, oy: 0 }, DPR = 1;
  function resize2d() {
    const r = c2d.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
    c2d.width = Math.max(1, Math.round(r.width * DPR)); c2d.height = Math.max(1, Math.round(r.height * DPR));
  }
  /* Thu phóng bản đồ 2D: lăn chuột / chụm 2 ngón / nút + − ; bản đồ lớn tự bám theo robot đang chọn */
  S.zoom = 1; S.follow = true;
  function setView() {
    const B = sim.bounds, W = c2d.width, Hh = c2d.height, bw = B.x1 - B.x0, bh = B.y1 - B.y0, pad = 0.12;
    const top = ($("hud").offsetHeight + 10) * DPR;                 // chừa chỗ cho nhãn trạng thái phía trên
    const s0 = Math.min(W / (bw + 2 * pad), (Hh - top) / (bh + 2 * pad)), z = S.zoom || 1, s = s0 * z;
    if (z <= 1.01) { VT = { s, ox: (W - bw * s) / 2 - B.x0 * s, oy: top + (Hh - top + bh * s) / 2 + B.y0 * s }; return; }
    const R = isHouse() && S.sw && S.follow ? S.sw.robots[+($("hsTo")?.value || 0)] || S.sw.robots[0] : null;
    let cx = S.vc ? S.vc.x : (B.x0 + B.x1) / 2, cy = S.vc ? S.vc.y : (B.y0 + B.y1) / 2;
    if (R) { cx = R.sim.x; cy = R.sim.y; }
    const hw = W / 2 / s, hh = (Hh - top) / 2 / s;                   // không cho kéo ra ngoài bản đồ
    cx = bw / 2 > hw ? Math.max(B.x0 + hw, Math.min(B.x1 - hw, cx)) : (B.x0 + B.x1) / 2; cy = bh / 2 > hh ? Math.max(B.y0 + hh, Math.min(B.y1 - hh, cy)) : (B.y0 + B.y1) / 2;
    S.vc = { x: cx, y: cy };
    VT = { s, ox: W / 2 - cx * s, oy: top + (Hh - top) / 2 + cy * s };
  }
  function setZoom(z, keepFollow) { S.zoom = Math.max(1, Math.min(60, z)); if (!keepFollow && S.zoom <= 1.01) S.vc = null; window.$zt && ($("zoomT").textContent = S.zoom <= 1.01 ? "Toàn bản đồ" : "×" + (S.zoom < 10 ? S.zoom.toFixed(1) : Math.round(S.zoom))); $("zOut") && ($("zOut").title = "Thu nhỏ (đang " + (S.zoom <= 1.01 ? "xem toàn bản đồ" : "phóng ×" + Math.round(S.zoom)) + ")"); render(); }
  const sx = x => VT.ox + x * VT.s, sy = y => VT.oy - y * VT.s, sl = l => l * VT.s;
  const toWorld = (px, py) => [(px - VT.ox) / VT.s, (VT.oy - py) / VT.s];
  const patterns = {};
  function pattern(type) {
    if (patterns[type]) return patterns[type];
    const c = document.createElement("canvas"), k = 64; c.width = c.height = k; const x = c.getContext("2d");
    if (type === "wood") { x.fillStyle = "#F1E4D1"; x.fillRect(0, 0, k, k); x.strokeStyle = "rgba(160,115,70,.22)"; x.lineWidth = 1;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 16); x.lineTo(k, i * 16); x.stroke(); }
      for (let i = 0; i < 4; i++) { const o = (i * 23) % 64; x.beginPath(); x.moveTo(o, i * 16); x.lineTo(o, i * 16 + 16); x.stroke(); } }
    else if (type === "tile") { x.fillStyle = "#F3F6FA"; x.fillRect(0, 0, k, k); x.strokeStyle = "#D6DEE9"; x.lineWidth = 1; x.strokeRect(0.5, 0.5, 32, 32); x.strokeRect(32.5, 32.5, 32, 32); x.strokeRect(32.5, 0.5, 32, 32); x.strokeRect(0.5, 32.5, 32, 32); }
    else if (type === "grass") { x.fillStyle = "#9CC47E"; x.fillRect(0, 0, k, k); for (let i = 0; i < 260; i++) { x.fillStyle = Math.random() < 0.5 ? "rgba(60,110,40,.25)" : "rgba(190,220,140,.25)"; x.fillRect(Math.random() * k, Math.random() * k, 1.2, 2.6); } }
    else if (type === "road") { x.fillStyle = "#EEF0F2"; x.fillRect(0, 0, k, k); for (let i = 0; i < 70; i++) { x.fillStyle = "rgba(90,100,115,.08)"; x.fillRect(Math.random() * k, Math.random() * k, 1.5, 1.5); } }
    else { x.fillStyle = "#F6EFEC"; x.fillRect(0, 0, k, k); for (let i = 0; i < 120; i++) { x.fillStyle = "rgba(170,120,120,.08)"; x.fillRect(Math.random() * k, Math.random() * k, 1.5, 1.5); } }
    return (patterns[type] = g.createPattern(c, "repeat"));
  }
  function rrect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const FACE_A = { ny: 0, py: Math.PI, px: -Math.PI / 2, nx: Math.PI / 2 };
  const ROOM_LABEL = { khach: [-2.3, -2.75], bep: [3.4, 0.22], ngu: [2.25, -0.25] };
  const ROOM_LABEL5 = { khach: [-3.6, -4.6], bep: [1.6, 2.35], ngu: [2.2, 0.55], tam: [5.7, -1.15], ngu2: [1.7, -2.2] };

  function drawDecor2d(r) {                          // nền trang trí: đường nhựa, bãi đáp, sân đỗ, sân duyệt, đường chạy
    const x0 = sx(r.x - r.w / 2), y0 = sy(r.y + r.d / 2), w = sl(r.w), h = sl(r.d);
    if (r.model === "road") {
      g.fillStyle = "#5C6166"; g.fillRect(x0, y0, w, h); g.fillStyle = "#C9CCCF"; const hor = r.w > r.d;
      g.fillRect(hor ? x0 : x0 - 1, hor ? y0 - 1 : y0, hor ? w : 2, hor ? 2 : h); g.fillRect(hor ? x0 : x0 + w - 1, hor ? y0 + h - 1 : y0, hor ? w : 2, hor ? 2 : h);
      g.strokeStyle = "#F2C94C"; g.lineWidth = Math.max(1, sl(0.1)); g.setLineDash([sl(1.2), sl(1.0)]); g.beginPath();
      if (hor) { g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); } else { g.moveTo(x0 + w / 2, y0); g.lineTo(x0 + w / 2, y0 + h); } g.stroke(); g.setLineDash([]); return; }
    if (r.model === "helipad") { g.fillStyle = "#6A6F73"; rrect(x0, y0, w, h, sl(0.3)); g.fill(); g.strokeStyle = "#F2F2F2"; g.lineWidth = Math.max(1.5, sl(0.15));
      g.beginPath(); g.arc(sx(r.x), sy(r.y), Math.min(w, h) * 0.4, 0, 7); g.stroke();
      const k = Math.min(w, h) * 0.18; g.lineWidth = Math.max(2, sl(0.3)); g.beginPath(); g.moveTo(sx(r.x) - k, sy(r.y) - k); g.lineTo(sx(r.x) - k, sy(r.y) + k); g.moveTo(sx(r.x) + k, sy(r.y) - k); g.lineTo(sx(r.x) + k, sy(r.y) + k); g.moveTo(sx(r.x) - k, sy(r.y)); g.lineTo(sx(r.x) + k, sy(r.y)); g.stroke(); return; }
    if (r.model === "apron") { g.fillStyle = "#8A8F93"; g.fillRect(x0, y0, w, h); g.strokeStyle = "#F2C94C"; g.lineWidth = Math.max(1, sl(0.08)); g.strokeRect(x0 + sl(0.3), y0 + sl(0.3), w - sl(0.6), h - sl(0.6)); return; }
    if (r.model === "parade") { g.fillStyle = "#D9D2C3"; g.fillRect(x0, y0, w, h); g.strokeStyle = "rgba(120,100,70,.25)"; g.lineWidth = 1; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x0 + w * k / 6, y0); g.lineTo(x0 + w * k / 6, y0 + h); g.stroke(); } return; }
    if (r.model === "track") { g.fillStyle = "#C98B5E"; rrect(x0, y0, w, h, Math.min(w, h) / 2); g.fill(); g.fillStyle = "#86B96E"; rrect(x0 + sl(1.0), y0 + sl(1.0), w - sl(2), h - sl(2), Math.min(w, h) / 2 - sl(1)); g.fill(); return; }
    g.fillStyle = r.color || "#eee"; rrect(x0, y0, w, h, sl(0.06)); g.fill();
  }
  function drawFurniture2d(o, hl) {
    const px = sl(1);
    if (o.kind === "cyl" && o.model === "tree") {                    // cây nhìn từ trên: bóng đổ + tán nhiều lớp
      const r = sl(o.r) * 1.9; g.fillStyle = "rgba(20,40,20,.18)"; g.beginPath(); g.ellipse(sx(o.x) + r * 0.35, sy(o.y) + r * 0.3, r, r * 0.9, 0, 0, 7); g.fill();
      for (const [dx, dy, k, c] of [[0, 0, 1, "#3F7A3A"], [-0.3, -0.25, 0.62, "#58A04E"], [0.25, -0.1, 0.5, "#4C8F44"], [-0.05, 0.3, 0.45, "#69B35C"]]) { g.fillStyle = c; g.beginPath(); g.arc(sx(o.x) + dx * r, sy(o.y) + dy * r, r * k, 0, 7); g.fill(); }
      return;
    }
    if (o.kind === "cyl") {
      g.fillStyle = "#E9F2EC"; g.strokeStyle = "#2E7D4F"; g.lineWidth = Math.max(1.2, px * 0.02);
      g.beginPath(); g.arc(sx(o.x), sy(o.y), sl(o.r), 0, 7); g.fill(); g.stroke();
      g.fillStyle = "#3E9B63"; for (let k = 0; k < 5; k++) { const a = k * 1.26; g.beginPath(); g.ellipse(sx(o.x) + Math.cos(a) * sl(o.r) * 0.45, sy(o.y) + Math.sin(a) * sl(o.r) * 0.45, sl(o.r) * 0.38, sl(o.r) * 0.2, a, 0, 7); g.fill(); }
      return;
    }
    const along = o.face === "px" || o.face === "nx";
    const W = sl(2 * (along ? o.hy : o.hx)), D = sl(2 * (along ? o.hx : o.hy));
    if (H.MAPDEF && H.MAPDEF.OUTDOOR && !H.ROOMS[o.room]?.building) {   // ngoài trời: bóng đổ theo chiều cao vật (nắng chiếu chéo)
      const off = Math.min(sl(1.2), sl((o.h || 1) * 0.22)); g.fillStyle = "rgba(15,25,15,.20)"; rrect(sx(o.x - o.hx) + off, sy(o.y + o.hy) + off, sl(2 * o.hx), sl(2 * o.hy), sl(0.2)); g.fill(); }
    g.save(); g.translate(sx(o.x), sy(o.y)); g.rotate(FACE_A[o.face] || 0);
    const lw = Math.max(1, px * 0.015);
    g.lineWidth = lw; g.strokeStyle = COL.navy2;
    const base = (fill, r = 0.04) => { g.fillStyle = fill; rrect(-W / 2, -D / 2, W, D, sl(r)); g.fill(); g.stroke(); };
    switch (o.model) {
      case "sofa": case "armchair":
        base(COL.navy2, 0.06); g.fillStyle = COL.navy3;
        rrect(-W / 2 + sl(0.12), -D / 2 + sl(0.2), W - sl(0.24), D - sl(0.26), sl(0.04)); g.fill();
        g.fillStyle = "#D62839"; rrect(-W / 2 + sl(0.18), -D / 2 + sl(0.16), sl(0.3), sl(0.1), sl(0.02)); g.fill(); break;
      case "bed":
        base(COL.wood, 0.04); g.fillStyle = "#fff"; rrect(-W / 2 + sl(0.04), -D / 2 + sl(0.04), W - sl(0.08), D - sl(0.08), sl(0.05)); g.fill();
        g.fillStyle = COL.navy2; g.fillRect(-W / 2 + sl(0.03), -D / 2 + D * 0.4, W - sl(0.06), D * 0.58);
        g.fillStyle = COL.red; g.fillRect(-W / 2 + sl(0.03), -D / 2 + D * 0.4, W - sl(0.06), sl(0.06));
        g.fillStyle = "#EEF2F7"; for (const s of [-1, 1]) { rrect(s * W * 0.22 - W * 0.18, -D / 2 + sl(0.1), W * 0.36, sl(0.3), sl(0.06)); g.fill(); } break;
      case "fridge": base("#E9EDF2", 0.03); g.strokeStyle = "#9AA4B2"; g.beginPath(); g.moveTo(-W / 2, D / 2 - sl(0.04)); g.lineTo(W / 2, D / 2 - sl(0.04)); g.stroke(); break;
      case "sink": case "stove":
        base("#FFFFFF", 0.02); g.fillStyle = "#CDD3DB"; g.fillRect(-W / 2, -D / 2, W, sl(0.04));
        if (o.model === "sink") { g.fillStyle = "#B8C2CF"; rrect(-W * 0.25, -D * 0.25, W * 0.5, D * 0.55, sl(0.05)); g.fill(); }
        else { g.strokeStyle = COL.red; for (const [x, y] of [[-0.14, -0.1], [0.14, -0.1], [-0.14, 0.12], [0.14, 0.12]]) { g.beginPath(); g.arc(x * W, sl(y), sl(0.06), 0, 7); g.stroke(); } } break;
      case "tv": base("#FFFFFF", 0.02); g.fillStyle = "#23406B"; g.fillRect(-W * 0.45, -D / 2 + sl(0.06), W * 0.9, sl(0.05)); break;
      case "dining": case "coffee": case "desk":
        base(o.model === "desk" ? "#FFFFFF" : COL.wood, 0.03);
        if (o.model === "dining") { g.fillStyle = COL.red; g.fillRect(-W * 0.25, -sl(0.16), W * 0.5, sl(0.32)); } break;
      case "chair": base(COL.woodL, 0.03); g.fillStyle = COL.navy2; g.fillRect(-W / 2 + sl(0.03), -D / 2, W - sl(0.06), sl(0.05)); break;
      case "wardrobe": case "shelf": base(COL.woodL, 0.02); g.strokeStyle = COL.woodD; g.beginPath(); g.moveTo(0, -D / 2); g.lineTo(0, D / 2); g.stroke(); break;
      case "tank": {                                   // xe tăng: 2 dải xích, thân, tháp pháo, nòng
        const t = W * 0.22; g.fillStyle = "#2F3524"; rrect(-W / 2, -D / 2, t, D, sl(0.15)); g.fill(); rrect(W / 2 - t, -D / 2, t, D, sl(0.15)); g.fill();
        g.strokeStyle = "rgba(255,255,255,.12)"; for (let k = -D / 2 + sl(0.25); k < D / 2; k += sl(0.35)) { g.beginPath(); g.moveTo(-W / 2, k); g.lineTo(-W / 2 + t, k); g.moveTo(W / 2 - t, k); g.lineTo(W / 2, k); g.stroke(); }
        g.fillStyle = "#5B6B3A"; g.strokeStyle = "#3A4425"; rrect(-W / 2 + t * 0.85, -D / 2 + sl(0.2), W - t * 1.7, D - sl(0.4), sl(0.25)); g.fill(); g.stroke();
        g.fillStyle = "#6E7F47"; g.beginPath(); g.ellipse(0, -D * 0.06, W * 0.27, D * 0.17, 0, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = "#3A4425"; g.lineWidth = Math.max(2, sl(0.16)); g.beginPath(); g.moveTo(0, D * 0.08); g.lineTo(0, D / 2 + D * 0.32); g.stroke();
        g.fillStyle = "#4A5830"; g.beginPath(); g.arc(-W * 0.09, -D * 0.12, sl(0.25), 0, 7); g.fill(); break; }
      case "apc": {                                    // xe thiết giáp bánh lốp
        g.fillStyle = "#222"; for (let k = 0; k < 4; k++) { const y = -D / 2 + D * (0.18 + k * 0.21); for (const sgn of [-1, 1]) { rrect(sgn * W / 2 - (sgn > 0 ? sl(0.28) : 0), y - sl(0.32), sl(0.28), sl(0.64), sl(0.1)); g.fill(); } }
        g.fillStyle = "#64703F"; g.strokeStyle = "#3A4425"; rrect(-W / 2 + sl(0.18), -D / 2, W - sl(0.36), D, sl(0.35)); g.fill(); g.stroke();
        g.fillStyle = "#56613A"; g.beginPath(); g.moveTo(-W / 2 + sl(0.18), D / 2 - D * 0.2); g.lineTo(W / 2 - sl(0.18), D / 2 - D * 0.2); g.lineTo(W / 2 - sl(0.5), D / 2); g.lineTo(-W / 2 + sl(0.5), D / 2); g.fill();
        g.fillStyle = "#77854D"; g.beginPath(); g.arc(0, -D * 0.02, W * 0.2, 0, 7); g.fill(); g.stroke(); g.lineWidth = Math.max(1.5, sl(0.08)); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, D * 0.32); g.stroke(); break; }
      case "mtruck": case "fueltruck": {               // xe tải quân sự / xe bồn
        g.fillStyle = "#222"; for (const y of [-D * 0.32, -D * 0.12, D * 0.3]) for (const sgn of [-1, 1]) { rrect(sgn * W / 2 - (sgn > 0 ? sl(0.22) : 0), y - sl(0.3), sl(0.22), sl(0.6), sl(0.08)); g.fill(); }
        g.fillStyle = "#5E6A3B"; g.strokeStyle = "#3A4425"; rrect(-W / 2 + sl(0.12), D / 2 - D * 0.24, W - sl(0.24), D * 0.24, sl(0.25)); g.fill(); g.stroke();
        g.fillStyle = "#9FB6C9"; g.fillRect(-W / 2 + sl(0.3), D / 2 - sl(0.35), W - sl(0.6), sl(0.18));
        if (o.model === "fueltruck") { g.fillStyle = "#C9CFC1"; g.strokeStyle = "#7D8577"; rrect(-W / 2 + sl(0.15), -D / 2, W - sl(0.3), D * 0.73, W / 2.2); g.fill(); g.stroke();
          g.strokeStyle = "#E8A33B"; g.lineWidth = Math.max(1.5, sl(0.1)); g.beginPath(); g.moveTo(-W / 2 + sl(0.3), -D * 0.1); g.lineTo(W / 2 - sl(0.3), -D * 0.1); g.stroke(); }
        else { g.fillStyle = "#6B7348"; rrect(-W / 2 + sl(0.12), -D / 2, W - sl(0.24), D * 0.73, sl(0.12)); g.fill(); g.stroke();
          g.strokeStyle = "rgba(0,0,0,.18)"; for (let k = 1; k < 5; k++) { const y = -D / 2 + D * 0.73 * k / 5; g.beginPath(); g.moveTo(-W / 2 + sl(0.12), y); g.lineTo(W / 2 - sl(0.12), y); g.stroke(); } }
        break; }
      case "heli": {                                   // trực thăng: thân, đuôi, cánh quạt chính + đuôi
        g.fillStyle = "#4F5B34"; g.strokeStyle = "#2F3820"; g.beginPath(); g.ellipse(0, D * 0.18, W * 0.42, D * 0.27, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = "#9FC2D9"; g.beginPath(); g.ellipse(0, D * 0.36, W * 0.3, D * 0.09, 0, 0, 7); g.fill();
        g.fillStyle = "#4F5B34"; g.fillRect(-W * 0.08, -D / 2, W * 0.16, D * 0.5); g.fillRect(-W * 0.42, -D / 2, W * 0.84, sl(0.18));
        g.strokeStyle = "rgba(40,40,40,.75)"; g.lineWidth = Math.max(2, sl(0.12)); const R = D * 0.5;
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; g.beginPath(); g.moveTo(0, D * 0.15); g.lineTo(Math.cos(a) * R, D * 0.15 + Math.sin(a) * R); g.stroke(); }
        g.fillStyle = "rgba(60,60,60,.08)"; g.beginPath(); g.arc(0, D * 0.15, R, 0, 7); g.fill(); g.fillStyle = "#222"; g.beginPath(); g.arc(0, D * 0.15, sl(0.2), 0, 7); g.fill(); break; }
      case "plane": {                                  // máy bay nhỏ: thân, cánh, cánh đuôi
        g.fillStyle = "#AEB8A6"; g.strokeStyle = "#5E6858"; rrect(-W * 0.07, -D / 2, W * 0.14, D, W * 0.07); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-W / 2, D * 0.02); g.lineTo(W / 2, D * 0.02); g.lineTo(W * 0.42, D * 0.16); g.lineTo(-W * 0.42, D * 0.16); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-W * 0.2, -D * 0.42); g.lineTo(W * 0.2, -D * 0.42); g.lineTo(W * 0.16, -D * 0.34); g.lineTo(-W * 0.16, -D * 0.34); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#355C7D"; g.beginPath(); g.ellipse(0, D * 0.3, W * 0.05, D * 0.06, 0, 0, 7); g.fill();
        g.fillStyle = "#D62839"; g.beginPath(); g.arc(W * 0.34, D * 0.09, sl(0.18), 0, 7); g.arc(-W * 0.34, D * 0.09, sl(0.18), 0, 7); g.fill(); break; }
      case "watchtower": {                             // tháp canh: 4 chân, giằng chéo, mái
        g.fillStyle = "#8C6A44"; g.strokeStyle = "#5B4329"; rrect(-W / 2, -D / 2, W, D, sl(0.08)); g.fill(); g.stroke();
        g.strokeStyle = "rgba(60,40,20,.6)"; g.beginPath(); g.moveTo(-W / 2, -D / 2); g.lineTo(W / 2, D / 2); g.moveTo(W / 2, -D / 2); g.lineTo(-W / 2, D / 2); g.stroke();
        g.fillStyle = "#6C4F2F"; rrect(-W * 0.36, -D * 0.36, W * 0.72, D * 0.72, sl(0.06)); g.fill(); g.fillStyle = "#3A5068"; g.fillRect(-W * 0.1, D * 0.3, W * 0.2, D * 0.06); break; }
      case "rack": {                                   // giá đặt súng (nhìn từ trên: dãy báng súng)
        base("#6B5A3E", 0.03); g.strokeStyle = "#2A2A2A"; g.lineWidth = Math.max(1.5, sl(0.05));
        for (let k = -W / 2 + sl(0.2); k < W / 2 - sl(0.1); k += sl(0.28)) { g.beginPath(); g.moveTo(k, -D / 2 + sl(0.06)); g.lineTo(k + sl(0.06), D / 2 - sl(0.06)); g.stroke(); } break; }
      case "crate": base("#6D7A45", 0.03); g.strokeStyle = "#3A4425"; g.strokeRect(-W / 2 + sl(0.06), -D / 2 + sl(0.06), W - sl(0.12), D - sl(0.12)); g.fillStyle = "#E8D27A"; g.fillRect(-W * 0.2, -sl(0.04), W * 0.4, sl(0.08)); break;
      case "sandbag": { g.fillStyle = "#C9B486"; g.strokeStyle = "#8F7B50"; const n = Math.max(3, Math.round(W / sl(0.5)));
        for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) { g.beginPath(); g.ellipse(-W / 2 + (k + 0.5 + r * 0.5) * W / (n + 0.5), -D / 4 + r * D / 2, W / n / 1.8, D / 4.2, 0, 0, 7); g.fill(); g.stroke(); } break; }
      case "flag": { g.fillStyle = "#9AA0A6"; g.beginPath(); g.arc(0, 0, W * 0.25, 0, 7); g.fill();
        g.fillStyle = "#DA251D"; g.fillRect(0, -sl(0.6), sl(1.8), sl(1.2)); g.fillStyle = "#FFDD00"; const cx = sl(0.9), cy = 0, r = sl(0.36); g.beginPath();
        for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.4 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.fill(); break; }
      default: base("#F3C9A1", 0.03);
    }
    g.restore();
    if (hl) { g.save(); g.strokeStyle = COL.red; g.lineWidth = Math.max(2, px * 0.03); g.setLineDash([px * 0.08, px * 0.05]);
      const r = sl(0.08); rrect(sx(o.x - o.hx) - r, sy(o.y + o.hy) - r, sl(2 * o.hx) + 2 * r, sl(2 * o.hy) + 2 * r, r); g.stroke(); g.restore(); }
  }
  function label(text, x, y, size, color = COL.navy, bg = "rgba(255,255,255,.85)") {   // emoji đầu chuỗi → icon nét vẽ; emoji khác bỏ
    const ic = window.Ico ? Ico.lead(text) : null; text = window.Ico ? Ico.strip(text) : text;
    g.font = `600 ${size}px "Be Vietnam Pro",system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const tw = text ? g.measureText(text).width : 0, iw = ic ? size * 1.15 + (text ? size * 0.3 : 0) : 0, w = tw + iw + size * 0.7;
    g.fillStyle = bg; rrect(x - w / 2, y - size * 0.75, w, size * 1.5, size * 0.4); g.fill();
    if (ic) Ico.draw(g, ic, x - w / 2 + size * 0.35 + size * 0.575, y, size * 1.15, color, Math.max(1.3, size / 9));
    g.fillStyle = color; if (text) g.fillText(text, x + iw / 2, y + size * 0.04);
  }

  function draw2d() {
    setView();
    const w = c2d.width, h = c2d.height, house = !!sim.sc?.house, px = sl(1);
    g.clearRect(0, 0, w, h); g.fillStyle = "#F4F7FB"; g.fillRect(0, 0, w, h);
    const sc = sim.sc; if (!sc) return;
    const B = sim.bounds;
    if (house) {
      const ar = R => (R.rect[1] - R.rect[0]) * (R.rect[3] - R.rect[2]);
      for (const [k, R] of Object.entries(H.ROOMS).sort((p, q) => ar(q[1]) - ar(p[1]))) {   // vùng lớn (sân) vẽ trước, nhà vẽ đè lên
        const [a, b, c, d] = R.rect; g.fillStyle = pattern(R.floor);
        if (R.outdoor) { g.fillRect(sx(a), sy(d), sl(b - a), sl(d - c)); g.strokeStyle = "rgba(19,49,92,.12)"; g.lineWidth = 1; g.setLineDash([6, 6]); g.strokeRect(sx(a), sy(d), sl(b - a), sl(d - c)); g.setLineDash([]); } g.fillRect(sx(a), sy(d), sl(b - a), sl(d - c));
        const lp = (H.KEY === "nha3" ? ROOM_LABEL[k] : (H.LABELS || ROOM_LABEL5)[k]) || [(a + b) / 2, d - 0.35]; label(R.name.toUpperCase(), sx(lp[0]), sy(lp[1]), Math.max(10, px * 0.12), COL.navy2, "rgba(255,255,255,.7)");
      }
      for (const r of H.DECOR) drawDecor2d(r);
    } else {
      g.fillStyle = "#fff"; g.fillRect(sx(B.x0), sy(B.y1), sl(B.x1 - B.x0), sl(B.y1 - B.y0));
      g.strokeStyle = "#E3E9F2"; g.lineWidth = 1;
      for (let x = Math.ceil(B.x0 * 2) / 2; x <= B.x1; x += 0.5) { g.beginPath(); g.moveTo(sx(x), sy(B.y0)); g.lineTo(sx(x), sy(B.y1)); g.stroke(); }
      for (let y = Math.ceil(B.y0 * 2) / 2; y <= B.y1; y += 0.5) { g.beginPath(); g.moveTo(sx(B.x0), sy(y)); g.lineTo(sx(B.x1), sy(y)); g.stroke(); }
    }
    // tầm nhìn camera
    const fov = sim.cfg.cam_fov_half, R = sl(sim.cfg.cam_range);
    g.fillStyle = "rgba(31,78,140,.10)"; g.beginPath(); g.moveTo(sx(sim.x), sy(sim.y));
    g.arc(sx(sim.x), sy(sim.y), R, -sim.yaw - fov, -sim.yaw + fov); g.closePath(); g.fill();
    // vật
    const nav = S.nav, tgt = house && nav.target && !nav.target.isRoom ? nav.target : null;
    for (const o of sim.allObstacles()) {
      if (o.kind === "wall") { const e = o.db ? 0.05 : 0; g.fillStyle = o.db ? "#4A5263" : COL.navy; g.fillRect(sx(o.x - o.hx - e), sy(o.y + o.hy + e), sl(2 * o.hx + 2 * e), sl(2 * o.hy + 2 * e)); continue; }
      if (o.proxy) continue;
      if (o.kind === "mover") { drawMover2d(o); continue; }
      if (house && o.model) { drawFurniture2d(o, tgt && o.id === tgt.id); continue; }
      g.lineWidth = 2;
      if (o.kind === "box") { g.fillStyle = "#E8D2B0"; g.strokeStyle = COL.woodD; } else { g.fillStyle = "#C9D6EA"; g.strokeStyle = COL.navy3; }
      if (o.kind === "box") { rrect(sx(o.x - o.hx), sy(o.y + o.hy), sl(2 * o.hx), sl(2 * o.hy), sl(0.03)); g.fill(); g.stroke(); }
      else { g.beginPath(); g.arc(sx(o.x), sy(o.y), sl(o.r), 0, 7); g.fill(); g.stroke(); }
      if (o === sim.yoloSeen) { const r = o.kind === "box" ? Math.hypot(o.hx, o.hy) : o.r; g.strokeStyle = COL.red; g.setLineDash([6, 4]);
        g.strokeRect(sx(o.x - r) - 4, sy(o.y + r) - 4, sl(2 * r) + 8, sl(2 * r) + 8); g.setLineDash([]); label("YOLO", sx(o.x), sy(o.y + r) - 12, Math.max(10, px * 0.1), COL.red); }
    }
    if (house) {
      // cửa + mốc
      for (const d of H.DOORS) {
        if (d.open) continue;                                     // lối đi ngoài trời: không có cửa
        if (d.axis === "y") { g.strokeStyle = COL.woodD; g.lineWidth = Math.max(2, px * 0.04); g.beginPath(); g.moveTo(sx(d.x - d.width / 2), sy(d.y)); g.lineTo(sx(d.x - d.width / 2), sy(d.y + (d.side && Object.values(d.side)[0].y > d.y ? d.width : -d.width) * 0.8)); g.stroke(); continue; }
        g.strokeStyle = "rgba(19,49,92,.45)"; g.lineWidth = 1.2; g.setLineDash([4, 3]);
        g.beginPath(); g.arc(sx(d.x), sy(d.y - d.width / 2), sl(d.width), -Math.PI / 2, 0); g.stroke(); g.setLineDash([]);
        g.strokeStyle = COL.woodD; g.lineWidth = Math.max(2, px * 0.04); g.beginPath(); g.moveTo(sx(d.x), sy(d.y - d.width / 2)); g.lineTo(sx(d.x + d.width), sy(d.y - d.width / 2)); g.stroke();
        drawMarker2d(d.marker, d.x, d.y + d.width / 2 + 0.02);
      }
      if (H.GPS) { for (const a of H.UWB) { const r = Math.max(3, sl(0.25)); g.fillStyle = "#fff"; g.strokeStyle = "#7A5AF8"; g.lineWidth = 1.5; g.beginPath(); g.arc(sx(a.x), sy(a.y), r, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#7A5AF8"; g.beginPath(); g.arc(sx(a.x), sy(a.y), r * 0.4, 0, 7); g.fill(); } }
      else for (const m of H.ROOM_MARKERS) drawMarker2d(m.marker, m.x + m.n[0] * 0.12, m.y + m.n[1] * 0.12);
      for (const o of sim.sc.obstacles) if (S.labels || (tgt && o.id === tgt.id)) if (o.model && o.label && o.model !== "chair" && o.kind !== "cyl" || (o.kind === "cyl" && o.label))
        label(o.label, sx(o.x), sy(o.y), Math.max(9, px * 0.085), tgt && o.id === tgt.id ? "#fff" : COL.navy, tgt && o.id === tgt.id ? COL.red : "rgba(255,255,255,.82)");
      if (nav.goal && nav.busy) { const x = sx(nav.goal.x), y = sy(nav.goal.y), r = Math.max(6, px * 0.09);
        g.strokeStyle = COL.red; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r * 1.6, y); g.lineTo(x + r * 1.6, y); g.moveTo(x, y - r * 1.6); g.lineTo(x, y + r * 1.6); g.stroke(); }
      const now = Date.now();
      for (const m of nav.seen) { const age = (now - m.t) / 1000; if (age > 1.6) continue;
        g.strokeStyle = `rgba(214,40,57,${1 - age / 1.6})`; g.lineWidth = 3; g.beginPath(); g.arc(sx(m.x), sy(m.y), sl(0.15 + age * 0.4), 0, 7); g.stroke();
        g.setLineDash([5, 5]); g.beginPath(); g.moveTo(sx(sim.x), sy(sim.y)); g.lineTo(sx(m.x), sy(m.y)); g.stroke(); g.setLineDash([]); }
    } else {
      g.fillStyle = "rgba(214,40,57,.12)"; g.beginPath(); g.arc(sx(sc.goal.x), sy(sc.goal.y), sl(sim.cfg.goal_tol), 0, 7); g.fill();
      g.fillStyle = COL.red; g.beginPath(); g.arc(sx(sc.goal.x), sy(sc.goal.y), Math.max(5, sl(0.06)), 0, 7); g.fill();
    }
    if (!isHouse() && useUnstuck()) for (const q of S.us.state.spots) {     // điểm kẹt đã nhớ: dấu ✖ đỏ nhạt
      const r = sl(0.12); g.strokeStyle = "rgba(214,40,57,.75)"; g.lineWidth = 2; g.beginPath();
      g.moveTo(sx(q.x) - r, sy(q.y) - r); g.lineTo(sx(q.x) + r, sy(q.y) + r); g.moveTo(sx(q.x) + r, sy(q.y) - r); g.lineTo(sx(q.x) - r, sy(q.y) + r); g.stroke();
      g.fillStyle = "rgba(214,40,57,.08)"; g.beginPath(); g.arc(sx(q.x), sy(q.y), sl(0.5), 0, 7); g.fill(); }
    // vệt đường
    g.strokeStyle = "rgba(31,78,140,.55)"; g.lineWidth = Math.max(2, px * 0.025); g.lineJoin = "round"; g.beginPath();
    const tr = sim.trail, step = Math.max(1, Math.floor(tr.length / 1500));
    for (let i = 0; i < tr.length; i += step) i ? g.lineTo(sx(tr[i][0]), sy(tr[i][1])) : g.moveTo(sx(tr[i][0]), sy(tr[i][1]));
    g.stroke();
    // tia siêu âm
    if (sim.rays) { g.strokeStyle = sim.safetyActive ? COL.red : COL.amber; g.lineWidth = 1.5;
      for (const [x0, y0, x1, y1] of sim.rays) { g.beginPath(); g.moveTo(sx(x0), sy(y0)); g.lineTo(sx(x1), sy(y1)); g.stroke(); } }
    if (house && S.loc.on && S.sw) drawLoc2d(px);
    if (house && S.sw && (S.sw.n > 1 || S.netCmd)) drawSwarm2d(px);
    if (house && S.sec) S.sec.draw2d(g, sx, sy, sl);
    // xe
    g.save(); g.translate(sx(sim.x), sy(sim.y)); g.rotate(-sim.yaw);
    const L = Math.max(sl(sim.cfg.body_lx), 10), Bw = Math.max(sl(sim.cfg.body_ly), 8), wr = Math.max(sl(sim.cfg.wheel_radius), 3), wb = Math.max(sl(sim.cfg.wheel_base), 6);
    g.fillStyle = "#1B1F27"; g.fillRect(-wr, -wb / 2 - 3, 2 * wr, 5); g.fillRect(-wr, wb / 2 - 2, 2 * wr, 5);
    g.fillStyle = sim.result === "vacham" || sim.bumped ? COL.red : COL.navy; rrect(-L / 2, -Bw / 2, L, Bw, 3); g.fill();
    g.fillStyle = COL.red; g.fillRect(L / 2 - 3, -Bw / 2, 3, Bw);
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(L / 2 - 5, 0); g.lineTo(L / 2 - 12, -4); g.lineTo(L / 2 - 12, 4); g.fill();
    g.restore();
  }
  const mapCv = document.createElement("canvas");
  function drawLoc2d(px) {                             // lớp 4: bản đồ lidar chung, tia lidar, UWB, vị trí ước lượng
    const sw = S.sw, M = S.smap, B = sim.bounds;
    if (S.loc.map && M) {
      if (S.smapVer !== M.ver) {
        S.smapVer = M.ver; mapCv.width = M.W; mapCv.height = M.H; const cx = mapCv.getContext("2d"), im = cx.createImageData(M.W, M.H);
        for (let j = 0; j < M.H; j++) for (let i = 0; i < M.W; i++) { const v = M.g[j * M.W + i], o = ((M.H - 1 - j) * M.W + i) * 4;
          if (v === 2) { im.data[o] = 19; im.data[o + 1] = 49; im.data[o + 2] = 92; im.data[o + 3] = 235; } else if (v === 1) { im.data[o] = 205; im.data[o + 1] = 224; im.data[o + 2] = 250; im.data[o + 3] = 170; } }
        cx.putImageData(im, 0, 0);
      }
      g.fillStyle = "rgba(255,255,255,.72)"; g.fillRect(sx(B.x0), sy(B.y1), sl(B.x1 - B.x0), sl(B.y1 - B.y0));
      g.imageSmoothingEnabled = false; g.drawImage(mapCv, sx(B.x0), sy(B.y0 + M.H * M.cell), sl(M.W * M.cell), sl(M.H * M.cell)); g.imageSmoothingEnabled = true;
    }
    const k = S.nRobots > 1 ? +($("hsTo").value || 0) : 0, r = sw.robots[k], L = S.locs[k];
    if (r && L && L.scan) { const s2 = r.sim; g.fillStyle = COL.red;
      for (let i = 0; i < LOC.NR; i++) { const d = L.scan[i]; if (d >= LOC.LMAX - 0.05) continue; const a = s2.yaw + i * 2 * Math.PI / LOC.NR; g.fillRect(sx(s2.x + d * Math.cos(a)) - 2, sy(s2.y + d * Math.sin(a)) - 2, 4, 4); } }
    if (r && L) { g.strokeStyle = "rgba(138,79,201,.8)"; g.lineWidth = 1.2; g.setLineDash([2, 5]);
      for (const a of L.anchors) { g.beginPath(); g.moveTo(sx(r.sim.x), sy(r.sim.y)); g.lineTo(sx(a.x), sy(a.y)); g.stroke(); } g.setLineDash([]); }
    sw.robots.forEach((q, i) => { const e = q.sim.est; if (!e || !S.locs[i] || S.locs[i].err < 0.04) return;
      g.strokeStyle = q.color; g.lineWidth = 1.8; g.setLineDash([4, 3]); g.beginPath(); g.arc(sx(e.x), sy(e.y), Math.max(7, sl(0.13)), 0, 7); g.stroke();
      g.beginPath(); g.moveTo(sx(e.x), sy(e.y)); g.lineTo(sx(q.sim.x), sy(q.sim.y)); g.stroke(); g.setLineDash([]); });
    if (S.nRobots === 1) { const b = sw.base, bs = Math.max(8, sl(0.14)); g.fillStyle = COL.navy2; rrect(sx(b.x) - bs, sy(b.y) - bs, 2 * bs, 2 * bs, 4); g.fill(); label("TRẠM UWB", sx(b.x), sy(b.y) + bs * 1.9, Math.max(9, px * 0.07), COL.navy, "rgba(255,255,255,.85)"); }
  }
  // Sóng đo được dao động liên tục → làm mượt (lọc trung bình trượt) và làm tròn 5 dB để chữ không nhảy
  const sigS = {};
  function smoothDb(key, q) { if (q == null) { delete sigS[key]; return null; } const o = sigS[key]; sigS[key] = o == null ? q : o * 0.9 + q * 0.1; return Math.round(sigS[key] / 5) * 5; }
  const bars = db => db == null ? 0 : db > -60 ? 4 : db > -70 ? 3 : db > -80 ? 2 : 1;
  function drawSwarm2d(px) {                           // liên kết sóng, trạm, R2..R4
    const sw = S.sw;
    for (const r of sw.robots) {                         // đường giao việc: robot → chỗ đang được giao
      if (r.failed || !r.nav.busy) continue; const goal = r.vpClaim ? r.vpClaim.p : r.nav.target && r.nav.target.approach ? r.nav.target.approach : r.nav.goal; if (!goal) continue;
      g.strokeStyle = r.color; g.globalAlpha = 0.55; g.lineWidth = 2; g.setLineDash([2, 6]); g.beginPath(); g.moveTo(sx(r.sim.x), sy(r.sim.y)); g.lineTo(sx(goal.x), sy(goal.y)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      g.fillStyle = r.color; g.beginPath(); g.arc(sx(goal.x), sy(goal.y), Math.max(4, sl(0.08)), 0, 7); g.fill();
    }
    for (const f of sw.flashes || []) {                  // chuyển giao việc: viền nhấp nháy 6 s
      const age = sw.t - f.t; if (age > 6) continue; const R = H.ROOMS[f.q], to = sw.robots[f.to], fr = sw.robots[f.from]; if (!R || !to) continue;
      const [x0, x1, y0, y1] = R.rect, a = 0.5 + 0.5 * Math.sin(Date.now() / 120);
      g.strokeStyle = to.color; g.globalAlpha = 0.35 + 0.65 * a; g.lineWidth = 6; g.strokeRect(sx(x0) + 3, sy(y1) + 3, sl(x1 - x0) - 6, sl(y1 - y0) - 6); g.globalAlpha = 1;
      label(`${to.name} nhận thay ${fr.name}`, sx((x0 + x1) / 2), sy((y0 + y1) / 2), Math.max(11, px * 0.085), "#fff", to.color);
    }
    if (sw.mission && sw.mission.mode === "canh") for (const [q, k] of Object.entries(sw.mission.owner)) {   // vùng cảnh giới của từng robot
      const R = H.ROOMS[q], r = sw.robots[k]; if (!R || !r) continue; const [x0, x1, y0, y1] = R.rect, e = 0.12;
      g.strokeStyle = r.color; g.lineWidth = 3; g.setLineDash([10, 6]); g.strokeRect(sx(x0 + e), sy(y1 - e), sl(x1 - x0 - 2 * e), sl(y1 - y0 - 2 * e)); g.setLineDash([]);
      label("🛡 " + r.name, sx(x0) + Math.max(22, sl(0.45)), sy(y1) + Math.max(12, sl(0.25)), Math.max(9, px * 0.062), "#fff", r.color);
    }
    if (sw.mission) for (const [q, m] of Object.entries(sw.env.rooms)) {   // “mùi” để lại ở phòng: đậm khi mới quét, phai dần trong 3 phút
      const R = H.ROOMS[q]; if (!R || m.t < sw.mission.t0) continue; const age = sw.t - m.t, a = Math.max(0.06, 0.32 * (1 - age / 180));
      const [x0, x1, y0, y1] = R.rect; g.fillStyle = `rgba(30,123,79,${a.toFixed(3)})`; g.fillRect(sx(x0), sy(y1), sl(x1 - x0), sl(y1 - y0));
      label(`${sw.mission.mode === "kien" ? "🐜 " : ""}${m.by} quét · ${Math.round(age)} s`, sx((x0 + x1) / 2), sy(y1) + Math.max(14, sl(0.3)), Math.max(9, px * 0.062), "#fff", "rgba(30,123,79,.9)");
    }
    for (const [a0, b0, q] of sw.links) { const a = sw.at(a0), b = sw.at(b0);
      g.strokeStyle = q > -65 ? "rgba(30,123,79,.8)" : q > -75 ? "rgba(224,161,0,.9)" : "rgba(214,40,57,.85)"; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.lineDashOffset = -(Date.now() / 60) % 12;
      g.beginPath(); g.moveTo(sx(a.x), sy(a.y)); g.lineTo(sx(b.x), sy(b.y)); g.stroke();
      const dq = smoothDb(a0.name + "|" + b0.name, q); if (S.netLbl) label(dq + " dBm", sx((a.x + b.x) / 2), sy((a.y + b.y) / 2), Math.max(9, px * 0.06), COL.navy2, "rgba(255,255,255,.85)"); }
    g.setLineDash([]); g.lineDashOffset = 0;
    for (const p of sw.pulses) {                         // gói tin đang bay giữa 2 robot
      const k = Math.min(1, (sw.t - p.t0) / p.dur), a = sw.at(p.a), b = sw.at(p.b), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, r = Math.max(4, sl(p.kind === "mem" ? 0.11 : 0.06));
      g.fillStyle = p.kind === "mem" ? COL.red : p.kind === "cmd" ? "#8A4FC9" : "#1F4E8C"; g.beginPath(); g.arc(sx(x), sy(y), r, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke();
    }
    for (const r of sw.robots) if (r.failed) label("💥 HỎNG", sx(r.sim.x), sy(r.sim.y) + Math.max(18, sl(0.32)), Math.max(9, px * 0.065), "#fff", "#5F5E5A");
    for (const r of sw.robots) if (sw.n > 1 && !r.failed && r.online === false) label(r.radioDead ? "📵 HỎNG SÓNG" : "MẤT SÓNG", sx(r.sim.x), sy(r.sim.y) + Math.max(18, sl(0.32)), Math.max(9, px * 0.065), "#fff", COL.red);
    const b = sw.base, bs = Math.max(8, sl(0.14)); g.fillStyle = COL.navy2; rrect(sx(b.x) - bs, sy(b.y) - bs, 2 * bs, 2 * bs, 4); g.fill(); label("TRẠM", sx(b.x), sy(b.y) + bs * 1.9, Math.max(9, px * 0.07), COL.navy, "rgba(255,255,255,.85)");
    if (sw.batOn && sw.dock) {                            // trạm sạc + ô chờ
      const d = sw.dock, ds = Math.max(9, sl(0.2)), q = sw.qSpot;
      g.fillStyle = "#E6F4EC"; g.strokeStyle = "#1E7B4F"; g.lineWidth = 2; rrect(sx(d.x) - ds, sy(d.y) - ds, 2 * ds, 2 * ds, 5); g.fill(); g.stroke();
      Ico.draw(g, "bolt", sx(d.x), sy(d.y), ds * 1.3, "#1E7B4F", 2);
      label("SẠC" + (sw.dockBy != null ? " · " + sw.robots[sw.dockBy].name : ""), sx(d.x), sy(d.y) + ds + Math.max(9, sl(0.16)), Math.max(9, px * 0.065), "#fff", "#1E7B4F");
      if (q) { g.setLineDash([4, 3]); g.strokeStyle = "#D08A00"; g.lineWidth = 1.5; rrect(sx(q.x) - ds * 0.8, sy(q.y) - ds * 0.8, ds * 1.6, ds * 1.6, 4); g.stroke(); g.setLineDash([]);
        if (sw.robots.some(r => r.batMode === "cho")) label("Ô CHỜ SẠC", sx(q.x), sy(q.y) - ds - Math.max(8, sl(0.12)), Math.max(8, px * 0.055), "#fff", "#D08A00"); }
    }
    for (const r of sw.robots) {
      if (r.i > 0) {
        const s2 = r.sim, tr = s2.trail, st = Math.max(1, Math.floor(tr.length / 800));
        g.strokeStyle = r.color + "88"; g.lineWidth = Math.max(1.5, px * 0.018); g.beginPath();
        for (let i = 0; i < tr.length; i += st) i ? g.lineTo(sx(tr[i][0]), sy(tr[i][1])) : g.moveTo(sx(tr[i][0]), sy(tr[i][1]));
        g.stroke();
        if (r.nav.goal && r.nav.busy) { const x = sx(r.nav.goal.x), y = sy(r.nav.goal.y), rr2 = Math.max(5, px * 0.07); g.strokeStyle = r.color; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rr2, 0, 7); g.stroke(); }
        g.save(); g.translate(sx(s2.x), sy(s2.y)); g.rotate(-s2.yaw);
        const L = Math.max(sl(s2.cfg.body_lx), 10), Bw = Math.max(sl(s2.cfg.body_ly), 8), wr = Math.max(sl(s2.cfg.wheel_radius), 3), wb = Math.max(sl(s2.cfg.wheel_base), 6);
        g.fillStyle = "#1B1F27"; g.fillRect(-wr, -wb / 2 - 3, 2 * wr, 5); g.fillRect(-wr, wb / 2 - 2, 2 * wr, 5);
        g.fillStyle = s2.bumped ? COL.red : r.color; rrect(-L / 2, -Bw / 2, L, Bw, 3); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.moveTo(L / 2 - 5, 0); g.lineTo(L / 2 - 12, -4); g.lineTo(L / 2 - 12, 4); g.fill(); g.restore();
      }
      const s2 = r.sim; label(r.name + (r.hold ? " ⏸" : ""), sx(s2.x), sy(s2.y) - Math.max(16, sl(0.3)), Math.max(10, px * 0.08), "#fff", r.color);
      if (sw.batOn) {                                     // thanh pin nhỏ trên đầu robot
        const w = Math.max(22, sl(0.36)), h = Math.max(5, sl(0.07)), x0 = sx(s2.x) - w / 2, y0 = sy(s2.y) - Math.max(16, sl(0.3)) - Math.max(10, px * 0.08) - h - 2, f = r.bat / 100;
        g.fillStyle = "#fff"; g.strokeStyle = "#5F6B7E"; g.lineWidth = 1; g.fillRect(x0, y0, w, h); g.strokeRect(x0, y0, w, h);
        g.fillStyle = r.bat < 10 ? COL.red : r.bat < 30 ? "#D08A00" : "#1E7B4F"; g.fillRect(x0 + 1, y0 + 1, Math.max(0, (w - 2) * f), h - 2);
        if (r.batMode === "sac") Ico.draw(g, "bolt", x0 + w + 7, y0 + h / 2, Math.max(11, px * 0.08), "#1E7B4F", 1.8);
      }
    }
  }
  function drawMover2d(o) {
    const a = Math.atan2(o.vy || 0, o.vx || 1), x = sx(o.x), y = sy(o.y);
    g.save(); g.translate(x, y); g.rotate(-a);
    if (o.model === "cat") {
      g.fillStyle = "#E39B4E"; g.beginPath(); g.ellipse(0, 0, sl(0.16), sl(0.075), 0, 0, 7); g.fill();
      g.beginPath(); g.arc(sl(0.17), 0, sl(0.06), 0, 7); g.fill();
      g.strokeStyle = "#E39B4E"; g.lineWidth = sl(0.025); g.beginPath(); g.moveTo(-sl(0.15), 0); g.quadraticCurveTo(-sl(0.28), sl(0.1), -sl(0.22), sl(0.16)); g.stroke();
    } else {
      const sh = "#" + (o.look?.shirt ?? 0xD62839).toString(16).padStart(6, "0"), sw = Math.sin((o.walk || 0) * 7.5) * sl(0.08) * (o.moving ? 1 : 0);
      g.fillStyle = "#22262E"; g.beginPath(); g.ellipse(sw, -sl(0.08), sl(0.09), sl(0.045), 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-sw, sl(0.08), sl(0.09), sl(0.045), 0, 0, 7); g.fill();
      g.fillStyle = sh; g.strokeStyle = COL.navy2; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 0, sl(0.13), sl(0.24), 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "#" + (o.look?.hair ?? 0x2B1D14).toString(16).padStart(6, "0"); g.beginPath(); g.arc(0, 0, sl(0.1), 0, 7); g.fill();
      g.fillStyle = "#E7C3A0"; g.beginPath(); g.arc(sl(0.035), 0, sl(0.06), -1.2, 1.2); g.fill();
    }
    g.restore();
  }
  function drawMarker2d(id, x, y) {
    const s = Math.max(9, sl(0.16)); g.fillStyle = "#111"; g.fillRect(sx(x) - s / 2, sy(y) - s / 2, s, s);
    g.fillStyle = "#fff"; g.fillRect(sx(x) - s / 4, sy(y) - s / 4, s / 4, s / 4); g.fillRect(sx(x), sy(y), s / 4, s / 4);
    label(String(id), sx(x) + s * 0.95, sy(y) - s * 0.55, Math.max(9, s * 0.62), "#fff", COL.red);
  }

  // ============================================================ VẼ 3D
  const three = (() => {
    const secMat = {};   // vật liệu dùng chung cho lớp an ninh 3D (tạo khi có THREE)
    const ok = typeof THREE !== "undefined" && RM;
    const wrapEl = $("c3dwrap");
    const extraBots = [], lineMat = {}; let netGroup = null, pulseRed = null, pulseBlue = null;
    let renderer, scene, cam, controls, robot, objs = [], staticGroup, trailLine, rayLines = [], fovLine, goalMesh, navGoal, ring, sun, hemi;
    const to3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
    function init() {
      if (!ok || renderer) return;
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      wrapEl.appendChild(renderer.domElement);
      scene = new THREE.Scene(); scene.background = new THREE.Color(0xEEF3F9);
      cam = new THREE.PerspectiveCamera(50, 1, 0.02, 100);
      if (THREE.OrbitControls) { controls = new THREE.OrbitControls(cam, renderer.domElement); controls.maxPolarAngle = Math.PI / 2.1; controls.enableDamping = true; controls.dampingFactor = 0.1; }
      hemi = new THREE.HemisphereLight(0xffffff, 0xC9D3E0, 0.75); scene.add(hemi);
      sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(-3, 8, 4); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 }); sun.shadow.bias = -0.0005;
      scene.add(sun);
      pulseRed = new THREE.MeshStandardMaterial({ color: 0xD62839, emissive: 0x5A0A12 }); pulseBlue = new THREE.MeshStandardMaterial({ color: 0x1F4E8C, emissive: 0x0B2545 });
      robot = RM.robot(); robot.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(robot);
      goalMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.006, 40), new THREE.MeshStandardMaterial({ color: 0xD62839, transparent: true, opacity: 0.35 })); scene.add(goalMesh);
      navGoal = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0xD62839, emissive: 0x5A0A12 })); navGoal.rotation.x = Math.PI; scene.add(navGoal);
      ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 48), new THREE.MeshBasicMaterial({ color: 0xD62839, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })); ring.rotation.x = -Math.PI / 2; scene.add(ring);
      trailLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x1F4E8C })); scene.add(trailLine);
      for (let i = 0; i < 3; i++) { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xE0A100 })); rayLines.push(l); scene.add(l); }
      fovLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6F8FBF })); scene.add(fovLine);
      renderer.domElement.addEventListener("pointerdown", e => pick3d(e));
      rebuild();
    }
    function wallMesh(o, h, col = 0xF7F8FA, capCol = 0x13315C) {
      const grp = new THREE.Group();
      const m = RM.box(2 * o.hx, h, 2 * o.hy, RM.M(col, { roughness: 0.95 })); m.position.set(o.x, h / 2, -o.y); grp.add(m);
      const cap = RM.box(2 * o.hx + 0.004, h > 1.5 ? 0.12 : 0.025, 2 * o.hy + 0.004, RM.M(capCol)); cap.position.set(o.x, h + 0.012, -o.y); grp.add(cap);
      const base = RM.box(2 * o.hx + 0.01, 0.06, 2 * o.hy + 0.01, RM.M(0x0B2545)); base.position.set(o.x, 0.03, -o.y); grp.add(base);
      return grp;
    }
    function decorMat(r) {                              // nền ngoài trời: vẽ thẳng lên texture theo kích thước thật
      if (!r.model) return new THREE.MeshStandardMaterial({ color: r.color, roughness: 1 });
      const px = 64, W = Math.max(8, Math.round(r.w * px)), Hh = Math.max(8, Math.round(r.d * px)), c = document.createElement("canvas");
      c.width = Math.min(W, 2048); c.height = Math.min(Hh, 2048); const x = c.getContext("2d"), kx = c.width / r.w, ky = c.height / r.d;
      const noise = (n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${a})`; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); } };
      if (r.model === "road") { x.fillStyle = "#4F5458"; x.fillRect(0, 0, c.width, c.height); noise(c.width * c.height / 60, 0.06);
        const hor = r.w > r.d; x.fillStyle = "#D9DCDE"; if (hor) { x.fillRect(0, 2, c.width, 3); x.fillRect(0, c.height - 5, c.width, 3); } else { x.fillRect(2, 0, 3, c.height); x.fillRect(c.width - 5, 0, 3, c.height); }
        x.fillStyle = "#E8B931"; for (let k = 0; k < (hor ? r.w : r.d); k += 2.2) hor ? x.fillRect(k * kx, c.height / 2 - 2, 1.2 * kx, 4) : x.fillRect(c.width / 2 - 2, k * ky, 4, 1.2 * ky); }
      else if (r.model === "helipad") { x.fillStyle = "#5E6366"; x.fillRect(0, 0, c.width, c.height); noise(4000, 0.06); x.strokeStyle = "#F4F4F4"; x.lineWidth = 0.25 * kx;
        x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width * 0.4, 0, 7); x.stroke(); x.lineWidth = 0.5 * kx; const k = c.width * 0.17;
        x.beginPath(); x.moveTo(c.width / 2 - k, c.height / 2 - k); x.lineTo(c.width / 2 - k, c.height / 2 + k); x.moveTo(c.width / 2 + k, c.height / 2 - k); x.lineTo(c.width / 2 + k, c.height / 2 + k); x.moveTo(c.width / 2 - k, c.height / 2); x.lineTo(c.width / 2 + k, c.height / 2); x.stroke(); }
      else if (r.model === "apron") { x.fillStyle = "#7E8488"; x.fillRect(0, 0, c.width, c.height); noise(5000, 0.05); x.strokeStyle = "#E8B931"; x.lineWidth = 0.12 * kx; x.strokeRect(0.3 * kx, 0.3 * ky, c.width - 0.6 * kx, c.height - 0.6 * ky);
        x.beginPath(); x.moveTo(c.width / 2, c.height); x.lineTo(c.width / 2, c.height * 0.5); x.stroke(); }
      else if (r.model === "parade") { x.fillStyle = "#CFC7B6"; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = "rgba(110,95,70,.35)"; x.lineWidth = 2; for (let k = 0; k < r.w; k += 0.6) { x.beginPath(); x.moveTo(k * kx, 0); x.lineTo(k * kx, c.height); x.stroke(); } for (let k = 0; k < r.d; k += 0.6) { x.beginPath(); x.moveTo(0, k * ky); x.lineTo(c.width, k * ky); x.stroke(); } }
      else if (r.model === "track") { x.fillStyle = "#B9744B"; x.beginPath(); x.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, 7); x.fill(); x.fillStyle = "#6E9B4E"; x.beginPath(); x.ellipse(c.width / 2, c.height / 2, c.width / 2 - 0.9 * kx, c.height / 2 - 0.9 * ky, 0, 0, 7); x.fill();
        x.strokeStyle = "rgba(255,255,255,.7)"; x.lineWidth = 2; x.beginPath(); x.ellipse(c.width / 2, c.height / 2, c.width / 2 - 0.45 * kx, c.height / 2 - 0.45 * ky, 0, 0, 7); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, transparent: r.model === "track" });
    }
    function rebuild() {
      if (!scene) return;
      if (staticGroup) scene.remove(staticGroup);
      staticGroup = new THREE.Group(); objs = [];
      const B = sim.bounds, house = !!sim.sc?.house, outdoor = house && H.MAPDEF && H.MAPDEF.OUTDOOR;
      scene.background = new THREE.Color(outdoor ? 0xB9D4EC : 0xEEF3F9); scene.fog = outdoor ? new THREE.Fog(0xB9D4EC, 28, 75) : null;   // ngoài trời: trời xanh, sương xa
      if (hemi) { hemi.color.set(outdoor ? 0xD6E8F7 : 0xffffff); hemi.groundColor.set(outdoor ? 0x56703A : 0xC9D3E0); hemi.intensity = outdoor ? 0.6 : 0.75; }
      if (sun) { sun.color.set(outdoor ? 0xFFF0D8 : 0xffffff); sun.intensity = outdoor ? 1.05 : 0.8; }
      if (sun) { const e = Math.max(6, (B.x1 - B.x0) / 2 + 1, (B.y1 - B.y0) / 2 + 1); Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, far: 40 }); sun.position.set(-3 * e / 6, 8 * e / 6, 4 * e / 6); sun.shadow.camera.updateProjectionMatrix(); }
      if (house) {
        for (const R of Object.values(H.ROOMS)) {
          const [a, b, c, d] = R.rect, t = (RM.floorTex[R.floor] || RM.floorTex.grid)();
          const rp = R.floor === "wood" ? 1.6 : R.floor === "grass" ? 4 : 1.2; t.repeat.set((b - a) / rp, (d - c) / rp); if (R.outdoor) t.encoding = THREE.sRGBEncoding;
          const f = new THREE.Mesh(new THREE.PlaneGeometry(b - a, d - c), new THREE.MeshStandardMaterial({ map: t, roughness: R.outdoor ? 1 : 0.85 }));
          f.rotation.x = -Math.PI / 2; f.position.set((a + b) / 2, R.outdoor ? 0 : 0.006, -(c + d) / 2); f.receiveShadow = true; staticGroup.add(f);
        }
        for (const r of H.DECOR) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), decorMat(r)); m.rotation.x = -Math.PI / 2; m.position.set(r.x, r.model === "road" ? 0.003 : 0.004, -r.y); m.receiveShadow = true; staticGroup.add(m); }
        for (const d of H.DOORS) {
          if (d.open || d.axis === "y") continue;
          for (const s of [-1, 1]) { const post = RM.box(0.12, 1.02, 0.06, RM.M(0x8C623B)); post.position.set(d.x, 0.51, -(d.y + s * (d.width / 2 + 0.0))); staticGroup.add(post); }
          const lintel = RM.box(0.12, 0.08, d.width + 0.06, RM.M(0x8C623B)); lintel.position.set(d.x, 0.98, -d.y); staticGroup.add(lintel);
          const leaf = RM.box(d.width - 0.06, 0.95, 0.035, RM.M(0xD9B88E)); leaf.position.set(d.x + d.width / 2 - 0.01, 0.48, -(d.y - d.width / 2 + 0.02)); staticGroup.add(leaf);
          for (const s of [-1, 1]) { const mk = RM.marker(d.marker, 0.16); mk.position.set(d.x + s * 0.065, 0.83, -d.y); mk.rotation.y = s * Math.PI / 2; staticGroup.add(mk); }
        }
        for (const m of H.ROOM_MARKERS) {
          const mk = RM.marker(m.marker, 0.2); mk.position.set(m.x + m.n[0] * 0.06, 0.62, -(m.y + m.n[1] * 0.06));
          mk.rotation.y = m.n[0] === 1 ? Math.PI / 2 : m.n[0] === -1 ? -Math.PI / 2 : m.n[1] === 1 ? Math.PI : 0; staticGroup.add(mk);
        }
      } else {
        const t = RM.floorTex.grid(); t.repeat.set((B.x1 - B.x0) / 2, (B.y1 - B.y0) / 2);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
        f.rotation.x = -Math.PI / 2; f.receiveShadow = true; staticGroup.add(f);
      }
      for (const o of sim.allObstacles()) {
        let m;
        if (o.kind === "wall") { m = outdoor ? wallMesh(o, sim.border.includes(o) ? 2.2 : 2.6, sim.border.includes(o) ? 0xB8B3A8 : 0xE6DAC0, sim.border.includes(o) ? 0x6E6A62 : 0x8A6E4B) : wallMesh(o, house ? 1.0 : 0.4); m.traverse(x => { x.userData.o = o; }); }
        else if (o.proxy) continue;
        else if (o.kind === "mover") { m = o.model === "cat" ? RM.cat() : RM.person(o.look); m.position.copy(to3(o.x, o.y)); m.userData.o = o; m.userData.mover = true; }
        else if (house && o.model) m = RM.build(o);
        else if (o.kind === "box") {                    // thùng các-tông có băng dính
          m = new THREE.Group(); m.add(RM.box(2 * o.hx, 0.4, 2 * o.hy, RM.M(0xD9B88E), o.x, 0.2, -o.y));
          m.add(RM.box(2 * o.hx + 0.004, 0.006, 0.05, RM.M(0xC79A62), o.x, 0.403, -o.y)); m.userData.o = o;
        } else {                                          // trụ/thùng tròn xanh hải quân, viền đỏ
          m = new THREE.Group(); m.add(RM.cyl(o.r, o.r, 0.4, RM.M(0x1F4E8C, { roughness: 0.5 }), o.x, 0.2, -o.y, 28));
          m.add(RM.cyl(o.r + 0.003, o.r + 0.003, 0.03, RM.M(0xD62839), o.x, 0.3, -o.y, 28)); m.userData.o = o;
        }
        staticGroup.add(m); objs.push(m);
      }
      scene.add(staticGroup);
      goalMesh.visible = !house; if (!house && sim.sc) goalMesh.position.copy(to3(sim.sc.goal.x, sim.sc.goal.y, 0.004));
    }
    function size() {
      if (!renderer) return;
      const r = wrapEl.getBoundingClientRect();
      renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
      renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
      cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
    }
    function draw() {
      if (!renderer) return;
      if (!secMat.ring) Object.assign(secMat, { ring: new THREE.MeshBasicMaterial({ color: 0xD62839, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }), circle: new THREE.LineDashedMaterial({ color: 0xD62839 }), link: new THREE.LineBasicMaterial({ color: 0x13315C }), rec: new THREE.LineBasicMaterial({ color: 0x1E7B4F }), flee: new THREE.LineBasicMaterial({ color: 0xB26B00 }), beacon: new THREE.MeshBasicMaterial({ color: 0xFF2030 }), recDot: new THREE.MeshBasicMaterial({ color: 0x1E9E4A }) });
      robot.position.copy(to3(sim.x, sim.y)); robot.rotation.y = sim.yaw;
      const ex = S.sw && isHouse() ? S.sw.robots.slice(1) : [];
      if (!netGroup) { netGroup = new THREE.Group(); scene.add(netGroup); }
      while (netGroup.children.length) { const c = netGroup.children.pop(); c.geometry && c.geometry.dispose(); }
      if (S.sw && isHouse() && S.sw.n > 1) {
        const sw = S.sw;
        for (const [a0, b0, q] of sw.links) { const a = sw.at(a0), b = sw.at(b0), col = q > -65 ? 0x1E7B4F : q > -75 ? 0xE0A100 : 0xD62839;
          const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([to3(a.x, a.y, 0.45), to3(b.x, b.y, 0.45)]), lineMat[col] || (lineMat[col] = new THREE.LineBasicMaterial({ color: col })));
          netGroup.add(ln); }
        for (const p of sw.pulses) { const k = Math.min(1, (sw.t - p.t0) / p.dur), a = sw.at(p.a), b = sw.at(p.b);
          const m = new THREE.Mesh(new THREE.SphereGeometry(p.kind === "mem" ? 0.09 : 0.05, 12, 8), p.kind === "mem" ? pulseRed : pulseBlue);
          m.position.copy(to3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 0.45)); netGroup.add(m); }
        const b = sw.base, bm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.45, 16), pulseBlue); bm.position.copy(to3(b.x, b.y, 0.225)); netGroup.add(bm);
      }
      if (S.sec && S.sec.I && isHouse()) {                // an ninh: vòng đỏ quanh người lạ, vòng 2 m/1 m, dây nối robot → người lạ (để thấy được cả ở 3D, nhất là điện thoại)
        const sc = S.sec, I = sc.I, pulse = 0.5 + 0.5 * Math.sin(Date.now() / 160);
        secMat.ring.opacity = sc.active ? 0.35 + 0.5 * pulse : 0.25;
        const rg = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 32), secMat.ring); rg.rotation.x = -Math.PI / 2; rg.position.copy(to3(I.x, I.y, 0.02)); netGroup.add(rg);
        if (sc.active) {
          const R0 = sc.mode === "ap_sat" ? 1 : 2, pts = [];
          for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI; pts.push(to3(I.x + R0 * Math.cos(a), I.y + R0 * Math.sin(a), 0.03)); }
          netGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), secMat.circle));
          for (const r of S.sw.robots) { if (r.failed || !r.sec || !r.sec.role) continue;
            const mat = r.sec.role === "quay" ? secMat.rec : r.sec.role === "chay" ? secMat.flee : secMat.link;
            netGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([to3(r.sim.x, r.sim.y, 0.25), to3(I.x, I.y, 1.1)]), mat));
            if (r.sec.role === "vay" && sc.alarm) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06 + 0.03 * pulse, 12, 8), secMat.beacon); b.position.copy(to3(r.sim.x, r.sim.y, 0.32)); netGroup.add(b); }
            if (r.sec.role === "quay") { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), secMat.recDot); b.position.copy(to3(r.sim.x, r.sim.y, 0.32)); netGroup.add(b); }
          }
        }
      }
      for (let k = 0; k < 3; k++) {
        let m = extraBots[k]; const r = ex[k];
        if (!r) { if (m) m.visible = false; continue; }
        if (!m) { m = extraBots[k] = RM.robot(); m.traverse(x => { if (x.isMesh) x.castShadow = true; }); scene.add(m); }
        m.visible = true; m.position.copy(to3(r.sim.x, r.sim.y)); m.rotation.y = r.sim.yaw;
        if (m.userData.body) m.userData.body.material = RM.M(r.sim.bumped ? 0xD62839 : parseInt(r.color.slice(1), 16), { roughness: 0.5 });
      }
      robot.userData.body.material = RM.M(sim.result === "vacham" || sim.bumped ? 0xD62839 : 0x0B2545, { roughness: 0.5 });
      for (const m of objs) if (m.userData.mover) {
        const o = m.userData.o; m.position.copy(to3(o.x, o.y));
        if (o.vx || o.vy) m.rotation.y = Math.atan2(o.vy, o.vx);
        m.userData.pose && m.userData.pose(o.walk || 0, !!o.moving && S.playing);
      }
      trailLine.geometry.dispose(); const tr = sim.trail, st = Math.max(1, Math.floor(tr.length / 1500));
      trailLine.geometry = new THREE.BufferGeometry().setFromPoints(tr.filter((_, i) => i % st === 0).map(([x, y]) => to3(x, y, 0.012)));
      (sim.rays || []).forEach(([x0, y0, x1, y1], i) => { rayLines[i].geometry.dispose(); rayLines[i].geometry = new THREE.BufferGeometry().setFromPoints([to3(x0, y0, 0.08), to3(x1, y1, 0.08)]);
        rayLines[i].material.color.set(sim.safetyActive ? 0xD62839 : 0xE0A100); rayLines[i].visible = S.view !== "3dfpv"; });
      const f = sim.cfg.cam_fov_half, R = sim.cfg.cam_range, pts = [to3(sim.x, sim.y, 0.125)];
      for (let k = 0; k <= 12; k++) { const a = sim.yaw - f + (2 * f * k) / 12; pts.push(to3(sim.x + R * Math.cos(a), sim.y + R * Math.sin(a), 0.125)); }
      pts.push(to3(sim.x, sim.y, 0.125)); fovLine.geometry.dispose(); fovLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      fovLine.visible = S.view !== "3dfpv";
      const nav = S.nav, house = !!sim.sc?.house;
      navGoal.visible = house && nav.busy && !!nav.goal;
      if (navGoal.visible) navGoal.position.copy(to3(nav.goal.x, nav.goal.y, 0.25 + 0.04 * Math.sin(performance.now() / 250)));
      const t = house && nav.target && !nav.target.isRoom ? nav.target : null;
      ring.visible = !!t;
      if (t) { ring.position.copy(to3(t.x, t.y, 0.01)); const r = (t.kind === "cyl" ? t.r : Math.max(t.hx, t.hy)) + 0.15; ring.scale.setScalar(r / 0.53); }
      if (S.view === "3dfollow") {
        const back = to3(sim.x - 0.7 * Math.cos(sim.yaw), sim.y - 0.7 * Math.sin(sim.yaw), 1.5);
        cam.position.lerp(back, 0.1); cam.lookAt(to3(sim.x + 0.5 * Math.cos(sim.yaw), sim.y + 0.5 * Math.sin(sim.yaw), 0));
      } else if (S.view === "3dfpv") {
        cam.position.copy(to3(sim.x + 0.1 * Math.cos(sim.yaw), sim.y + 0.1 * Math.sin(sim.yaw), 0.13));
        cam.lookAt(to3(sim.x + 2 * Math.cos(sim.yaw), sim.y + 2 * Math.sin(sim.yaw), 0.1));
      } else if (controls) controls.update();
      renderer.render(scene, cam);
    }
    function setMode(v) {
      if (!ok) return false;
      init(); wrapEl.style.display = "block"; size();
      if (controls) controls.enabled = v === "3d";
      cam.fov = v === "3dfpv" ? 2 * sim.cfg.cam_fov_half * 180 / Math.PI * 0.85 : 50; cam.updateProjectionMatrix();
      if (v === "3d") {
        const house = !!sim.sc?.house;
        if (house) { const k = Math.max((sim.bounds.x1 - sim.bounds.x0) / 8, (sim.bounds.y1 - sim.bounds.y0) / 6); cam.position.set(0.3 * k, 6.6 * k, 6.0 * k); controls && controls.target.set(0, 0, 0.45); }
        else { cam.position.set(0, 5.2, 4.2); controls && controls.target.set(0, 0, 0); }
      }
      return true;
    }
    function hide() { wrapEl.style.display = "none"; }
    function pick3d(e) {
      if (S.tool === "none") return;
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, cam);
      const p = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) applyTool(p.x, -p.z);
    }
    return { ok, rebuild, draw, size, setMode, hide };
  })();

  function render() {
    if (S.view === "2d") draw2d(); else three.draw();
    hud();
  }
  function hud() {
    const el = $("hud"), r = sim.result;
    const brain = S.controllerId === "manual" ? "Lái tay" : S.controllerId === "custom" ? "Mã tự viết" : (S.brains[S.controllerId]?.name || "…");
    let h = "";
    if (isHouse()) {
      const nav = S.nav;
      h += `<span class="pill navy">${nav.room ? esc(H.ROOMS[nav.room].name) : "Chưa biết phòng"}</span>`;
      const cls = nav.phase === "xong" ? "ok" : ["that_bai", "va_cham"].includes(nav.phase) ? "bad" : ["lui_ra", "go_ket", "di_vong", "ve_giua"].includes(nav.phase) ? "warn" : "";
      h += `<span class="pill ${cls}">${esc(H.PHASE[nav.phase] || "")}</span>`;
      if (nav.target) h += `<span class="pill">Đích: ${esc(nav.target.label)}</span>`;
    } else {
      let st = '<span class="pill">Đang chờ</span>';
      if (r === "dich") st = '<span class="pill ok">✓ Tới đích</span>';
      else if (r === "vacham") st = '<span class="pill bad">✗ Va chạm</span>';
      else if (r === "hetgio") st = '<span class="pill warn">⏱ Hết giờ</span>';
      else if (S.playing) st = '<span class="pill">● Đang chạy</span>';
      h += `<span class="pill navy">Cấp ${S.level}: ${esc(C.LEVELS[S.level].name)}</span>${st}<span class="pill">${esc(brain)}</span>`;
    }
    if (sim.safetyActive) h += '<span class="pill bad">Lớp an toàn: dừng</span>';
    const um = !isHouse() && useUnstuck() ? S.us.state.mode : "lai";
    if (um !== "lai") h += `<span class="pill warn">🧩 Gỡ kẹt: ${{ lui: "lùi ngắn", quet: "quay quét tìm chỗ thoáng", xoay: "xoay về hướng thoáng", ra: "chạy ra chỗ thoáng" }[um]}</span>`;
    else if (!sim.done && sim.cmdV < -0.02) h += '<span class="pill warn">◀ Đang lùi</span>';
    if (!isHouse() && useUnstuck() && S.us.state.count) h += `<span class="pill">✖ Nhớ ${S.us.state.count} điểm kẹt</span>`;
    el.innerHTML = h;
  }

  // ======================================================== BẢNG NHÀ
  const ICON = { sofa: "🛋️", ban_tra: "☕", tivi: "📺", ghe_banh: "🪑", ke_sach: "📚", cay_khach: "🪴", tu_lanh: "🧊", bon_rua: "🚰", bep_nau: "🔥",
    ban_an: "🍽️", giuong: "🛏️", tu_quan_ao: "🚪", ban_lam_viec: "💻", cay_ngu: "🪴" };
  const ROOM_ICON = { khach: "🛋️", bep: "🍳", ngu: "😴", tam: "🛁", ngu2: "🛌", san: "🚚", khoA: "📦", khoB: "📦", sanh: "🚪", k1: "🧱", k2: "🧱", k3: "🧱", hl: "🚶", kho: "💊", truc: "🩺", p101: "🛏️", p102: "🛏️", p103: "🛏️", p104: "🛏️" };
  Object.assign(ICON, { lavabo: "🚰", ke_khan: "🧺", giuong2: "🛏️", ban_hoc: "📖", tu_ngu2: "🚪", ke_a1: "🗄️", ke_a2: "🗄️", ke_b1: "🗄️", ke_b2: "🗄️", pallet_a: "📦", pallet_x: "📦", xe_nang: "🚜", tu_dien: "⚡", ban_kiem: "📋", ban_chi_huy: "📋", tu_cuu_hoa: "🧯", cang: "🛏️", hop_so_cuu: "🩹", tu_dien_tang: "⚡", tu_thuoc: "💊", xe_day: "🛒", ban_truc: "🩺", tu_ho_so: "🗂️", giuong101: "🛏️", giuong102: "🛏️", giuong103: "🛏️", giuong104: "🛏️" });
  function buildCmdList() {                            // thẻ câu lệnh: ví dụ theo bản đồ đang chọn
    const F = H.FURNITURE.filter(f => f.approach && f.label), R = Object.values(H.ROOMS), pick = (a, i) => a[i % a.length];
    const ex = [`tới ${pick(F, 0).label.toLowerCase()}`, `vào ${pick(R, 1).name.toLowerCase()}`,
      `tới ${pick(F, 2).label.toLowerCase()} rồi tới ${pick(F, 5).label.toLowerCase()}, quay về trạm`,
      `R2 vào ${pick(R, 2).name.toLowerCase()}, quét, quay về trạm`, "tất cả khám phá", "tất cả quay về trạm"];
    $("clMap").innerHTML = `<div class="grp"><div class="gt">Ví dụ cho bản đồ đang chọn: ${esc(H.MAPS[H.KEY].name)}</div><div class="cl">${ex.map(c => `<button data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <p class="note">Phòng: ${R.map(r => esc(r.name)).join(", ")}.<br>Đồ vật: ${F.map(f => esc(f.label)).join(", ")}.</p></div>`;
  }
  document.addEventListener("pointerdown", e => { const x = e.target.closest && e.target.closest("button[data-sw]"); if (!x || !S.sw) return; e.preventDefault();
    const k = +x.dataset.k; ({ fail: () => S.sw.fail(k), radio: () => S.sw.cutRadio(k), fix: () => S.sw.repair(k) })[x.dataset.sw](); setPlaying(true); updateHouse(true); });
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest(".cl button[data-c]"); if (!b) return;
    const c = $("hsCmd"); c.value = b.dataset.c; if (c.offsetParent === null || innerWidth < 700) openTab("cmd"); c.focus(); toast("Đã đưa lệnh vào ô. Bấm ➤ để gửi."); });
  function buildChips() {
    buildCmdList();                               // đồ vật xếp theo phòng: [nút vào phòng] + lưới icon
    $("hsChips").innerHTML = Object.entries(H.ROOMS).map(([rk, R]) => {
      const objs = H.FURNITURE.filter(f => f.room === rk && f.label && f.model !== "chair" && f.approach);
      return `<div class="roomrow"><button class="rbtn" data-c="vào ${esc(R.name.toLowerCase())}" title="Vào ${esc(R.name)}"><span class="i">${ROOM_ICON[rk] || "📍"}</span>${esc(R.short || { khach: "Khách", bep: "Bếp", ngu: "Ngủ", tam: "Tắm", ngu2: "Ngủ 2" }[rk] || R.name)}</button>
        <div class="icons">${objs.map(f => `<button class="obj" data-c="tới ${esc(f.label.toLowerCase())}${f.id === "cay_ngu" ? " phòng ngủ" : f.id === "cay_khach" ? " phòng khách" : ""}" title="Tới ${esc(f.label)}"><span class="i">${ICON[f.id] || "📦"}</span><span class="t">${esc(f.label)}</span></button>`).join("")}</div></div>`;
    }).join("");
  }
  const CHIPS = [["🧊", "Tủ lạnh", "đi tới tủ lạnh"], ["🛋️", "Sofa", "ra chỗ sofa"], ["🛏️", "Giường", "tới giường"], ["📺", "Tivi", "tới tivi"],
    ["🍽️", "Bàn ăn", "tới bàn ăn"], ["🚰", "Bồn rửa", "tới bồn rửa"], ["🔥", "Bếp nấu", "tới bếp nấu"], ["🚪", "Tủ quần áo", "tới tủ quần áo"],
    ["💻", "Bàn làm việc", "tới bàn làm việc"], ["📚", "Kệ sách", "tới kệ sách"], ["🪴", "Chậu cây", "tới chậu cây"], ["🪑", "Ghế bành", "tới ghế bành"],
    ["🍳", "Vào bếp", "vào bếp"], ["😴", "Phòng ngủ", "vào phòng ngủ"], ["🏠", "Phòng khách", "ra phòng khách"]];
  function sendCommand(text) {
    text = String(text || "").trim(); if (!text) return;
    toast("");
    if (S.controllerId === "manual" || S.controllerId === "custom") { $("selBrain").value = Object.keys(S.brains)[0] || "hoc_thang_300k"; onController(); }
    if (sim.done) restart();
    if (S.sec && isHouse() && S.sec.command(text)) { syncSecUI(); if (!S.playing) setPlaying(true); return; }   // lệnh an ninh
    if (S.sw && isHouse()) {                             // lệnh cho cả bầy
      const t = H.norm ? H.norm(text) : text.toLowerCase(), all = /^(tat ca|ca bay|ca doi|moi robot|all)\b[\s,:]*/.exec(t);
      const toOne = (k, txt) => { const R = S.sw.robots[k]; if (S.netCmd) S.sw.sendCmd(k, txt); else { R.nav.tNow = R.sim.steps / sim.cfg.control_hz; R.nav.command(txt, R.sim); } };
      if (/\bkham pha\b|\bthu thap ban do\b|\bdo tham\b/.test(t) && !/\b(tim|truy tim|san tim)\b/.test(t) && (all || S.nRobots >= 1) && !/^r\s*[1-4]\b/.test(t)) {
        const back = !/khong ve|o lai/.test(t), ant = /\bkien\b|tu to chuc|bay kien/.test(t); S.exploreT0 = sim.steps; S.exploreK0 = S.smap ? S.smap.known : 0;
        if (!S.loc.on || !S.loc.lidar) toast("Bật “Tự định vị” và “Lidar 2D” để thấy bản đồ chung được vẽ.");
        for (const R of S.sw.robots) if (!R.failed && R.nav.busy) R.nav.reset();
        const plan = S.sw.missionStart(ant ? "kien" : "tram", back, !S.netCmd);
        if (plan) S.nav.say(`🗺️ Trạm chia việc: ${Object.keys(H.ROOMS).length} khu cho ${plan.length} robot – ` + plan.map(p => `${S.sw.robots[p.k].name}: ${p.rooms.map(q => H.ROOMS[q].name).join(", ")}`).join(" · "), "ok");
        $("locMap").checked = S.loc.map = true; store.set("loc", S.loc); setPlaying(true); $("hsCmd").value = ""; updateHouse(true); return;
      }
      const hm = /\b(tim|do tham|truy tim|san tim)\s+(.+)$/.exec(t);                   // “tất cả do thám tìm tủ lạnh rồi tập trung, chờ 10 giây, quay về”
      if (hm && (all || /tap trung/.test(t))) {
        const q = H.parseCommand("tới " + hm[2].split(/\s(roi|,|sau do)\s/)[0], null);
        if (!q || q.type !== "object") { toast("Chưa rõ cần tìm đồ vật nào."); return; }
        const w = /cho\s*(\d+)\s*(giay|s)/.exec(t), back = !/khong ve|o lai/.test(t);
        for (const R of S.sw.robots) if (!R.failed && R.nav.busy) R.nav.reset();
        S.sw.huntStart(q.id, w ? +w[1] : 10, back); S.exploreT0 = null;
        $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return;
      }
      const gm = /\b(canh gioi|tuan tra|gac)\b/.exec(t);                     // cảnh giới
      if (gm) {
        const after = text.slice(Math.max(0, text.length - t.length + gm.index + gm[0].length)), per = /moi\s*(\d+)\s*(giay|s|phut)/.exec(t);
        const rooms = [...new Set(after.split(/,|\bva\b|\bvà\b/i).map(x => H.parseCommand("vào " + x, null)).filter(q => q && q.type === "room").map(q => q.id))];
        const adapt = /co dinh/.test(t) ? false : /thich nghi/.test(t) ? true : $("hsGuardMode").value === "adapt";
        S.sw.guardStart(rooms, per ? +per[1] * (per[2] === "phut" ? 60 : 1) : 30, adapt); $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return;
      }
      if ((!/\d/.test(t) && /^(tat ca|ca bay)?\s*(dung|huy)( lai| het| canh gioi| nhiem vu)?\b/.test(t)) || /dung canh gioi/.test(t)) { S.sw.stopAll(!/tai cho|o lai/.test(t)); $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return; }
      const hb = /^r\s*([1-4])\s+(?:pin|dat pin)\s*(\d{1,3})\s*%?$/.exec(t), hs = /^(?:r\s*([1-4])\s+)?(?:ve sac|di sac|sac pin)\b/.exec(t);
      if (hb) { const k = +hb[1] - 1; if (S.sw.robots[k]) { $("hsBatOn").checked = true; S.sw.batOn = true; S.sw.setBat(k, +hb[2]); S.sw.say(`🔧 Đặt pin ${S.sw.robots[k].name} = ${hb[2]} %.`); } $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return; }
      if (hs) { const r = S.sw.robots[hs[1] ? +hs[1] - 1 : +($("hsTo").value || 0)]; if (r && !r.failed) { $("hsBatOn").checked = true; S.sw.batOn = true;
          if (S.sw.dockBy == null || S.sw.dockBy === r.i) S.sw.goCharge(r, false); else { r.batWait = true; S.sw.say(`⚠ ${r.name} xin sạc nhưng đế đang có ${S.sw.robots[S.sw.dockBy].name} → làm tiếp, đế trống thì về.`); } }
        $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return; }
      const hr = /^r\s*([1-4])\s+(mat song|hong song|mat ket noi)\b/.exec(t), hf = /^r\s*([1-4])\s+(sua|sua xong|hoi phuc|song lai)\b/.exec(t);
      if ((hr || hf || /\bsu co ngau nhien\b/.test(t) || /^r\s*[1-4]\s+(hong|chet|tat may)\b/.test(t)) && !$("hsFaultOn").checked) { $("hsFaultOn").checked = true; store.set("faultOn", true); $("hsFaultOn").onchange(); toast("Đã bật chế độ thử sự cố theo lệnh của anh."); }
      if (hr) { S.sw.cutRadio(+hr[1] - 1); $("hsCmd").value = ""; updateHouse(true); return; }
      if (hf) { S.sw.repair(+hf[1] - 1); $("hsCmd").value = ""; updateHouse(true); return; }
      const hc = /\bsu co ngau nhien\b(?:\s*(\d+))?/.exec(t);
      if (hc) { S.sw.chaos(hc[1] ? +hc[1] : 1, 60); $("hsCmd").value = ""; setPlaying(true); updateHouse(true); return; }
      const hk = /^r\s*([1-4])\s+(hong|chet|tat may)\b/.exec(t);              // giả lập robot hỏng
      if (hk) { S.sw.fail(+hk[1] - 1); $("hsCmd").value = ""; updateHouse(true); return; }
      if (all) { const rest = text.slice(text.length - t.length + all[0].length).trim() || text; const bad = S.sw.robots.find(R => !R.nav.validate(rest));
        if (bad) { toast(`Chưa hiểu lệnh “${rest}”.`); return; }
        S.sw.robots.forEach(R => toOne(R.i, rest)); S.nav.say(`📣 Lệnh cho cả bầy (${S.sw.n} robot): “${esc(rest)}”.`, "ok"); setPlaying(true); $("hsCmd").value = ""; updateHouse(true); return; }
    }
    let k = +($("hsTo").value || 0); const m = /^\s*r\s*([1-4])\b[\s,:.-]*/i.exec(text);
    if (m) { k = +m[1] - 1; text = text.slice(m[0].length) || text; }
    if (S.sw && isHouse() && S.netCmd) {                 // lệnh đi qua mạng mesh từ trạm tới robot
      const R = S.sw.robots[k]; if (!R) return;
      if (!R.nav.validate(text)) { toast(`${R.name} chưa hiểu lệnh “${text}”.`); return; }
      if (S.sw.links.length === 0 && S.sw.n) S.sw.mesh();
      S.sw.sendCmd(k, text); setPlaying(true);
      if (!S.sw.pending(k)) {} else if (R.online === false || !S.sw.links.some(([a, b]) => a.r === R || b.r === R)) toast(`${R.name} đang ngoài vùng sóng: lệnh chờ ở trạm và sẽ đi gián tiếp qua robot khác khi có đường.`);
    } else if (k > 0 && S.extra[k - 1]) {
      const r = S.extra[k - 1]; r.nav.tNow = r.sim.steps / sim.cfg.control_hz;
      if (r.nav.command(text, r.sim)) { S.nav.say(`🛰 R${k + 1} nhận lệnh: “${esc(text)}”.`, "ok"); setPlaying(true); }
      else toast(`R${k + 1} chưa hiểu lệnh “${text}”.`);
    } else {
      S.nav.tNow = sim.steps / sim.cfg.control_hz;
      if (S.nav.command(text, sim)) { S.cmdAt = sim.steps; setPlaying(true); }
    }
    $("hsCmd").value = ""; updateHouse(true);
  }
  function stepState() {
    const n = S.nav, p = n.phase, st = [0, 0, 0, 0, 0];               // 0 chưa, 1 đang, 2 xong
    if (!n.target) return st;
    st[0] = 2;
    const roomKnown = !!n.room && p !== "dinh_vi";
    st[1] = roomKnown ? 2 : 1;
    const doorsDone = roomKnown && n.leg >= n.legs.length && !["tim_moc", "toi_moc", "qua_cua"].includes(p);
    st[2] = !roomKnown ? 0 : doorsDone ? 2 : 1;
    const found = ["toi_vat", "quay_mat", "xong"].includes(p) || (n.target.isRoom && doorsDone);
    st[3] = !doorsDone ? 0 : found ? 2 : 1;
    st[4] = p === "xong" ? 2 : found ? 1 : 0;
    if (["that_bai", "va_cham"].includes(p)) for (let i = 0; i < 5; i++) if (st[i] === 1) st[i] = 0;
    return st;
  }
  function syncSecUI() {                               // nút chế độ an ninh + trạng thái
    const sb = $("secHud"); if (sb) { const on = !!(S.sec && S.sec.I && S.sec.active && isHouse()); sb.hidden = !on;
      if (on) sb.innerHTML = "🚨 <b>Người lạ</b> · " + (S.sec.mode === "ap_sat" ? "áp sát + còi" : "bám 2 m") + "<br>" + S.sw.robots.filter(r => r.sec && r.sec.role).map(r => `<b style="color:${r.color}">${r.name}</b> ${({ bam: "bám", quay: "● quay video", chan: "canh lối ra", vay: "áp sát", chay: "↩ về trạm" })[r.sec.role]}`).join(" · "); }
    const m = S.sec ? S.sec.mode : S.secMode || "bam";
    $("secBam").classList.toggle("on", m === "bam"); $("secAp").classList.toggle("on", m === "ap_sat");
    if (S.sec) $("secStat").innerHTML = S.sec.status();
  }
  function updateHouse(force) {
    if (!isHouse()) return;
    syncSecUI();
    const n = S.nav;
    [...$("hsSteps").children].forEach((el, i) => { const s = stepState()[i]; el.classList.toggle("done", s === 2); el.classList.toggle("now", s === 1); });
    $("hsRoom").textContent = n.room ? H.ROOMS[n.room].name.replace("Phòng ", "P. ") : "?";
    $("hsTime").textContent = n.target ? Math.round((sim.steps - S.cmdAt) / sim.cfg.control_hz) : 0;
    $("hsDist").textContent = n.goal && n.busy ? fmt(Math.hypot(n.goal.x - sim.x, n.goal.y - sim.y), 1) : "–";
    $("hsBumps").textContent = sim.bumps || 0;
    $("hsPhase").textContent = H.PHASE[n.phase] || "";
    const sw = S.sw;
    const lt = S.loc.on && S.sw ? S.sw.robots.map((r, i) => { const L = S.locs[i]; return L ? `${r.name}: sai ${fmt(L.err, 2)} m${L.lidOk ? " · lidar khớp" : ""}${L.gps ? " · GPS RTK" : L.anchors.length ? " · UWB " + L.anchors.length + " mốc" : ""}` : ""; }).join(" | ") + (S.smap ? ` · bản đồ chung ${S.smap.pct}%` : "") : "Đang dùng vị trí lý tưởng (robot biết chính xác mình ở đâu).";
    if (lt !== S.locTxt) { S.locTxt = lt; $("hsLoc").textContent = lt; }
    const sp = $("swPanel"); sp.hidden = !(sw && isHouse());
    if (!sp.hidden && !$("swForm").hidden && (S.qTick = (S.qTick || 0) + 1) % 5 === 0 && !$("swForm").contains(document.activeElement)) S.fillPick && S.fillPick();
    if (!sp.hidden) {
      const key = sw.robots.map(r => r.name).join(",");                     // dựng khung 1 lần; sau đó chỉ thay chữ bên trong → nút không bao giờ xê dịch
      if (key !== S.swKey) { S.swKey = key; const rowsH = p => sw.robots.map(r => `<div class="swr" data-r="${r.i}"><i style="background:${r.color}">${r.name}</i>
        <div class="sx"><div class="st"></div><div class="ss"></div></div><span class="bt" title=""><i></i><em></em></span><span class="sig" title=""><b></b><b></b><b></b><b></b></span>
        <b class="swb"><button data-sw="fail" data-k="${r.i}" title="Làm hỏng ${r.name}">💥</button><button data-sw="radio" data-k="${r.i}" title="Cắt sóng ${r.name}">📵</button><button data-sw="fix" data-k="${r.i}" title="Sửa ${r.name}">🔧</button></b></div>`).join(""); $("swRows").innerHTML = rowsH();  }
      const slow = (S.swT = (S.swT || 0) + 1) % 3 === 0;                     // chữ trạng thái đổi chậm (~0,6 s/lần)
      for (const r of sw.robots) {
        const T = sw.taskOf(r), q = r.failed || r.radioDead ? null : sw.linkOf(r), db = smoothDb("r" + r.i, q), nb = bars(db);
        for (const row of document.querySelectorAll(`.swr[data-r="${r.i}"]`)) {
        row.classList.toggle("bad", !!T.bad); row.classList.toggle("chg", sw.t - (r.changedT ?? -99) < 6);
        if (slow || T.bad !== row._bad) { row._bad = T.bad; const st = row.querySelector(".st"), ss = row.querySelector(".ss");
          const t1 = T.txt.replace(/\(chưa xem (\d+) s\)/, (m, x) => `(chưa xem ${Math.round(x / 10) * 10} s)`);
          if (st.textContent !== t1) { st.textContent = t1; st.title = T.txt; } if (ss.textContent !== (T.sub || "")) { ss.textContent = T.sub || ""; ss.title = T.sub || ""; } }
        const bt = row.querySelector(".bt"), bv = Math.round(r.bat ?? 100); bt.hidden = !sw.batOn;
        if (sw.batOn && bt._v !== bv + (r.batMode || "")) { bt._v = bv + (r.batMode || ""); bt.querySelector("i").style.width = bv + "%"; bt.querySelector("em").textContent = (r.batMode === "sac" ? "⚡" : "") + bv + "%";
          bt.dataset.lv = bv < 10 ? "0" : bv < 30 ? "1" : "2"; bt.title = `Pin ${bv} %` + (r.batMode === "sac" ? " – đang sạc" : ""); }
        const sg = row.querySelector(".sig"); sg.dataset.n = nb; sg.title = db == null ? "Không có sóng" : `Sóng ≈ ${db} dBm`; }
      }
    }
    const memKey = JSON.stringify(n.mem) + (S.layout ? JSON.stringify(Object.keys(S.layout)) : "") + scenario?.obstacles.length;
    if (force || memKey !== S.memKey) {
      S.memKey = memKey;
      $("hsMem").innerHTML = Object.entries(n.mem).map(([id, r]) => {
        const o = scenario.obstacles.find(q => q.id === id); if (!o) return "";
        const truth = H.roomAt(o.x, o.y), wrong = truth !== r;
        return `<div class="${wrong ? "wrong" : ""}" title="${wrong ? "Thật ra đang ở " + esc(H.ROOMS[truth].name) : "Đúng"}"><span>${esc(o.label)}${o.id === "cay_ngu" ? " 2" : ""}</span><b>${esc(H.ROOMS[r].name.replace("Phòng ", "P. "))}</b></div>`;
      }).join("");
    }
    if (force || n.log.length !== S.logShown) {
      S.logShown = n.log.length;
      const L = $("hsLog");
      L.innerHTML = n.log.length ? n.log.map(e => `<div class="${e.kind}"><span class="t">${fmt(e.t, 1)}s</span>${e.msg}</div>`).join("")
        : '<div>Gõ hoặc nói lệnh, hoặc chạm một nút ở trên. Robot sẽ ghi lại từng bước nó suy nghĩ ở đây.</div>';
      L.scrollTop = L.scrollHeight;
    }
  }
  function setupMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    $("hsMic").onclick = () => {
      if (!SR) { toast("Trình duyệt này chưa hỗ trợ nhận giọng nói. Anh gõ lệnh vào ô bên cạnh."); return; }
      try {
        const rec = new SR(); rec.lang = "vi-VN"; rec.interimResults = false; rec.maxAlternatives = 1;
        $("hsMic").classList.add("rec"); toast("Đang nghe…");
        rec.onresult = e => { const t = e.results[0][0].transcript; $("hsCmd").value = t; toast(`Nghe được: “${t}”`); sendCommand(t); };
        rec.onerror = e => { toast(e.error === "not-allowed" ? "Trang chưa được cấp quyền micro (một số trang nhúng chặn micro). Hãy gõ lệnh." : "Không nghe rõ: " + e.error); };
        rec.onend = () => $("hsMic").classList.remove("rec");
        rec.start();
      } catch (e) { $("hsMic").classList.remove("rec"); toast("Không bật được micro: " + e.message); }
    };
  }
  function randomStart() {
    const sc = H.buildScenario(), t = new C.Sim();
    for (let i = 0; i < 300; i++) {
      const B = H.BOUNDS, x = B.x0 + 0.3 + Math.random() * (B.x1 - B.x0 - 0.6), y = B.y0 + 0.3 + Math.random() * (B.y1 - B.y0 - 0.6);
      if (!H.roomAt(x, y)) continue;
      sc.start = { x, y, yaw: Math.random() * 6.28 - 3.14 }; t.load(sc, { endOnGoal: false });
      const free = t.allObstacles().every(o => {
        if (o.kind === "cyl" || o.kind === "mover") return Math.hypot(o.x - x, o.y - y) > o.r + 0.35;
        const qx = Math.max(o.x - o.hx, Math.min(x, o.x + o.hx)), qy = Math.max(o.y - o.hy, Math.min(y, o.y + o.hy));
        return Math.hypot(x - qx, y - qy) > 0.35;
      });
      if (free) return sc.start;
    }
    return Object.assign({}, H.START);
  }

  // ======================================================== BẢNG SÂN HUẤN LUYỆN
  function buildObsList() {
    $("obsList").innerHTML = C.OBS_LABELS.map(([n, u], i) =>
      `<div class="obsrow" title="${esc(u)}"><span>${i + 1}. ${esc(n)}</span><div class="bar ${[1, 5, 6, 7, 8, 9, 10, 11].includes(i) ? "sym" : ""}"><i id="ob${i}"></i></div><span class="num" id="ov${i}">0</span></div>`).join("");
    $("net1").innerHTML = "<i></i>".repeat(64); $("net2").innerHTML = "<i></i>".repeat(64);
  }
  function updatePanel() {
    if (isHouse()) return;
    const o = sim.obs || [];
    o.forEach((v, i) => {
      const sym = [1, 5, 6, 7, 8, 9, 10, 11].includes(i), b = $("ob" + i);
      if (sym) { const w = Math.abs(v) * 50; b.style.left = (v >= 0 ? 50 : 50 - w) + "%"; b.style.width = w + "%"; }
      else { b.style.left = "0"; b.style.width = Math.max(0, Math.min(1, v)) * 100 + "%"; }
      $("ov" + i).textContent = fmt(v);
    });
    $("stStep").textContent = sim.steps; $("stV").textContent = fmt(sim.cmdV ?? 0); $("stW").textContent = fmt(sim.cmdW ?? 0);
    $("stRet").textContent = fmt(sim.ret, 0);
    const b = S.brains[S.controllerId];
    if (b && b.activations) ["net1", "net2"].forEach((id, k) => {
      const a = b.activations[k], cells = $(id).children;
      if (!a) return;
      for (let i = 0; i < cells.length && i < a.length; i++) {
        const v = a[i], t = Math.min(1, Math.abs(v));
        cells[i].style.background = v >= 0 ? `rgba(214,40,57,${0.1 + 0.9 * t})` : `rgba(31,78,140,${0.1 + 0.9 * t})`;
      }
    });
  }
  function updateStats() {
    $("cEp").textContent = S.stats.ep; $("cOk").textContent = S.stats.dich; $("cHit").textContent = S.stats.vacham; $("cTo").textContent = S.stats.hetgio;
  }

  // ============================================================ BỘ NÃO
  async function loadBuiltins() {
    for (const b of BUILTIN_BRAINS) {
      try { const r = await fetch(b.file); S.brains[b.id] = new C.MLPBrain(await r.json()); }
      catch (e) { $("brainErr").textContent = "Không tải được " + b.file + " (cần mở trang qua máy chủ web)."; }
    }
    for (const [id, j] of Object.entries(store.get("uploaded", {}))) { try { S.brains[id] = new C.MLPBrain(j); } catch (e) { /* bỏ qua */ } }
    fillBrainSelect();
  }
  function fillBrainSelect() {
    const sel = $("selBrain");
    const opts = Object.entries(S.brains).map(([id, b]) => `<option value="${esc(id)}">🧠 ${esc(b.name)}</option>`);
    opts.push('<option value="manual">🎮 Lái tay (bàn phím / nút)</option>', '<option value="custom">✍️ Tự viết (JavaScript)</option>');
    sel.innerHTML = opts.join("");
    if (![...sel.options].some(o => o.value === S.controllerId)) S.controllerId = Object.keys(S.brains)[0] || "manual";
    sel.value = S.controllerId; onController();
  }
  function onController() {
    S.controllerId = $("selBrain").value; store.set("controller3", S.controllerId);
    $("joy").classList.toggle("show", S.controllerId === "manual");
    const b = S.brains[S.controllerId];
    $("brainInfo").textContent = b ? `Mạng MLP ${b.layers.map(l => l.b.length).join("-")}, ${b.params.toLocaleString("vi-VN")} tham số, đầu vào 12 số → (v, ω).`
      : S.controllerId === "manual" ? "Bạn tự lái: lớp an toàn vẫn hoạt động." : "Đoạn mã ở mục 6 sẽ quyết định (v, ω).";
    hud();
  }
  async function uploadBrain(file) {
    $("brainErr").textContent = "";
    try {
      let json;
      if (file.name.endsWith(".json")) json = JSON.parse(await file.text());
      else {
        if (typeof JSZip === "undefined") throw new Error("Thiếu thư viện JSZip để đọc .npz");
        const zip = await JSZip.loadAsync(await file.arrayBuffer()), files = {};
        for (const n of Object.keys(zip.files)) files[n] = await zip.files[n].async("arraybuffer");
        json = C.npzToBrainJSON(files, file.name.replace(/\.npz$/, ""));
      }
      json.name = json.name || file.name;
      const brain = new C.MLPBrain(json), id = "up_" + Date.now();
      S.brains[id] = brain;
      const up = store.get("uploaded", {}); up[id] = json; store.set("uploaded", up);
      S.controllerId = id; fillBrainSelect();
    } catch (e) { $("brainErr").textContent = "Không đọc được bộ não: " + e.message; }
  }

  // ======================================================== CHẤM ĐIỂM
  function runBench(ids) {
    const N = +$("selBenchN").value, out = $("benchOut"), csv = [["bo_nao", "cap", "luot", "toi_dich", "va_cham", "het_gio", "ti_le_buoc_lui"]];
    out.innerHTML = '<p class="muted">Đang chấm…</p>';
    const jobs = []; ids.forEach(id => { for (let lv = 1; lv <= 5; lv++) jobs.push([id, lv]); });
    const res = {}; let k = 0;
    const tick = () => {
      if (k >= jobs.length) return finish();
      const [id, lv] = jobs[k++];
      const base = controllerFor(id), r = C.benchmark(S.unstuck ? C.makeUnstuck(o => base(o), S.cfg) : o => base(o), lv, N, 50000, S.cfg);
      (res[id] = res[id] || {})[lv] = r;
      csv.push([S.brains[id]?.name || id, lv, N, r.dich, r.vacham, r.hetgio, r.rev.toFixed(3)]);
      out.innerHTML = `<p class="muted">Đang chấm… ${k}/${jobs.length}</p>`;
      setTimeout(tick, 0);
    };
    const finish = () => {
      let h = `<table><thead><tr><th>Bộ não</th>${[1, 2, 3, 4, 5].map(l => `<th class="n">Cấp ${l}</th>`).join("")}</tr></thead><tbody>`;
      for (const id of ids) {
        h += `<tr><td>${esc(S.brains[id]?.name || id)}</td>` + [1, 2, 3, 4, 5].map(l => {
          const r = res[id][l], p = Math.round(r.succ * 100);
          return `<td class="n"><b style="color:${p >= 80 ? "var(--ok)" : p >= 60 ? "var(--warn)" : "var(--red)"}">${p}%</b><br><span class="muted">va ${Math.round(r.coll * 100)}%</span><br><span class="muted" style="color:${r.rev > 0.3 ? "var(--red)" : "inherit"}">lùi ${Math.round(r.rev * 100)}%</span></td>`;
        }).join("") + "</tr>";
      }
      h += `</tbody></table><p class="muted">Tỉ lệ tới đích, va chạm và % bước đi lùi (lùi nhiều = lái mù vì cảm biến chỉ ở phía trước), ${N} lượt mỗi cấp, bản đồ cố định theo seed.</p>`;
      out.innerHTML = h; S.lastBench = csv.map(r => r.join(",")).join("\n"); $("btnBenchCsv").disabled = false;
    };
    tick();
  }
  function controllerFor(id) {
    if (id === S.controllerId) return controller;
    const b = S.brains[id]; return o => (b ? b.act(o) : [0, 0]);
  }

  // ======================================================== SỬA BẢN ĐỒ / ĐẶT XE
  function applyTool(x, y) {
    if (isHouse()) {
      if (!H.roomAt(x, y)) return;
      if (S.tool === "place") {
        S.hStart = { x, y, yaw: S.hStart.yaw || 0 }; store.set("hStart_" + H.KEY, S.hStart);
        S.tool = "none"; $("hsPlace").classList.remove("on"); buildHouse(); restart(true); return;
      }
      if (S.tool === "move1") {
        let best = null, bd = 0.7;
        for (const o of scenario.obstacles) if (H.MOVABLE.includes(o.id)) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = o; } }
        if (!best) { toast("Chạm gần một món dời được: tivi, ghế bành, chậu cây, bàn trà, tủ lạnh, bàn làm việc, kệ sách, tủ quần áo."); return; }
        S.moveSel = best.id; S.tool = "move2"; toast(`Đã chọn ${best.label}. Chạm vào chỗ mới.`); return;
      }
      if (S.tool === "move2") {
        const o = scenario.obstacles.find(q => q.id === S.moveSel), e = o.kind === "cyl" ? [o.r, o.r] : [o.hx, o.hy];
        const n = { x, y, hx: o.hx, hy: o.hy, face: o.face, room: H.roomAt(x, y) };
        const box = { x, y, hx: e[0], hy: e[1] };
        const clash = sim.allObstacles().some(q => q !== o && q.kind !== "mover" &&
          Math.max(Math.abs(q.x - x) - (q.hx ?? q.r) - box.hx, Math.abs(q.y - y) - (q.hy ?? q.r) - box.hy) < 0.03);
        if (clash) { toast("Chỗ đó bị vướng tường hoặc đồ khác, chạm chỗ trống hơn."); return; }
        S.layout = Object.assign({}, S.layout || {}, { [o.id]: n }); store.set("layout_" + H.KEY, S.layout);
        toast(`Đã dời ${o.label} sang ${H.ROOMS[n.room].name.toLowerCase()}. Robot chưa biết – thử ra lệnh xem!`);
        S.tool = "none"; S.moveSel = null; $("hsMove").classList.remove("on"); buildHouse(); restart(true); return;
      }
      return;
    }
    const B = sim.bounds;
    if (x < B.x0 + 0.1 || x > B.x1 - 0.1 || y < B.y0 + 0.1 || y > B.y1 - 0.1) return;
    const obs = scenario.obstacles;
    switch (S.tool) {
      case "cyl": obs.push({ kind: "cyl", x, y, r: 0.15 }); break;
      case "box": obs.push({ kind: "box", x, y, hx: 0.2, hy: 0.15 }); break;
      case "wall": obs.push({ kind: "wall", x, y, hx: 1.0, hy: 0.05 }); break;
      case "mover": { const a = Math.random() * 6.28; obs.push({ kind: "mover", x, y, r: 0.15, vx: 0.18 * Math.cos(a), vy: 0.18 * Math.sin(a) }); break; }
      case "goal": scenario.goal = { x, y }; break;
      case "start": scenario.start = Object.assign({}, scenario.start, { x, y }); break;
      case "rotate": scenario.start.yaw = C.wrap(scenario.start.yaw + Math.PI / 4); break;
      case "del": {
        let best = -1, bd = 0.5;
        obs.forEach((o, i) => { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) obs.splice(best, 1); break;
      }
    }
    scenario.custom = true; setPlaying(false); restart();
  }
  function updateMapInfo() {
    if (isHouse() || !scenario) return;
    const o = scenario.obstacles, cnt = k => o.filter(x => x.kind === k).length;
    $("mapInfo").textContent = `Bản đồ: ${cnt("cyl")} trụ, ${cnt("box")} hộp, ${cnt("wall")} tường trong, ${cnt("mover")} người đi lại${scenario.custom ? " (đã sửa tay)" : ""}.`;
  }

  // ======================================================== CẤU HÌNH ROBOT
  // [khóa, nhãn, nhỏ nhất, lớn nhất, bước, hệ số hiển thị, đơn vị]
  const CFG_FIELDS = [
    ["v_max", "🏎️ Tốc độ tiến tối đa", 0.1, 0.6, 0.01, 1, "m/s"], ["w_max", "🔄 Tốc độ quay tối đa", 0.5, 3, 0.1, 1, "rad/s"],
    ["sonar_range", "📡 Tầm siêu âm", 0.5, 4, 0.1, 1, "m"], ["safety_stop", "🛑 Khoảng dừng an toàn", 0.05, 0.4, 0.01, 100, "cm"],
    ["cam_range", "📷 Tầm YOLO tin cậy", 1, 6, 0.1, 1, "m"], ["cam_fov_half", "👁️ Góc nhìn camera", 0.26, 1.05, 0.01, 360 / Math.PI, "°"],
    ["wheel_base", "↔️ Khoảng cách 2 bánh", 0.08, 0.25, 0.005, 100, "cm"], ["wheel_radius", "⭕ Bán kính bánh", 0.02, 0.05, 0.001, 1000, "mm"],
    ["collide_r", "🔵 Bán kính thân xe", 0.07, 0.2, 0.005, 100, "cm"],
  ];
  const cfgShow = (k, v) => { const f = CFG_FIELDS.find(x => x[0] === k); const d = v * f[5]; return (Math.abs(d) >= 10 ? d.toFixed(0) : d.toFixed(2)).replace(".", ",") + " " + f[6]; };
  function buildCfgForm() {
    $("cfgForm").innerHTML = CFG_FIELDS.map(([k, n, lo, hi, st]) =>
      `<div class="sl ${Math.abs(S.cfg[k] - C.DEFAULT_CFG[k]) > 1e-9 ? "changed" : ""}" id="sl_${k}"><span>${esc(n)}</span><b id="sv_${k}">${cfgShow(k, S.cfg[k])}</b>
        <input type="range" id="cf_${k}" min="${lo}" max="${hi}" step="${st}" value="${S.cfg[k]}" aria-label="${esc(n)}"></div>`).join("");
    for (const [k] of CFG_FIELDS) {
      const el = $("cf_" + k);
      el.oninput = () => { $("sv_" + k).textContent = cfgShow(k, +el.value); };
      el.onchange = () => { applyCfg(Object.assign({}, S.cfg, { [k]: +el.value })); toast(`Đã đổi ${CFG_FIELDS.find(f => f[0] === k)[1].replace(/^\S+\s/, "").toLowerCase()} → ${cfgShow(k, +el.value)}`); };
    }
  }
  let toastT = 0;
  function toast(msg, ms = 4500) { $("hsErr").textContent = msg; clearTimeout(toastT); if (msg) toastT = setTimeout(() => { $("hsErr").textContent = ""; }, ms); }
  function applyCfg(cfg) {
    S.cfg = cfg; store.set("cfg", Object.fromEntries(Object.entries(cfg).filter(([k]) => cfg[k] !== C.DEFAULT_CFG[k])));
    sim = new C.Sim(S.cfg); buildCfgForm(); restart();
  }

  // ======================================================== HỘP DỮ LIỆU
  function showData(title, text, editable, onOk) {
    $("modalTitle").textContent = title; $("modalText").value = text; $("modalText").readOnly = !editable;
    $("modalMsg").textContent = ""; $("modal").classList.add("show");
    $("modalOk").textContent = editable ? "Nạp" : "Đóng";
    $("modalOk").onclick = () => { if (editable && onOk) { try { onOk($("modalText").value); } catch (e) { $("modalMsg").textContent = "Lỗi: " + e.message; return; } } $("modal").classList.remove("show"); };
  }
  $("modalCopy").onclick = async () => {
    try { await navigator.clipboard.writeText($("modalText").value); $("modalMsg").textContent = "Đã sao chép"; }
    catch (e) { $("modalText").select(); $("modalMsg").textContent = "Hãy nhấn Ctrl+C (hoặc giữ để sao chép)"; }
  };
  $("modal").addEventListener("click", e => { if (e.target.id === "modal") $("modal").classList.remove("show"); });

  // ======================================================== CHẾ ĐỘ & GÓC NHÌN
  function setViewMode(v) {
    S.view = v;
    for (const [id, vv] of [["v2d", "2d"], ["v3d", "3d"], ["v3dFollow", "3dfollow"], ["v3dFpv", "3dfpv"]]) $(id).classList.toggle("on", vv === v);
    if (v === "2d") three.hide();
    else if (!three.setMode(v)) { toast($("brainErr").textContent = "Không tải được thư viện 3D, đang dùng mặt bằng 2D."); S.view = "2d"; $("v2d").classList.add("on"); $("v3d").classList.remove("on"); }
    render();
  }
  const LEGENDS = {
    house: [["#0B2545", "Tường"], ["#D62839", "Đích / người đi lại"], ["#111", "Mốc ArUco"], ["#E0A100", "Tia siêu âm"], ["#6F8FBF", "Tầm nhìn camera"], ["#1F4E8C", "Đường đã đi"]],
    train: [["#0B2545", "Xe / tường"], ["#D62839", "Đích"], ["#E8D2B0", "Thùng"], ["#1F4E8C", "Trụ tròn"], ["#E0A100", "Tia siêu âm"], ["#6F8FBF", "Tầm nhìn camera"]],
  };
  function setMode(m) {
    S.mode = m; store.set("mode", m); if (m !== "house") $("swPanel").hidden = true; $("zoomBox").hidden = true;   // bỏ nút thu phóng: dùng con lăn chuột / chụm 2 ngón, nhấp đúp để về toàn bản đồ
    $("modeHouse").classList.toggle("on", m === "house"); $("modeTrain").classList.toggle("on", m === "train");
    document.querySelectorAll("#rail button").forEach(b => b.classList.toggle("hide", !(b.dataset.m === "both" || b.dataset.m === m)));
    $("cmdbar").classList.toggle("hide", m !== "house"); $("helpLayers").classList.toggle("hide", m !== "house");
    $("btnNew").title = m === "house" ? "Chỗ xuất phát ngẫu nhiên" : "Bản đồ mới";
    $("headline").textContent = m === "house" ? "Robot nhận lệnh trong nhà" : "Sân huấn luyện 5 cấp"; $("topMap").hidden = m !== "house";
    openTab(S.tabs[m] || (m === "house" ? "cmd" : "level"), !matchMedia("(max-width: 820px)").matches || S.sideOpen);
    $("subline").textContent = m === "house"
      ? "Ra lệnh “đi tới tủ lạnh”: robot tự nhận phòng, tìm mốc cửa, qua cửa, nhận ra đồ vật bằng YOLO và để bộ não PPO lái tới nơi."
      : "Thả xe vào sân 5×5 m giống lúc huấn luyện, xem bộ não tự lái, né vật cản và chấm điểm hàng loạt.";
    $("legend").innerHTML = LEGENDS[m].map(([c, t]) => `<span style="--c:${c}">${esc(t)}</span>`).join("");
    setPlaying(false); S.tool = "none";
    newScenario();
    setViewMode(m === "house" ? (S.view === "2d" ? "2d" : "3d") : (S.view === "3d" ? "2d" : S.view));
    resize2d(); three.size(); render();
  }

  // ======================================================== THANH ICON + SIDEBAR
  function openTab(tab, open = true) {
    if (tab === "thucte") tab = "robot";   // "Thực tế" là trang riêng (thucte.html)
    S.tabs[S.mode] = tab; store.set("tabs", S.tabs); S.sideOpen = open;
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === tab));
    document.querySelectorAll("#rail button").forEach(b => b.classList.toggle("on", open && b.dataset.tab === tab));
    const sec = document.querySelector(`.tab[data-tab="${tab}"]`), rb = document.querySelector(`#rail button[data-tab="${tab}"] .i`);
    $("sideTitle").innerHTML = (rb ? rb.innerHTML : "") + esc(sec ? Ico.strip(sec.dataset.title) : "");
    $("side").classList.toggle("closed", !open); document.body.classList.toggle("side-open", open);
    if (tab === "prog" || tab === "mem") updateHouse(true);
    if (tab === "think") updatePanel();
  }

  // ======================================================== SỰ KIỆN
  function bind() {
    Ico.mount(document.body);                            // emoji → bộ icon nét mảnh thống nhất
    document.addEventListener("click", e => { const h = e.target.closest && e.target.closest("[data-help]"); if (!h) return; e.preventDefault();
      openTab("help"); const el = $(h.dataset.help); if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1400); } });
    $("modeHouse").onclick = () => setMode("house"); $("modeTrain").onclick = () => setMode("train");
    $("rail").onclick = e => { const b = e.target.closest("button[data-tab]"); if (!b) return; const same = S.tabs[S.mode] === b.dataset.tab && S.sideOpen; openTab(b.dataset.tab, !same); };
    $("sideClose").onclick = () => openTab(S.tabs[S.mode], false);
    $("selLevel").innerHTML = Object.entries(C.LEVELS).map(([k, L]) => `<option value="${k}">Cấp ${k}: ${esc(L.name)}</option>`).join("");
    $("selLevel").value = S.level;
    $("selLevel").onchange = e => { S.level = +e.target.value; newScenario(); };
    $("inSeed").onchange = e => newScenario(Math.max(1, +e.target.value || 1));
    $("chkNoise").onchange = () => restart();
    $("chkUnstuck").checked = S.unstuck; $("chkUnstuck").onchange = e => { S.unstuck = e.target.checked; store.set("unstuck", S.unstuck); S.us.reset(); hud(); };
    $("selBrain").onchange = () => { onController(); if (!isHouse()) restart(); };
    $("btnPlay").onclick = () => setPlaying(!S.playing);
    $("btnStep").onclick = () => { setPlaying(false); stepOnce(); updatePanel(); updateHouse(); render(); };
    $("btnReset").onclick = () => { setPlaying(false); if (isHouse()) buildHouse(); restart(); };
    $("btnNew").onclick = () => { if (isHouse()) { S.hStart = randomStart(); store.set("hStart_" + H.KEY, S.hStart); setPlaying(false); buildHouse(); restart(); } else newScenario(S.seed + 1); };
    $("selSpeed").value = String(S.speed);
    $("selSpeed").onchange = e => { S.speed = +e.target.value; };
    $("v2d").onclick = () => setViewMode("2d"); $("v3d").onclick = () => setViewMode("3d");
    $("v3dFollow").onclick = () => setViewMode("3dfollow"); $("v3dFpv").onclick = () => setViewMode("3dfpv");
    // nhà
    buildChips();
    const mq = matchMedia("(max-width: 820px)");
    const placeCmd = () => { $("ctl").insertBefore($("cmdbar"), $("ctl").firstChild); };   // ô lệnh luôn nằm ở thanh điều khiển (cả điện thoại)
    placeCmd(); mq.addEventListener ? mq.addEventListener("change", placeCmd) : mq.addListener(placeCmd);
    $("vLabels").onclick = () => { S.labels = !S.labels; store.set("labels", S.labels); $("vLabels").classList.toggle("on", S.labels); render(); };
    $("vLabels").classList.toggle("on", S.labels);
    $("hsChips").onclick = e => { const b = e.target.closest("button[data-c]"); if (b) sendCommand(b.dataset.c); };
    $("hsSend").onclick = () => sendCommand($("hsCmd").value);
    $("secSpawn").onclick = () => { if (!isHouse() || !S.sec) return; S.sec.spawn(); syncSecUI(); if (!S.playing) setPlaying(true); };
    $("secRemove").onclick = () => { if (S.sec) { S.sec.remove(false); syncSecUI(); } };
    for (const id of ["secBam", "secAp"]) $(id).onclick = () => { S.secMode = $(id).dataset.m; if (S.sec) S.sec.setMode(S.secMode); syncSecUI(); };
    $("secChase").onchange = () => { S.secChase = $("secChase").checked; if (S.sec) S.sec.canChase = S.secChase; };
    $("secSound").onchange = () => { S.secSound = $("secSound").checked; if (S.sec) { S.sec.sound = S.secSound; S.sec.beep(S.sec.alarm); } };
    $("hsCmd").addEventListener("keydown", e => { if (e.key === "Enter") sendCommand($("hsCmd").value); });
    $("hsPlace").onclick = () => {
      S.tool = S.tool === "place" ? "none" : "place"; $("hsPlace").classList.toggle("on", S.tool === "place");
      toast(S.tool === "place" ? "Chạm vào chỗ trống trên mặt bằng để đặt xe." : "");
    };
    $("hsBump").onchange = () => { setPlaying(false); buildHouse(); restart(true); };
    const MV = [["mvNguoiKhach", "nguoi_khach"], ["mvNguoiBep", "nguoi_bep"], ["mvMeo", "meo"]];
    for (const [el, k] of MV) {
      $(el).checked = S.movers.includes(k);
      $(el).onchange = () => { S.movers = MV.filter(([e]) => $(e).checked).map(([, kk]) => kk); store.set("movers", S.movers); setPlaying(false); buildHouse(); restart(true); };
    }
    $("hsShuffle").onclick = () => {
      S.layout = H.shuffleLayout(1 + Math.floor(Math.random() * 1e6), S.hStart); store.set("layout_" + H.KEY, S.layout);
      setPlaying(false); buildHouse(); restart(true);
      const moved = Object.keys(S.layout).filter(id => S.layout[id].room !== H.FURNITURE.find(f => f.id === id).room).length;
      toast(`Đã xáo trộn ${Object.keys(S.layout).length} món (${moved} món sang phòng khác). Robot chưa biết – thử ra lệnh!`);
    };
    $("hsMove").onclick = () => {
      S.tool = S.tool.startsWith("move") ? "none" : "move1"; $("hsMove").classList.toggle("on", S.tool !== "none");
      toast(S.tool === "move1" ? "Chạm vào món đồ muốn dời (trên mặt bằng hoặc 3D)." : "");
    };
    const locIds = { locOn: "on", locImu: "imu", locLid: "lidar", locUwb: "uwb", locMap: "map" };
    for (const [id, k] of Object.entries(locIds)) { $(id).checked = !!S.loc[k];
      $(id).onchange = () => { S.loc[k] = $(id).checked; store.set("loc", S.loc); if (k === "on") { setPlaying(false); restart(); } else render(); }; }
    $("hsJam").checked = S.jam = false; $("hsJam").onchange = () => { S.jam = $("hsJam").checked; toast(S.jam ? "Đã gây nhiễu: mọi robot mất sóng, không ai liên lạc được." : "Sóng đã trở lại."); };
    $("hsNet").checked = S.netCmd; $("hsNet").onchange = () => { S.netCmd = $("hsNet").checked; store.set("netCmd", S.netCmd); };
    $("hsRelay").checked = store.get("relay", true); $("hsRelay").onchange = () => { store.set("relay", $("hsRelay").checked); if (S.sw) S.sw.relayOn = $("hsRelay").checked; };
    $("btnSwarmN").textContent = S.nRobots;
    $("btnSwarm").onclick = () => { S.nRobots = S.nRobots % 4 + 1; $("hsN").value = String(S.nRobots); $("hsN").onchange(); };
    $("hsN").value = String(S.nRobots);
    $("hsN").onchange = () => { S.nRobots = +$("hsN").value; store.set("nRobots", S.nRobots); $("btnSwarmN").textContent = S.nRobots; setPlaying(false); restart();
      toast(S.nRobots > 1 ? `Đã có ${S.nRobots} robot. Chọn robot ở ô cạnh dòng lệnh, hoặc gõ “R2 vào bếp”.` : "Còn 1 robot."); };
    $("hsMap").value = H.KEY;
    const tm = $("topMap"); tm.innerHTML = [...$("hsMap").options].map(o => `<option value="${o.value}">${Ico.strip(o.textContent).replace(/ – .*/, "")}</option>`).join(""); tm.value = H.KEY;   // chọn bản đồ ngay trên thanh tiêu đề
    tm.onchange = () => { if (!isHouse()) $("modeHouse").click(); $("hsMap").value = tm.value; $("hsMap").onchange(); };
    $("hsMap").onchange = () => { setTimeout(() => S.fillDel && S.fillDel(), 0);
      H.use($("hsMap").value); try { localStorage.setItem("rlab.hmap", H.KEY); } catch (e) { } $("topMap").value = H.KEY;
      if (S.nRobots === 1 && ["kho", "toanha", "benhvien", "doanhtrai"].includes(H.KEY)) { S.nRobots = 3; store.set("nRobots", 3); $("hsN").value = "3"; $("btnSwarmN").textContent = 3; }
      S.layout = store.get("layout_" + H.KEY, null); S.hStart = store.get("hStart_" + H.KEY, H.START);
      if (!H.roomAt(S.hStart.x, S.hStart.y)) S.hStart = Object.assign({}, H.START);
      S.nav = new H.Navigator(); S.logShown = -1; setPlaying(false); buildChips(); buildHouse(); restart();
      if (S.view === "3d") three.setMode("3d");
      S.vc = null; setZoom(1);
      toast(`Đã chuyển sang ${H.MAPS[H.KEY].name}. Thử lệnh: “${{ nha3: "đi tới tủ lạnh", nha5: "vào phòng tắm", kho: "tới kệ B2", toanha: "tới hộp sơ cứu", benhvien: "tới giường 104", doanhtrai: "tìm tủ lạnh" }[H.KEY]}”.`);
    };
    const fillDel = () => {                              // danh sách đồ vật theo phòng; bỏ tích = đồ bị lấy khỏi nhà
      const rm = id => !!(S.layout && S.layout[id] && S.layout[id].removed); let n = 0;
      $("hsDelList").innerHTML = Object.entries(H.ROOMS).map(([rk, R]) => { const F = H.FURNITURE.filter(f => f.room === rk && f.approach && f.label); if (!F.length) return "";
        return `<div class="dr">${esc(R.name)}</div>` + F.map(f => { const off = rm(f.id); if (off) n++; return `<label class="${off ? "off" : ""}"><input type="checkbox" data-del="${f.id}" ${off ? "" : "checked"}> ${ICON[f.id] || "📦"} ${esc(f.label)}</label>`; }).join(""); }).join("");
      $("hsDelCount").textContent = n ? `(đã lấy ${n} món)` : "";
    };
    S.fillDel = fillDel; fillDel();
    const setRemoved = (id, off) => { const L = Object.assign({}, S.layout || {}); if (off) L[id] = { removed: true }; else if (L[id] && L[id].removed) delete L[id];
      S.layout = Object.keys(L).length ? L : null; store.set("layout_" + H.KEY, S.layout); const play = S.playing; buildHouse(); restart(true); if (play) setPlaying(true); fillDel(); };
    $("hsDelList").addEventListener("change", e => { const c = e.target.closest("input[data-del]"); if (!c) return; const f = H.FURNITURE.find(x => x.id === c.dataset.del);
      setRemoved(f.id, !c.checked); toast(c.checked ? `Đã trả ${f.label} về chỗ cũ.` : `Đã lấy ${f.label} khỏi nhà. Robot vẫn nhớ nó ở ${H.ROOMS[f.room].name.toLowerCase()} – ra lệnh “tới ${f.label.toLowerCase()}” để xem robot xử lý.`); });
    $("hsDelAll").onclick = () => { const L = Object.assign({}, S.layout || {}); for (const k of Object.keys(L)) if (L[k].removed) delete L[k]; S.layout = Object.keys(L).length ? L : null; store.set("layout_" + H.KEY, S.layout); buildHouse(); restart(true); fillDel(); toast("Đã trả lại mọi đồ vật."); };
    
    const faultUI = () => { const on = $("hsFaultOn").checked; $("swPanel").classList.toggle("fx", on);
      $("swNote").textContent = on ? "Bấm 💥 📵 🔧 cạnh tên robot để can thiệp nhanh, hoặc “⚠ Gây sự cố” để chọn robot, loại sự cố và thời điểm." : "Chế độ thử sự cố đang tắt – bật trong tab 🏠 Kịch bản nếu muốn gây sự cố.";
      if (!on && S.sw && S.sw.chaosQ) { S.sw.chaosQ = null; toast("Đã hủy các sự cố đang hẹn."); } };
    $("hsFaultOn").checked = store.get("faultOn", false); $("hsFaultOn").onchange = () => { store.set("faultOn", $("hsFaultOn").checked); faultUI(); }; faultUI();
    $("hsOffTake").checked = store.get("offTake", false); $("hsOffTake").onchange = () => { store.set("offTake", $("hsOffTake").checked); if (S.sw) S.sw.offlineTakeover = $("hsOffTake").checked; };
    $("hsNetLbl").checked = S.netLbl = store.get("netLbl", false); $("hsNetLbl").onchange = () => { S.netLbl = $("hsNetLbl").checked; store.set("netLbl", S.netLbl); };
    $("swFold").onclick = () => { const p = $("swPanel"); p.classList.toggle("fold"); $("swFold").textContent = p.classList.contains("fold") ? "+" : "–"; };
    const kindName = { fail: "💥 hỏng", radio: "📵 cắt sóng", stuck: "🪤 kẹt", any: "🎲 lỗi bất kỳ", fix: "🔧 sửa" };
    const fillPick = () => { if (!S.sw) return; const on = new Set([...$("swPick").querySelectorAll("input:checked")].map(x => +x.value));   // giữ lựa chọn khi cập nhật trạng thái
      $("swPick").innerHTML = S.sw.robots.map(r => { const st = r.failed ? "💥" : r.radioDead ? "📵" : r.stuck ? "🪤" : "✅";
        return `<label class="${r.failed ? "dead" : ""}" style="border-color:${r.color}"><input type="checkbox" value="${r.i}" ${on.has(r.i) ? "checked" : ""}> <b style="color:${r.color}">${r.name}</b> ${st}</label>`; }).join(""); fillQueue(); };
    const fillQueue = () => { const q = (S.sw && S.sw.chaosQ) || []; $("swQueue").innerHTML = q.length ? "Đã hẹn: " + q.map(c => `${c.secret ? "? (bí mật)" : S.sw.robots[c.k].name + " " + kindName[c.kind] + " sau " + Math.max(0, Math.round(c.t - S.sw.t)) + " s"} <button data-unq="${c.id}" aria-label="Hủy">✕</button>`).join(" · ") : ""; };
    S.fillPick = fillPick;
    $("swFault").onclick = () => { const f = $("swForm"); f.hidden = !f.hidden; $("swFault").setAttribute("aria-expanded", !f.hidden); $("swPanel").classList.remove("fold"); if (!f.hidden) fillPick(); };
    $("swClose").onclick = () => { $("swForm").hidden = true; $("swFault").setAttribute("aria-expanded", "false"); };
    $("swQueue").addEventListener("click", e => { const b = e.target.closest("button[data-unq]"); if (b && S.sw) { S.sw.unschedule(+b.dataset.unq); fillQueue(); } });
    $("swApply").onclick = () => { if (!S.sw) return; let ids = [...$("swPick").querySelectorAll("input:checked")].map(x => +x.value);
      const nr = +$("swRand").value, kind = $("swKind").value, when = $("swWhen").value;
      if (nr) { const pool = S.sw.robots.filter(r => kind === "fix" ? (r.failed || r.radioDead || r.stuck) : !r.failed).map(r => r.i).sort(() => Math.random() - 0.5); ids = [...new Set(ids.concat(pool.slice(0, nr)))]; }
      if (!ids.length) { toast("Chọn ít nhất 1 robot, hoặc chọn “robot ngẫu nhiên”."); return; }
      S.sw.schedule(ids, kind, when); setPlaying(true); S.swHtml = ""; S.swRows = ""; updateHouse(true); fillPick();
      toast(`${kindName[kind]}: ${when === "0" ? ids.map(k => S.sw.robots[k].name).join(", ") + " ngay bây giờ" : nr && when[0] === "r" ? "đã hẹn bí mật" : "đã hẹn"}.`); };
    $("hsGuardMode").value = store.get("guardMode", "adapt"); $("hsGuardMode").onchange = () => store.set("guardMode", $("hsGuardMode").value);
    $("hsBatOn").checked = store.get("batOn", true); $("hsBatOn").onchange = () => { store.set("batOn", $("hsBatOn").checked); render(); };
    $("hsBatMul").value = store.get("batMul", "3"); $("hsBatMul").onchange = () => store.set("batMul", $("hsBatMul").value);
    $("hsBatVal").oninput = () => { $("hsBatValT").textContent = $("hsBatVal").value + " %"; };
    $("hsBatSet").onclick = () => { if (!S.sw) return; const v = +$("hsBatVal").value, w = $("hsBatWho").value;
      if (!$("hsBatOn").checked) { $("hsBatOn").checked = true; store.set("batOn", true); }
      S.sw.batOn = true; (w === "all" ? S.sw.robots : [S.sw.robots[+w]]).forEach(r => { S.sw.setBat(r.i, v); S.sw.say(`🔧 Đặt pin ${r.name} = ${v} %.`); });
      setPlaying(true); updateHouse(true); toast(`Đã đặt pin ${w === "all" ? "cả bầy" : S.sw.robots[+w].name} = ${v} %. Xem robot phản ứng trên sân.`); };
    $("hsRecall").checked = store.get("recall", true); $("hsRecall").onchange = () => store.set("recall", $("hsRecall").checked);
    $("hsLimit").value = String(store.get("limit", 300)); $("hsLimit").onchange = () => store.set("limit", +$("hsLimit").value);
    $("hsVmax").value = String(S.cfg.v_max || 0.3);
    $("hsVmax").onchange = () => { const v = +$("hsVmax").value; S.cfg.v_max = v; S.cfg.wheel_v_max = Math.max(0.4, v * 1.35); store.set("cfg", S.cfg);
      for (const sm of [sim].concat(S.extra.map(r => r.sim))) Object.assign(sm.cfg, { v_max: v, wheel_v_max: S.cfg.wheel_v_max }); toast(`Tốc độ xe tối đa ${String(v).replace(".", ",")} m/s cho cả bầy (bộ não huấn luyện ở 0,3 m/s; nhanh hơn dễ va hơn).`); };
    $("hsRestore").onclick = () => { S.layout = null; store.set("layout_" + H.KEY, null); setPlaying(false); buildHouse(); restart(true); toast("Đồ đạc đã về chỗ cũ."); };
    $("hsForget").onclick = () => { S.nav.forget(); updateHouse(true); };
    setupMic();
    // sân
    $("btnUpload").onclick = () => $("fileBrain").click();
    $("fileBrain").onchange = e => { if (e.target.files[0]) uploadBrain(e.target.files[0]); e.target.value = ""; };
    $("btnBench").onclick = () => runBench([S.controllerId === "manual" ? Object.keys(S.brains)[0] : S.controllerId]);
    $("btnCompare").onclick = () => runBench(Object.keys(S.brains));
    $("btnBenchCsv").onclick = () => showData("Kết quả chấm điểm (CSV)", S.lastBench || "", false);
    $("btnResetStats").onclick = () => { S.stats = { ep: 0, dich: 0, vacham: 0, hetgio: 0 }; updateStats(); };
    document.querySelectorAll("#tools button").forEach(b => b.onclick = () => {
      S.tool = b.dataset.tool; document.querySelectorAll("#tools button").forEach(x => x.classList.toggle("on", x === b));
    });
    $("btnClear").onclick = () => { scenario.obstacles = []; scenario.custom = true; restart(); };
    $("btnSaveMap").onclick = () => { store.set("map", scenario); $("mapInfo").textContent = "Đã lưu bản đồ trong trình duyệt này."; };
    $("btnLoadMap").onclick = () => { const m = store.get("map", null); if (m && !m.house) { scenario = m; S.level = m.level; $("selLevel").value = m.level; restart(); } else $("mapInfo").textContent = "Chưa có bản đồ đã lưu."; };
    $("btnExportMap").onclick = () => showData("Bản đồ (JSON)", JSON.stringify(scenario, null, 1), false);
    $("btnImportMap").onclick = () => showData("Dán bản đồ JSON", "", true, txt => {
      const m = JSON.parse(txt); if (!m.obstacles || !m.start || !m.goal) throw new Error("thiếu obstacles/start/goal");
      scenario = m; S.level = m.level || 3; $("selLevel").value = S.level; restart();
    });
    $("zIn").onclick = () => setZoom(S.zoom * 1.6, true); $("zOut").onclick = () => setZoom(S.zoom / 1.6);
    $("zFol").innerHTML = Ico.svg("target"); 
    $("zFol").onclick = () => { S.follow = !S.follow; $("zFol").classList.toggle("on", S.follow); render(); }; $("zFol").classList.toggle("on", S.follow);
    c2d.addEventListener("dblclick", () => { if (isHouse()) setZoom(1); });
    c2d.addEventListener("wheel", e => { if (!isHouse()) return; e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.25 : 0.8), true); }, { passive: false });
    const pts = new Map(); let pd0 = 0, z0 = 1, drag = null;
    c2d.addEventListener("pointerdown", e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pd0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = S.zoom; }
      else if (S.zoom > 1.01 && isHouse() && e.shiftKey) drag = [e.clientX, e.clientY]; });
    c2d.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pd0) { const [a, b] = [...pts.values()]; setZoom(z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pd0, true); }
      else if (drag && S.vc) { S.follow = false; $("zFol").classList.remove("on"); S.vc.x -= (e.clientX - drag[0]) * DPR / VT.s; S.vc.y += (e.clientY - drag[1]) * DPR / VT.s; drag = [e.clientX, e.clientY]; render(); } });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) c2d.addEventListener(ev, e => { pts.delete(e.pointerId); if (pts.size < 2) pd0 = 0; drag = null; });
    c2d.addEventListener("pointerdown", e => {
      if (S.tool === "none") return;
      const r = c2d.getBoundingClientRect();
      const [x, y] = toWorld((e.clientX - r.left) * DPR, (e.clientY - r.top) * DPR);
      applyTool(x, y);
    });
    $("btnCfgApply").onclick = () => {
      const cfg = Object.assign({}, S.cfg);
      for (const [k] of CFG_FIELDS) { const v = parseFloat($("cf_" + k).value); if (Number.isFinite(v) && v > 0) cfg[k] = v; }
      applyCfg(cfg);
    };
    $("btnCfgDefault").onclick = () => applyCfg(Object.assign({}, C.DEFAULT_CFG));
    $("btnCfgExport").onclick = () => showData("Hồ sơ robot (JSON)", JSON.stringify(S.cfg, null, 1), false);
    const SAMPLE = `// obs: 12 số (xem mục 2). Trả về [tiến, quay] trong khoảng -1…1
// Ví dụ: bám đích + né khi siêu âm thấy vật gần
function (obs) {
  const sonar = obs[0], seen = obs[3], objAngle = obs[1];
  const sinG = obs[5], cosG = obs[6];
  let turn = Math.atan2(sinG, cosG) * 1.5;      // quay về phía đích
  let fwd = cosG > 0.3 ? 0.8 : 0.1;
  if (sonar < 0.3) { fwd = 0.1; turn = 1; }     // vật gần: chậm lại, rẽ trái
  else if (seen && obs[2] < 0.25) turn += objAngle > 0 ? -0.8 : 0.8;
  return [fwd, Math.max(-1, Math.min(1, turn))];
}`;
    $("codeBox").value = store.get("code", SAMPLE);
    $("btnCodeSample").onclick = () => { $("codeBox").value = SAMPLE; };
    $("btnCodeApply").onclick = () => {
      try {
        const fn = new Function("return (" + $("codeBox").value + ")")();
        if (typeof fn !== "function") throw new Error("Đoạn mã phải là một hàm");
        S.customFn = fn; store.set("code", $("codeBox").value); $("codeErr").textContent = "Đã nạp. Đang dùng “Tự viết (JavaScript)”.";
        $("selBrain").value = "custom"; onController(); restart();
      } catch (e) { $("codeErr").textContent = "Không chạy được đoạn mã: " + e.message + " (một số trình duyệt chặn chạy mã tự viết trong trang này)."; }
    };
    $("btnTraj").onclick = () => {
      const rows = ["buoc,x_m,y_m"].concat(sim.trail.map(([x, y], i) => `${i},${x.toFixed(4)},${y.toFixed(4)}`));
      showData("Quỹ đạo lượt này (CSV)", rows.join("\n"), false);
    };
    const keyMap = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
    window.addEventListener("keydown", e => {
      if (S.controllerId !== "manual" || !keyMap[e.code] || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
      S.keys[keyMap[e.code]] = 1; e.preventDefault(); if (!S.playing) setPlaying(true);
    });
    window.addEventListener("keyup", e => { if (keyMap[e.code]) S.keys[keyMap[e.code]] = 0; });
    document.querySelectorAll("#joy button").forEach(b => {
      const k = b.dataset.k;
      const on = e => { e.preventDefault(); if (k === "stop") { S.keys = { up: 0, down: 0, left: 0, right: 0 }; return; } S.keys[k] = 1; if (!S.playing) setPlaying(true); };
      const off = () => { if (k !== "stop") S.keys[k] = 0; };
      b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointerleave", off);
    });
    const ro = new ResizeObserver(() => { resize2d(); three.size(); render(); });
    ro.observe($("stage"));
  }

  // ======================================================== API MỞ RỘNG
  window.RobotLab = {
    core: C, house: H, get sim() { return sim; }, get scenario() { return scenario; }, get nav() { return S.nav; }, get swarm() { return S.sw; }, get locs() { return S.locs; },
    command: t => sendCommand(t),
    setController(fn) { S.customFn = fn; $("selBrain").value = "custom"; onController(); },
    loadScenario(obj) { scenario = obj; S.level = obj.level || S.level; restart(); },
    loadBrain(json) { const id = "api_" + Date.now(); S.brains[id] = new C.MLPBrain(json); S.controllerId = id; fillBrainSelect(); return id; },
    registerRobot(profile) { S.robots[profile.name] = profile; applyCfg(Object.assign({}, C.DEFAULT_CFG, profile)); $("projName").textContent = profile.name; },
    benchmark: (lv, n) => C.benchmark(S.unstuck ? C.makeUnstuck(o => controller(o), S.cfg) : controller, lv, n, 50000, S.cfg),
    get unstuck() { return S.us; },
  };

  // ------------------------------------------------------------ khởi động
  buildObsList(); buildCfgForm(); bind(); resize2d();
  $("inSeed").value = S.seed;
  setMode(S.mode);
  updateHouse(true);
  loadBuiltins();
  requestAnimationFrame(loop);
}
