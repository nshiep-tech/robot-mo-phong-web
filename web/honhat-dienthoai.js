/* honhat-dienthoai.js – mô phỏng ỨNG DỤNG ĐIỆN THOẠI (iPhone 12, 390×844 điểm) nối Wi-Fi tới trạm.
   Điện thoại KHÔNG đọc thẳng trạng thái mô phỏng: nó chỉ biết những gì đã nhận qua "gói tin" Wi-Fi giả lập
   (có độ trễ, mất gói), nên thấy đúng độ trễ/độ cũ của bản đồ như ngoài đời.
   Kênh: trạm (Pi) phát Wi-Fi riêng → điện thoại mở trang web của trạm → WebSocket:
     • gói VỊ TRÍ  5 Hz : x, y, hướng, pin, trạng thái mỗi xe (~20 B/xe)
     • gói LIDAR   2 Hz : 12 cung khoảng cách mỗi xe (24 B/xe)
     • gói BẢN ĐỒ  1 Hz : chỉ các ô THAY ĐỔI so với bản điện thoại đã có (4 B/ô). Mất gói thì lần sau gửi bù → tự lành. */
(function (root) {
  "use strict";
  const SO = x => (+x).toFixed(1).replace(".", ",");
  class DienThoai {
    constructor(el, api) {
      this.el = el; this.api = api; this.tab = "map"; this.che = "chung"; this.xeLid = 0; this.lsQuet = []; this.lop = { tia: true, duong: true }; this.mat = 0; this.chuKy = 1;
      this.reset(); this.dung(); this.raf = 0;
    }
    get hn() { return this.api.hn(); }
    reset() { this.ban = null; this.hang = []; this.tm = null; this.lid = null; this.tGui = { p: -9, l: -9, b: -9 }; this.dem = { goi: 0, mat: 0, byte: 0, t0: null, ls: [] }; this.tBan = null; this.view = null; this.chonXe = null; this.canhBao = []; this.hnId = null; }
    /* ---------------- phía TRẠM: đóng gói và "phát" ---------------- */
    gui(loai, du, bytes, tNow) {
      this.dem.goi++; this.dem.byte += bytes; this.dem.ls.push({ t: tNow, b: bytes });
      if (Math.random() < this.mat) { this.dem.mat++; return; }
      this.hang.push({ den: tNow + 0.02 + Math.random() * 0.06, loai, du });        // Wi-Fi trong nhà: 20–80 ms
    }
    tick() {
      const hn = this.hn; if (!hn) return; const t = hn.t;
      if (this.hnId !== hn) { this.reset(); this.hnId = hn; }
      if (this.dem.t0 == null) this.dem.t0 = t;
      if (t - this.tGui.p >= 0.2) { this.tGui.p = t;
        this.gui("p", { t, xe: hn.xe.map(c => ({ i: c.i, ten: c.ten, mau: c.mau, x: c.x, y: c.y, yaw: c.yaw, pin: c.pin ?? 100, ok: c.buocMang != null, s: root.ManHinh ? root.ManHinh.trangThai(hn, c) : { chinh: c.trangThai }, path: c.path ? c.path.slice(c.k || 0, (c.k || 0) + 30).map(q => [q.x, q.y]) : null, loi: Object.keys(c.loi || {}) })),
          kp: hn.kp ? { pct: hn.kp.pct, xong: hn.kp.xong, tXong: hn.kp.tXong } : null, nv: hn.nhiemVu ? { loai: hn.nhiemVu.loai, t0: hn.nhiemVu.t0, tXong: hn.nhiemVu.tXong } : null,
          an: hn.anNinh ? { ai: hn.anNinh.ai } : null, dock: hn.dock ? [hn.dock.x, hn.dock.y] : null }, 16 + 20 * hn.xe.length, t); }
      if (t - this.tGui.l >= (this.che === "lidar" ? 0.2 : 0.5)) { this.tGui.l = t; this.gui("l", { t, xe: hn.xe.map(c => ({ x: c.x, y: c.y, yaw: c.yaw, lid: c.loi && (c.loi.lidar || c.loi.pitreo) ? null : Array.from(c.lid || []), tia: c.loi && (c.loi.lidar || c.loi.pitreo) || !c.tia ? null : Array.from(c.tia) })) }, 8 + 152 * hn.xe.length, t); }
      if (t - this.tGui.b >= this.chuKy) { this.tGui.b = t; const G = hn.grid, N = G.nx * G.ny;
        if (!this.ban || this.ban.length !== N) { this.ban = new Uint8Array(N); this.banTram = null; }
        let nguon = hn.kp && hn.chung ? hn.chung : null;
        if (!nguon) { if (!this.banLuu || this.banLuu.length !== N) { this.banLuu = new Uint8Array(N); const g2 = G; for (let j = 0; j < g2.ny; j++) for (let i = 0; i < g2.nx; i++) { const x = g2.x0 + (i + 0.5) * g2.cs, y = g2.y0 + (j + 0.5) * g2.cs; this.banLuu[j * g2.nx + i] = hn.obs.some(o => o.kind === "cyl" ? Math.hypot(x - o.x, y - o.y) < o.r : Math.abs(x - o.x) < o.hx && Math.abs(y - o.y) < o.hy) ? 2 : 1; } } nguon = this.banLuu; }
        const thay = []; for (let k = 0; k < N; k++) if (nguon[k] !== this.ban[k]) thay.push(k, nguon[k]);   // so với bản điện thoại đã xác nhận
        this.gui("b", { thay, luu: nguon === this.banLuu, t }, 12 + 2 * thay.length, t); }   // không đổi vẫn gửi gói 12 B (số phiên bản) để ĐT biết bản đồ còn mới
      // phía ĐIỆN THOẠI: nhận gói đã tới
      const con = []; for (const g of this.hang) { if (g.den > t) { con.push(g); continue; }
        if (g.loai === "p") { this.tm = g.du; this.tmDen = t; } else if (g.loai === "l") { this.lid = g.du; this.lsQuet.push(g.du); if (this.lsQuet.length > 10) this.lsQuet.shift(); }
        else { const a = g.du.thay; for (let q = 0; q < a.length; q += 2) this.ban[a[q]] = a[q + 1]; this.tBan = g.du.t; this.banLuuCo = g.du.luu; } }
      this.hang = con; this.dem.ls = this.dem.ls.filter(q => q.t > t - 5);
    }
    /* ---------------- giao diện cảm ứng ---------------- */
    dung() {
      this.el.innerHTML = `<div class="dt-man">
        <div class="dt-tai"><span id="dtGio">9:41</span><span class="dt-nho">📶 Wi-Fi: <b>TRAM-BAYROBOT</b></span><span id="dtPin">🔋</span></div>
        <div class="dt-dau"><b>🏠 Trạm robot bầy</b><span id="dtTre" class="dt-nho"></span></div>
        <div class="dt-than">
          <div data-tab="map" class="dt-trang"><div class="dt-khung"><canvas class="dt-cv"></canvas>
            <div class="dt-tren"><div class="dt-seg"><button data-che="chung" class="on">🗺 Bản đồ chung</button><button data-che="lidar">📡 Góc nhìn lidar</button></div>
              <div class="dt-xelid" hidden></div><span id="dtTien" class="dt-chip"></span><span id="dtCu" class="dt-chip"></span></div>
            <div class="dt-lop"><button data-lop="tia" class="on">Tia lidar</button><button data-lop="duong" class="on">Đường đi</button><button data-nut="fit">⤢</button></div>
            <div class="dt-nutto"><button data-nut="ve" class="dt-chinh">🗺 Vẽ bản đồ</button><button data-nut="tram">🏠 Về trạm</button><button data-nut="dung" class="dt-do">⏹</button></div>
            <div class="dt-sheet" hidden></div>
            <div class="dt-goiy">1 ngón: kéo · 2 ngón: phóng to · chạm xe: chi tiết · giữ 0,6 s: gửi xe tới đó</div></div></div>
          <div data-tab="bay" class="dt-trang" hidden></div>
          <div data-tab="cb" class="dt-trang" hidden></div>
          <div data-tab="wifi" class="dt-trang" hidden></div>
        </div>
        <nav class="dt-tab"><button data-t="map" class="on">🗺<small>Bản đồ</small></button><button data-t="bay">🤖<small>Bầy</small></button><button data-t="cb">⚠<small>Cảnh báo</small><i id="dtSoCb" hidden></i></button><button data-t="wifi">📡<small>Kết nối</small></button></nav></div>`;
      const $ = s => this.el.querySelector(s); this.cv = $(".dt-cv");
      this.el.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.el.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b)); this.el.querySelectorAll(".dt-trang").forEach(p => p.hidden = p.dataset.tab !== this.tab); this.veTrang(true); });
      this.el.querySelectorAll("[data-lop]").forEach(b => b.onclick = () => { this.lop[b.dataset.lop] = !this.lop[b.dataset.lop]; b.classList.toggle("on", this.lop[b.dataset.lop]); });
      this.el.addEventListener("click", e => { const b = e.target.closest("[data-nut]"); if (b) this.nut(b.dataset.nut, b.dataset.i);
        const c = e.target.closest("[data-che]"); if (c) { this.che = c.dataset.che; this.el.querySelectorAll("[data-che]").forEach(x => x.classList.toggle("on", x === c)); this.el.querySelector(".dt-xelid").hidden = this.che !== "lidar"; this.el.querySelector(".dt-lop").hidden = this.che === "lidar"; this.sheet(null); }
        const x = e.target.closest("[data-xl]"); if (x) { this.xeLid = +x.dataset.xl; } });
      this.cham();
    }
    nut(k, i) {
      const hn = this.hn, api = this.api; i = i != null ? +i : null;
      const ok = c => c && this.tm && this.tm.xe[c.i] && this.tm.xe[c.i].ok;
      if (k === "ve") { if (hn.kp && !hn.kp.xong) return; api.goi(() => hn.kpBatDau({ song: true }), "📱 Vẽ bản đồ"); this.ban = null; this.toast("Đã gửi lệnh vẽ bản đồ – bản đồ cũ được xoá, vẽ lại từ đầu"); }
      else if (k === "tram") { api.goi(() => hn.lenh("tram"), "📱 Về trạm"); this.toast("Cả bầy về trạm"); }
      else if (k === "dung") { api.goi(() => hn.lenhChu("dừng lại"), "📱 DỪNG"); this.toast("🛑 Cả bầy dừng tại chỗ"); }
      else if (k === "fit") this.view = null;
      else if (k === "dong") this.sheet(null);
      else if (k === "xeTram") { const c = hn.xe[i]; api.goi(() => hn.lenhChu(c.ten + " về trạm"), "📱 " + c.ten + " về trạm"); this.sheet(null); this.toast(c.ten + " về trạm"); }
      else if (k === "xeDung") { const c = hn.xe[i]; c.path = null; c.trangThai = "dừng"; this.sheet(null); this.toast(c.ten + " dừng"); }
      else if (k === "toi") { const c = hn.xe[i], p = this.diemGiu; if (!ok(c)) return this.toast("⚠ " + c.ten + " không nhận được lệnh (mất sóng)"); api.goi(() => hn.lenh("diem", { i, p }), `📱 ${c.ten} tới (${SO(p.x)}; ${SO(p.y)})`); this.sheet(null); this.toast(`${c.ten} đang tới điểm đã chọn`); }
    }
    toast(s) { let t = this.el.querySelector(".dt-toast"); if (!t) { t = document.createElement("div"); t.className = "dt-toast"; this.el.querySelector(".dt-man").appendChild(t); } t.textContent = s; t.classList.add("on"); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove("on"), 2200); }
    sheet(html) { const s = this.el.querySelector(".dt-sheet"); if (!html) { s.hidden = true; this.chonXe = null; return; } s.innerHTML = `<div class="dt-keo"></div>${html}`; s.hidden = false; }
    /* cảm ứng: pointer events cho cả chuột và ngón tay */
    cham() {
      const cv = this.cv, P = new Map(); let g0 = null, giu = null;
      cv.style.touchAction = "none";
      const toaDo = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, toaDo(e)); const v = this.view; g0 = { pts: [...P.values()].map(p => ({ ...p })), v: v && { ...v }, t: performance.now(), keo: false };
        clearTimeout(giu); if (P.size === 1) { const p = toaDo(e); giu = setTimeout(() => { if (!g0 || g0.keo) return; this.giuLau(p); g0 = null; }, 600); } });
      cv.addEventListener("pointermove", e => { if (!P.has(e.pointerId) || !g0 || !this.view) return; P.set(e.pointerId, toaDo(e)); const a = [...P.values()], v = g0.v;
        if (a.length === 1 && g0.pts.length === 1) { const dx = a[0].x - g0.pts[0].x, dy = a[0].y - g0.pts[0].y; if (Math.hypot(dx, dy) > 6) g0.keo = true; this.view.ox = v.ox + dx; this.view.oy = v.oy + dy; }
        else if (a.length >= 2 && g0.pts.length >= 2) { g0.keo = true; const d0 = Math.hypot(g0.pts[0].x - g0.pts[1].x, g0.pts[0].y - g0.pts[1].y) || 1, d1 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), k = Math.max(0.3, Math.min(8, d1 / d0));
          const cx0 = (g0.pts[0].x + g0.pts[1].x) / 2, cy0 = (g0.pts[0].y + g0.pts[1].y) / 2, cx1 = (a[0].x + a[1].x) / 2, cy1 = (a[0].y + a[1].y) / 2;
          this.view.s = v.s * k; this.view.ox = cx1 - (cx0 - v.ox) * k; this.view.oy = cy1 - (cy0 - v.oy) * k; } });
      const len = e => { if (!P.has(e.pointerId)) return; const p = P.get(e.pointerId); P.delete(e.pointerId); clearTimeout(giu);
        if (g0 && !g0.keo && P.size === 0 && performance.now() - g0.t < 500) this.chamVao(p); if (P.size === 0) g0 = null; else g0 = { pts: [...P.values()].map(q => ({ ...q })), v: { ...this.view }, t: 0, keo: true }; };
      cv.addEventListener("pointerup", len); cv.addEventListener("pointercancel", len);
      cv.addEventListener("wheel", e => { if (!this.view) return; e.preventDefault(); const p = toaDo(e), k = e.deltaY < 0 ? 1.15 : 1 / 1.15; this.view.ox = p.x - (p.x - this.view.ox) * k; this.view.oy = p.y - (p.y - this.view.oy) * k; this.view.s *= k; }, { passive: false });
    }
    m2p(x, y) { const v = this.view; return { x: v.ox + v.s * x, y: v.oy - v.s * y }; }
    p2m(p) { const v = this.view; return { x: (p.x - v.ox) / v.s, y: (v.oy - p.y) / v.s }; }
    chamVao(p) { if (!this.tm) return; let best = null; for (const c of this.tm.xe) { const q = this.m2p(c.x, c.y), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 26 && (!best || d < best.d)) best = { c, d }; }
      if (best) { this.chonXe = best.c.i; this.veSheetXe(); } else this.sheet(null); }
    veSheetXe() { const c = this.tm && this.tm.xe[this.chonXe]; if (!c) return; const hn = this.hn;
      this.sheet(`<div class="dt-sh"><b style="color:${c.mau}">${c.ten}</b> <span>${c.s.chinh}</span></div><div class="dt-nho">${c.s.phu || ""}</div>
        <div class="dt-nho">🔋 ${hn.pinOn ? Math.round(c.pin) + " %" : "–"} · ${c.ok ? "📶 có sóng" : "✖ mất sóng"} · (${SO(c.x)}; ${SO(c.y)}) m</div>
        <div class="dt-hang"><button data-nut="xeTram" data-i="${c.i}">🏠 Về trạm</button><button data-nut="xeDung" data-i="${c.i}">⏹ Dừng</button><button data-nut="dong">Đóng</button></div>`); }
    giuLau(p) { if (!this.tm || !this.view) return; const m = this.p2m(p); this.diemGiu = m; if (navigator.vibrate) navigator.vibrate(30);
      this.sheet(`<div class="dt-sh"><b>📍 Gửi xe tới điểm này</b><span>(${SO(m.x)}; ${SO(m.y)}) m</span></div><div class="dt-hang">${this.tm.xe.map(c => `<button data-nut="toi" data-i="${c.i}" style="border-color:${c.mau};color:${c.mau}" ${c.ok && !c.loi.length ? "" : "disabled"}>${c.ten}</button>`).join("")}<button data-nut="dong">Hủy</button></div>`); }
    /* ---------------- vẽ ---------------- */
    ve() {
      const hn = this.hn; if (!hn) return; this.tick(); const t = hn.t, tm = this.tm;
      const dongHo = new Date(); this.el.querySelector("#dtGio").textContent = dongHo.getHours() + ":" + String(dongHo.getMinutes()).padStart(2, "0");
      const ls = this.dem.ls, kbs = ls.reduce((a, q) => a + q.b, 0) / 5 / 1024;
      this.el.querySelector("#dtTre").innerHTML = tm ? `trễ ${Math.round(1000 * Math.max(0, t - tm.t))} ms · ${kbs.toFixed(1).replace(".", ",")} KB/s` : "đang kết nối…";
      const cb = this.dsCanhBao(); const so = this.el.querySelector("#dtSoCb"); so.hidden = !cb.length; so.textContent = cb.length;
      if (this.tab === "map") this.veMap(); else if (!this.tVeTrang || performance.now() - this.tVeTrang > 500) this.veTrang();
    }
    anhBan() { const hn = this.hn, G = hn.grid; if (!this.ban) return null; if (!this.fc) this.fc = document.createElement("canvas"); const fc = this.fc; fc.width = G.nx; fc.height = G.ny; const fx = fc.getContext("2d"), im = fx.createImageData(G.nx, G.ny), D = im.data;
      for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const v = this.ban[j * G.nx + i], o = ((G.ny - 1 - j) * G.nx + i) * 4;
        const col = v === 2 ? [11, 37, 69] : v === 1 ? [255, 255, 255] : [224, 228, 235]; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255; }
      fx.putImageData(im, 0, 0); return fc; }
    veLidar(g, W, H, dpr) {
      const hn = this.hn, tm = this.tm, L = this.lid, i = this.xeLid, G = hn.grid;
      const chip = this.el.querySelector(".dt-xelid"); if (tm && chip.childElementCount !== tm.xe.length || chip.dataset.sel != i) { chip.dataset.sel = i; chip.innerHTML = tm ? tm.xe.map(c => `<button data-xl="${c.i}" class="${c.i === i ? "on" : ""}" style="color:${c.mau}">${c.ten}</button>`).join("") : ""; }
      g.fillStyle = "#F4F6F9"; g.fillRect(0, 0, W, H); if (!L || !L.xe[i]) return;
      const c = L.xe[i], cx = W / 2, cy = 110 + (H - 220) / 2, k = Math.min(W - 20, H - 230) / 2 / 4.2, ps = Math.sin(c.yaw), pc = Math.cos(c.yaw);
      const sc = (X, Y) => { const dX = X - c.x, dY = Y - c.y; return { x: cx + k * (ps * dX - pc * dY), y: cy - k * (pc * dX + ps * dY) }; };
      // nền: bản đồ chung đã nhận, xoay theo xe (mờ)
      const fc = this.anhBan(); if (fc) { g.save(); g.globalAlpha = 0.45; const a = k * ps, b = -k * pc, cc = -k * pc, d = -k * ps;
        g.setTransform(dpr * a, dpr * b, dpr * cc, dpr * d, dpr * (cx - a * c.x - cc * c.y), dpr * (cy - b * c.x - d * c.y)); g.translate(G.x0, G.y0 + G.ny * G.cs); g.scale(G.cs, -G.cs); g.imageSmoothingEnabled = false; g.drawImage(fc, 0, 0); g.restore(); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
      // vòng tầm 1–4 m
      g.strokeStyle = "#C9D2E0"; g.fillStyle = "#7A8699"; g.font = "10px system-ui"; g.lineWidth = 1;
      for (let m = 1; m <= 4; m++) { g.beginPath(); g.arc(cx, cy, m * k, 0, 7); g.stroke(); g.fillText(m + " m", cx + 3, cy - m * k + 11); }
      g.beginPath(); g.moveTo(cx, cy - 4.1 * k); g.lineTo(cx, cy + 4.1 * k); g.moveTo(cx - 4.1 * k, cy); g.lineTo(cx + 4.1 * k, cy); g.stroke();
      // các lần quét cũ (mờ dần) – điểm đặt theo toạ độ thế giới lúc quét, vẽ lại trong khung xe hiện tại
      const tg = q => { if (!q.tia) return []; const P = [], ox = q.x + 0.035 * Math.cos(q.yaw), oy = q.y + 0.035 * Math.sin(q.yaw), n = q.tia.length;
        for (let r = 0; r < n; r++) { const d = q.tia[r]; if (d >= 3.99) continue; const s = Math.floor(r / 6), j = r % 6, a = q.yaw + s * Math.PI / 6 + (j - 2.5) * Math.PI / 36; P.push({ X: ox + d * Math.cos(a), Y: oy + d * Math.sin(a), d }); } return P; };
      this.lsQuet.forEach((S, n) => { const q = S.xe[i]; if (!q || S === L) return; g.fillStyle = `rgba(11,37,69,${0.06 + 0.05 * n})`; for (const P of tg(q)) { const p = sc(P.X, P.Y); g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); } });
      // lần quét mới nhất: vùng trống + điểm chạm
      const P = tg(c), o = sc(c.x + 0.035 * pc, c.y + 0.035 * ps);
      if (c.tia) { g.fillStyle = "rgba(31,95,214,.10)"; g.beginPath(); g.moveTo(o.x, o.y); const n = c.tia.length, ox = c.x + 0.035 * pc, oy = c.y + 0.035 * ps;
        for (let r = 0; r <= n; r++) { const rr = r % n, s = Math.floor(rr / 6), j = rr % 6, a = c.yaw + s * Math.PI / 6 + (j - 2.5) * Math.PI / 36, d = Math.min(c.tia[rr], 4); const p = sc(ox + d * Math.cos(a), oy + d * Math.sin(a)); g.lineTo(p.x, p.y); } g.fill(); }
      let gan = null; for (const Q of P) { const p = sc(Q.X, Q.Y); g.fillStyle = Q.d < 0.3 ? "#E3121B" : Q.d < 0.8 ? "#F08C00" : "#1F5FD6"; g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fill(); if (!gan || Q.d < gan.d) gan = Q; }
      // xe ở tâm, mũi hướng lên
      const me = tm && tm.xe[i]; g.fillStyle = me ? me.mau : "#555"; g.fillRect(cx - 0.088 * k, cy - 0.09 * k, 0.176 * k, 0.18 * k); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(cx, cy - 0.08 * k); g.lineTo(cx - 0.04 * k, cy); g.lineTo(cx + 0.04 * k, cy); g.fill();
      const tien = this.el.querySelector("#dtTien"), cu = this.el.querySelector("#dtCu");
      if (!c.tia) { tien.textContent = `⚠ ${me ? me.ten : ""} không có dữ liệu lidar (lidar hỏng / Pi treo)`; cu.textContent = ""; return; }
      const huong = gan ? (() => { const a = Math.atan2(gan.Y - c.y, gan.X - c.x) - c.yaw, b = ((a * 180 / Math.PI) % 360 + 540) % 360 - 180; return Math.abs(b) < 30 ? "phía trước" : Math.abs(b) > 150 ? "phía sau" : b > 0 ? "bên trái" : "bên phải"; })() : "";
      tien.textContent = `${me ? me.ten : ""} · ${c.tia.length} tia · ${P.length} điểm chạm`; cu.textContent = gan ? `gần nhất ${SO(gan.d)} m ${huong} · quét ${SO(Math.max(0, hn.t - L.t))} s trước` : "không vật cản trong 4 m";
    }
    veMap() {
      const cv = this.cv, hn = this.hn, tm = this.tm, r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (!r.width) return; if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      if (this.che === "lidar") { const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); this.veLidar(g, r.width, r.height, dpr); this.capNut(); return; }
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = "#F4F6F9"; g.fillRect(0, 0, r.width, r.height);
      const G = hn.grid, B = hn.bounds;
      if (!this.view) { const s = Math.min((r.width - 16) / (B.x1 - B.x0), (r.height - 190) / (B.y1 - B.y0)); this.view = { s, ox: (r.width - s * (B.x1 - B.x0)) / 2 - s * B.x0, oy: 100 + (r.height - 190 + s * (B.y1 - B.y0)) / 2 + s * B.y0 }; }
      const fc = this.anhBan(); if (fc) { const p = this.m2p(G.x0, G.y0 + G.ny * G.cs); g.imageSmoothingEnabled = false; g.drawImage(fc, p.x, p.y, this.view.s * G.nx * G.cs, this.view.s * G.ny * G.cs); }
      if (tm && tm.dock) { const p = this.m2p(tm.dock[0], tm.dock[1]); g.fillStyle = "#1A7F37"; g.fillRect(p.x - 7, p.y - 7, 14, 14); g.fillStyle = "#fff"; g.font = "10px system-ui"; g.fillText("⚡", p.x - 5, p.y + 4); }
      if (this.lop.tia && this.lid) for (const L of this.lid.xe) { if (!L.lid) continue; const ox = L.x + 0.035 * Math.cos(L.yaw), oy = L.y + 0.035 * Math.sin(L.yaw);
        g.fillStyle = "rgba(227,18,27,.10)"; g.strokeStyle = "rgba(227,18,27,.5)"; g.lineWidth = 1; g.beginPath(); let p = this.m2p(ox, oy); g.moveTo(p.x, p.y);
        for (let s = 0; s <= 12; s++) for (const h of [-0.5, 0.5]) { const a = L.yaw + (s % 12) * Math.PI / 6 + h * Math.PI / 6, d = Math.min(L.lid[s % 12], 4); p = this.m2p(ox + d * Math.cos(a), oy + d * Math.sin(a)); g.lineTo(p.x, p.y); }
        g.closePath(); g.fill(); g.stroke();
        if (L.tia) { g.fillStyle = "#E3121B"; for (let r = 0; r < L.tia.length; r++) { const d = L.tia[r]; if (d >= 3.99) continue; const s = Math.floor(r / 6), j = r % 6, a = L.yaw + s * Math.PI / 6 + (j - 2.5) * Math.PI / 36, q = this.m2p(ox + d * Math.cos(a), oy + d * Math.sin(a)); g.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); } } }
      if (tm) for (const c of tm.xe) {
        if (this.lop.duong && c.path && c.path.length) { g.strokeStyle = c.mau; g.setLineDash([4, 4]); g.lineWidth = 1.5; g.beginPath(); let p = this.m2p(c.x, c.y); g.moveTo(p.x, p.y); for (const q of c.path) { p = this.m2p(q[0], q[1]); g.lineTo(p.x, p.y); } g.stroke(); g.setLineDash([]); }
        const p = this.m2p(c.x, c.y), R = Math.max(7, this.view.s * 0.1);
        g.fillStyle = c.mau; g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.fill(); if (this.chonXe === c.i) { g.strokeStyle = "#E0A800"; g.lineWidth = 3; g.stroke(); }
        g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + R * Math.cos(c.yaw), p.y - R * Math.sin(c.yaw)); g.stroke();
        if (c.loi.length || !c.ok) { g.fillStyle = "#E3121B"; g.font = "bold 12px system-ui"; g.fillText(c.loi.length ? "⚠" : "✖", p.x + R, p.y - R); }
        g.fillStyle = "#0E1A2B"; g.font = "bold 11px system-ui"; g.fillText(c.ten, p.x + R + 2, p.y + R + 8); }
      const tien = this.el.querySelector("#dtTien"), cu = this.el.querySelector("#dtCu");
      if (tm && tm.kp) tien.textContent = tm.kp.xong ? `✔ Bản đồ xong: ${Math.round(tm.kp.pct)} %${tm.kp.tXong != null ? ` · ${Math.round(tm.kp.tXong)} s` : ""}` : `🗺 Đang vẽ: ${Math.round(tm.kp.pct)} % · ${Math.round(hn.t - (tm.nv ? tm.nv.t0 : 0))} s`;
      else tien.textContent = this.banLuuCo ? "🗂 Bản đồ đã lưu" : "…";
      cu.textContent = this.tBan != null ? `cập nhật ${SO(Math.max(0, hn.t - this.tBan))} s trước` : "";
      this.capNut();
    }
    capNut() { const tm = this.tm;
      const nv = this.el.querySelector("[data-nut=ve]"), dangVe = tm && tm.kp && !tm.kp.xong; nv.disabled = !!dangVe; nv.textContent = dangVe ? "⏳ Đang vẽ…" : "🗺 Vẽ bản đồ";
      if (this.chonXe != null && (!this.tVeSh || performance.now() - this.tVeSh > 500)) { this.tVeSh = performance.now(); this.veSheetXe(); }
    }
    dsCanhBao() { const tm = this.tm, A = []; if (!tm) return A; if (tm.an) A.push(`🚨 Người lạ – ${tm.an.ai} đang bám theo`);
      for (const c of tm.xe) { if (c.loi.length) A.push(`⚠ ${c.ten}: ${c.s.chinh.replace("⚠ ", "")}`); else if (!c.ok) A.push(`📡 ${c.ten} mất sóng với trạm`); else if (this.hn.pinOn && c.pin < 20) A.push(`🔋 ${c.ten} pin ${Math.round(c.pin)} %`); } return A; }
    veTrang() {
      this.tVeTrang = performance.now(); const tm = this.tm, hn = this.hn, P = this.el.querySelector(`[data-tab="${this.tab}"]`); if (!P || this.tab === "map") return;
      if (this.tab === "bay") P.innerHTML = !tm ? "" : tm.xe.map(c => `<div class="dt-the" style="border-left:5px solid ${c.mau}"><div class="dt-sh"><b>${c.ten}</b><span>${c.s.chinh}</span></div><div class="dt-nho">${c.s.phu || ""}</div><div class="dt-nho">🔋 ${hn.pinOn ? Math.round(c.pin) + " %" : "–"} · ${c.ok ? "📶 có sóng" : "✖ mất sóng"}</div></div>`).join("");
      else if (this.tab === "cb") { const A = this.dsCanhBao(); P.innerHTML = A.length ? A.map(s => `<div class="dt-the dt-canh">${s}</div>`).join("") : `<div class="dt-the">✔ Không có cảnh báo</div>`; }
      else if (this.tab === "wifi") { const d = this.dem, ls = d.ls, kbs = ls.reduce((a, q) => a + q.b, 0) / 5 / 1024;
        P.innerHTML = `<div class="dt-the"><b>Kết nối điện thoại ↔ trạm</b><div class="dt-nho">Trạm phát Wi-Fi riêng “TRAM-BAYROBOT”. Điện thoại mở trang web của trạm, nhận dữ liệu qua WebSocket. Không cần Internet.</div>
          <table class="dt-tb"><tr><td>Gói đã gửi</td><td>${d.goi}</td></tr><tr><td>Gói bị mất</td><td>${d.mat} (${d.goi ? (100 * d.mat / d.goi).toFixed(1).replace(".", ",") : 0} %)</td></tr><tr><td>Lưu lượng</td><td>${kbs.toFixed(2).replace(".", ",")} KB/s</td></tr><tr><td>Bản đồ trên ĐT cũ</td><td>${this.tBan != null ? SO(hn.t - this.tBan) + " s" : "–"}</td></tr></table></div>
          <div class="dt-the"><b>Giả lập sóng kém</b><div class="dt-hang">${[0, 0.2, 0.5].map(m => `<button data-mat="${m}" class="${this.mat === m ? "on" : ""}">Mất ${m * 100} %</button>`).join("")}</div>
          <b>Chu kỳ gửi bản đồ</b><div class="dt-hang">${[0.5, 1, 3].map(k => `<button data-ck="${k}" class="${this.chuKy === k ? "on" : ""}">${SO(k)} s</button>`).join("")}</div>
          <div class="dt-nho">Gói bản đồ chỉ chứa ô thay đổi so với bản điện thoại đã có → gói mất thì lần sau gửi bù, bản đồ tự lành.</div></div>`;
        P.querySelectorAll("[data-mat]").forEach(b => b.onclick = () => { this.mat = +b.dataset.mat; this.veTrang(); });
        P.querySelectorAll("[data-ck]").forEach(b => b.onclick = () => { this.chuKy = +b.dataset.ck; this.veTrang(); }); }
    }
  }
  DienThoai.CSS = `.dt-vo{position:fixed;z-index:60;right:16px;top:12px;width:390px;height:min(844px,calc(100vh - 24px));border-radius:46px;border:10px solid #D5DBE4;background:#fff;box-shadow:0 10px 40px rgba(11,37,69,.25);overflow:hidden}
  @media (max-width:520px){.dt-vo{inset:0;width:auto;height:100dvh;border:0;border-radius:0}}
  .dt-man{position:relative;height:100%;display:flex;flex-direction:column;font:14px system-ui,-apple-system,sans-serif;color:#0E1A2B}
  .dt-tai{display:flex;justify-content:space-between;align-items:center;padding:10px 22px 2px;font-weight:600;font-size:13px}.dt-nho{font-size:11.5px;color:#55627A;font-weight:400}
  .dt-dau{display:flex;justify-content:space-between;align-items:baseline;padding:4px 14px 6px;border-bottom:1px solid #EEF1F6}
  .dt-than{flex:1;position:relative;overflow:hidden}.dt-trang{position:absolute;inset:0;overflow:auto;padding:10px}.dt-trang[data-tab=map]{padding:0}
  .dt-khung{position:absolute;inset:0}.dt-cv{width:100%;height:100%;display:block}
  .dt-tren{position:absolute;top:8px;left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}.dt-tren>*{pointer-events:auto}
  .dt-lop[hidden],.dt-xelid[hidden]{display:none!important}
  .dt-seg{display:flex;width:100%;background:#E6E9EE;border-radius:12px;padding:3px}.dt-seg button{flex:1;border:0;background:none;border-radius:9px;min-height:36px;font-size:13px;font-weight:600;color:#55627A}.dt-seg button.on{background:#fff;color:#8B1A1A;box-shadow:0 1px 3px rgba(11,37,69,.15)}
  .dt-xelid{display:flex;gap:6px;width:100%}.dt-xelid button{flex:1;min-height:36px;border-radius:10px;background:#fff;border:1px solid #D5DBE4;font-weight:700}.dt-xelid button.on{border:2px solid currentColor;background:#F7F9FC}.dt-chip{background:rgba(255,255,255,.95);border:1px solid #D5DBE4;border-radius:14px;padding:4px 10px;font-size:12px}
  .dt-lop{position:absolute;top:96px;right:8px;display:flex;flex-direction:column;gap:4px}.dt-lop button{font-size:11px;padding:6px 8px;border-radius:10px;background:#fff;border:1px solid #D5DBE4;min-height:32px}.dt-lop button.on{background:#E8EEF8;border-color:#8B1A1A}
  .dt-nutto{position:absolute;left:8px;right:8px;bottom:30px;display:flex;gap:6px}.dt-nutto button{flex:1;min-height:48px;border-radius:14px;font-size:15px;font-weight:600;background:#fff;border:1px solid #CBD2DC}
  .dt-nutto .dt-chinh{flex:2;background:#8B1A1A;color:#fff;border-color:#8B1A1A}.dt-nutto .dt-chinh:disabled{background:#B9C1CD;border-color:#B9C1CD}.dt-nutto .dt-do{flex:0 0 56px;background:#E3121B;color:#fff;border-color:#B30E15}
  .dt-goiy{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:10.5px;color:#7A8699}
  .dt-sheet{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 -6px 24px rgba(11,37,69,.18);padding:8px 14px 18px;z-index:3}.dt-keo{width:40px;height:5px;border-radius:3px;background:#CBD2DC;margin:0 auto 8px}
  .dt-sh{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:4px}.dt-hang{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.dt-hang button{flex:1;min-height:44px;border-radius:12px;font-size:14px;background:#fff;border:1px solid #CBD2DC;font-weight:600}.dt-hang button.on{background:#E8EEF8;border-color:#8B1A1A}.dt-hang button:disabled{opacity:.4}
  .dt-tab{display:flex;border-top:1px solid #E3E8EF;padding-bottom:max(8px,env(safe-area-inset-bottom))}.dt-tab button{flex:1;background:none;border:0;font-size:20px;padding:6px 0;color:#7A8699;position:relative;min-height:52px}.dt-tab button small{display:block;font-size:10.5px}.dt-tab button.on{color:#8B1A1A}
  .dt-tab i{position:absolute;top:4px;left:55%;background:#E3121B;color:#fff;border-radius:9px;font-size:10px;font-style:normal;padding:0 5px}
  .dt-the{background:#F7F9FC;border-radius:12px;padding:10px;margin-bottom:8px}.dt-canh{background:#FDECEC;color:#8B1A1A}.dt-tb{width:100%;font-size:13px;margin-top:6px}.dt-tb td{padding:4px 0;border-top:1px solid #EEF1F6}.dt-tb td:last-child{text-align:right}
  .dt-toast{position:absolute;left:50%;top:84px;transform:translate(-50%,-10px);background:#FFF8E1;color:#0E1A2B;border:1px solid #E0A800;border-radius:14px;padding:8px 14px;font-size:13px;opacity:0;transition:.25s;pointer-events:none;z-index:5;max-width:90%}.dt-toast.on{opacity:.92;transform:translate(-50%,0)}
  .dt-dong{position:absolute;top:8px;right:12px;z-index:6;border-radius:50%;width:30px;height:30px;padding:0;background:#fff;border:1px solid #CBD2DC}`;
  root.DienThoai = DienThoai;
})(typeof globalThis !== "undefined" ? globalThis : this);
