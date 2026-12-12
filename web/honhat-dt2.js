/* honhat-dt2.js – ỨNG DỤNG ĐIỆN THOẠI THẾ HỆ 2 "ROBOT LINK" (thiết kế theo người dùng, thao tác 1 tay trên iPhone).
   Module RIÊNG, không sửa app cũ (honhat-dienthoai.js). Chọn app cũ/mới trong thẻ ⚙ Kỹ thuật (lưu "rbd.dt.ban").
   Người cầm máy cần:  1) nối tới BẤT KỲ robot nào (thanh chọn robot luôn hiện)  2) ra lệnh cho 1 robot hoặc cả bầy
   3) biết robot đang làm gì, xung quanh ra sao, nhiệm vụ tới đâu  4) can thiệp CỨNG: dừng khẩn, lái tay từng xe / cả bầy.
   Can thiệp cứng nằm ở P.thoatTick (lớp ngoài cùng) → ưu tiên hơn mọi luật tự hành; khi thả cần lái 0,35 s xe tự phanh (dead-man). */
(function (root) {
  "use strict";
  /* ---------- 1. móc vào bộ não: dừng khẩn + lái tay ---------- */
  const HN = root.HopNhat;
  if (HN && !HN.prototype.__dt2) {
    const P = HN.prototype, oThoat = P.thoatTick; P.__dt2 = true;
    P.thoatTick = function (c) {
      const ct = this.d.ctrl, dung = s => { for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; c.trangThai = s; return true; };
      if (c.dungKhan) return dung("⛔ dừng khẩn (điện thoại)");
      if (c.cheTay && !c.loi.honghan && !c.loi.ket30) {
        const T = c.tay; if (!T || this.t - T.t > 0.35) return dung("🕹 lái tay – chờ cần lái");
        let v = T.v, w = T.w; c.chan = "";
        if (T.chongVa && c.lid) { const f = Math.min(c.lid[0], c.lid[1], c.lid[11]), b = c.lid[6];
          if (v > 0 && f < 0.24) { v = 0; c.chan = "phía trước"; } if (v < 0 && b < 0.2) { v = 0; c.chan = "phía sau"; } }
        const wl = (v - w * 0.08) / 0.0325, wr = (v + w * 0.08) / 0.0325;
        ct[c.act[0]] = c.loi.dongco ? 0 : wl; ct[c.act[1]] = wl; ct[c.act[2]] = wr; ct[c.act[3]] = wr; c.lenh = [v, w];
        c.trangThai = c.chan ? "🕹 lái tay – chặn va " + c.chan : "🕹 lái tay"; return true;
      }
      return oThoat ? oThoat.call(this, c) : false;
    };
  }

  const SO = (x, n = 1) => (+x).toFixed(n).replace(".", ","), esc = s => String(s).replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const KENH = k => k.loai === "wifi" ? (k.chang > 1 ? `📶 Wi-Fi qua ${k.chang - 1} xe` : "📶 Wi-Fi trực tiếp") : k.loai === "lora" ? "📡 LoRa (chậm)" : "✖ mất sóng";
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); };

  class DienThoai2 {
    constructor(el, api) {
      this.el = el; this.api = api; this.tab = "tq"; this.chon = -1; /* -1 = cả bầy */ this.lop = { tia: true, duong: true, mang: true, phong: true }; this.zoom = 1;
      this.lsLenh = []; this.so = Date.now(); this.suKien = []; this.tKy = -1; this.csv = []; this.tCsv = -9; this.hnId = null; this.tVe = 0; this.tHtml = 0; this.tCam = 0;
      root.__dt2 = this; this.can = { v: 0, w: 0, giu: false }; this.vmax = 0.25; this.chongVa = true; this.camOn = true;
      this.dung();
    }
    get hn() { return this.api.hn(); }
    get xe() { const hn = this.hn; return hn ? hn.xe : []; }
    dich() { return this.chon < 0 ? this.xe : this.xe.filter(c => c.i === this.chon); }
    tenDich() { return this.chon < 0 ? "cả bầy" : "R" + (this.chon + 1); }
    /* ---------------- khung giao diện ---------------- */
    dung() {
      this.el.innerHTML = `<div class="r2">
        <div class="dt-tai r2-tai"><span id="r2Gio">9:41</span><span id="r2Tram">📶 TRAM-BAYROBOT</span><span id="r2Pin">🔋</span></div>
        <div class="dt-dau r2-dau"><div><b>ROBOT LINK</b><small>NGUYỄN SỸ HIỆP · ICTU</small></div><span id="r2Nv" class="r2-nv"></span></div>
        <div class="r2-xe" id="r2Xe" role="tablist" aria-label="Chọn robot để kết nối"></div>
        <div class="r2-khan" id="r2Khan" hidden></div>
        <div class="r2-than">
          <section data-p="tq"><div id="r2Tq"></div></section>
          <section data-p="bd" hidden><div class="r2-bdk"><canvas id="r2Cv"></canvas>
            <div class="r2-lop"><button data-lop="tia" class="on">Lidar</button><button data-lop="duong" class="on">Đường đi</button><button data-lop="mang" class="on">Sóng</button><button data-lop="phong" class="on">Phòng</button><button data-zoom>🔍 ×1</button></div>
            <div class="r2-goiy">Chạm xe: chọn · Giữ 0,6 s trên sân: gửi xe đang chọn tới đó</div></div><div id="r2BdTt" class="r2-tt"></div></section>
          <section data-p="lenh" hidden>
            <div class="r2-go"><input id="r2Chu" type="text" enterkeyhint="send" autocomplete="off" placeholder="Ra lệnh…"><button id="r2Mic" aria-label="Nói lệnh">🎤</button><button id="r2Gui" class="r2-chinh" aria-label="Gửi">➤</button></div>
            <div class="r2-nho" id="r2MicTt">Gõ hoặc nói tự nhiên: “tìm tủ lạnh”, “về trạm”, “tuần tra mỗi 5 giây”…</div>
            <div class="r2-luoi" id="r2Nhanh"></div>
            <div class="r2-chonds" id="r2Chon" hidden></div>
            <h4>Gói lệnh đã gửi <small>ký → tới trạm → robot xác nhận</small></h4><div id="r2Ls"></div></section>
          <section data-p="lai" hidden>
            <div class="r2-cam"><canvas id="r2Cam" width="320" height="240"></canvas><canvas id="r2Radar" width="120" height="120"></canvas><span id="r2CamTt"></span></div>
            <div id="r2LaiTt" class="r2-tt"></div>
            <div class="r2-lai"><div class="r2-can" id="r2Can"><i></i></div>
              <div class="r2-laiNut"><button id="r2Tay" class="r2-chinh">🕹 Nhận lái tay</button>
                <label class="r2-sw"><input type="checkbox" id="r2Va" checked> Chống va (lidar)</label>
                <label>Tốc độ tối đa <b id="r2VmaxTxt">0,25</b> m/s<input type="range" id="r2Vmax" min="0.1" max="0.45" step="0.05" value="0.25"></label>
                <label class="r2-sw"><input type="checkbox" id="r2CamOn" checked> Camera</label></div></div>
            <div class="r2-nho">Giữ và kéo cần lái. Thả tay → xe phanh sau 0,35 s. Lái tay cần Wi-Fi (LoRa trễ 1,5 s, không an toàn để lái).</div></section>
          <section data-p="kt" hidden><div id="r2Kt"></div></section>
        </div>
        <button class="r2-estop" id="r2Stop">⛔<small>DỪNG</small></button>
        <nav class="r2-tab"><button data-t="tq" class="on">📋<small>Tình hình</small><i id="r2SoCb" hidden></i></button><button data-t="bd">🗺<small>Bản đồ</small></button><button data-t="lenh">💬<small>Ra lệnh</small></button><button data-t="lai">🕹<small>Lái tay</small></button><button data-t="kt">⚙<small>Kỹ thuật</small></button></nav>
        <div class="r2-toast" id="r2Toast" hidden></div></div>`;
      const $ = s => this.el.querySelector(s); this.$ = $;
      this.el.querySelectorAll("[data-t]").forEach(b => b.onclick = () => this.moTab(b.dataset.t));
      this.el.addEventListener("click", e => this.bam(e));
      $("#r2Gui").onclick = () => this.guiChu(); $("#r2Chu").addEventListener("keydown", e => { if (e.key === "Enter") this.guiChu(); });
      $("#r2Mic").onclick = () => this.mic();
      $("#r2Stop").onclick = () => this.dungKhan(true);
      $("#r2Tay").onclick = () => this.batTay();
      $("#r2Va").onchange = e => { this.chongVa = e.target.checked; };
      $("#r2CamOn").onchange = e => { this.camOn = e.target.checked; };
      $("#r2Vmax").oninput = e => { this.vmax = +e.target.value; $("#r2VmaxTxt").textContent = SO(this.vmax, 2); };
      this.veNhanh(); this.canLai(); this.chamBanDo();
      window.addEventListener("pagehide", () => this.thaCan());
    }
    moTab(t) { this.tab = t; this.el.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x.dataset.t === t)); this.el.querySelectorAll("[data-p]").forEach(p => p.hidden = p.dataset.p !== t); if (t !== "lai") this.thaCan(); this.tHtml = 0; }
    toast(s) { const t = this.$("#r2Toast"); t.innerHTML = s; t.hidden = false; clearTimeout(this.tT); this.tT = setTimeout(() => t.hidden = true, 3200); }
    chonXe(i) { this.chon = i; this.tHtml = 0; this.veXe(); }
    bam(e) {
      const b = e.target.closest("button,[data-xe]"); if (!b) return; const d = b.dataset;
      if (d.xe != null) return this.chonXe(+d.xe);
      if (d.lop) { this.lop[d.lop] = !this.lop[d.lop]; b.classList.toggle("on", this.lop[d.lop]); return; }
      if (d.zoom != null) { this.zoom = this.zoom === 1 ? 2 : this.zoom === 2 ? 3 : 1; b.textContent = "🔍 ×" + this.zoom; return; }
      if (d.l) return this.nhanh(d.l);
      if (d.c) { const i = +d.i; this.chonXe(i);
        if (d.c === "dung") this.guiLenh("dừng", [i]); else if (d.c === "tram") this.guiLenh("về trạm", [i]);
        else if (d.c === "lai") this.moTab("lai"); else if (d.c === "bd") this.moTab("bd"); return; }
      if (d.mo != null) return this.moKhoa(+d.mo);
      if (d.ban) { try { localStorage.setItem("rbd.dt.ban", d.ban); } catch (er) {} this.toast(d.ban === "cu" ? "Đã chọn app cũ – đóng ✕ rồi tải lại trang" : "Đang dùng app mới"); return; }
      if (d.csv != null) return this.xuatCsv();
    }
    /* ---------------- gửi lệnh: ký gói, theo dõi xác nhận từng xe ---------------- */
    guiLenh(txt, ds) {
      const hn = this.hn; if (!hn) return; ds = ds === "all" ? null : ds || (this.chon < 0 ? null : [this.chon]);
      const ai = ds ? ds.map(i => hn.xe[i]) : hn.xe, mot = ds && ds.length === 1;
      const full = mot && !/\b(r\s?\d|xe\s*\d)/i.test(txt) ? "R" + (ds[0] + 1) + " " + txt : txt;
      const so = this.so = Math.max(this.so + 1, Date.now()), ky = hash(so + "|" + full);
      const kq = this.api.goi(() => hn.lenhChu(full), full);
      const L = { so, ky, txt: full, t: hn.t, kq: typeof kq === "string" ? kq : "", xe: ai.map(c => { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi", chang: 1 }; return { i: c.i, ten: c.ten, mau: c.mau, loai: k.loai, tre: 0.04 + (k.loai === "wifi" ? 0.02 * (k.chang || 1) : k.loai === "lora" ? 1.5 : 0), ly: k.ly || "" }; }) };
      this.lsLenh.unshift(L); if (this.lsLenh.length > 20) this.lsLenh.pop(); this.tHtml = 0;
      const mat = L.xe.filter(x => x.loai === "mat"); this.toast(`➤ <b>${esc(full)}</b>${mat.length ? `<br>⚠ ${mat.map(x => x.ten).join(", ")} mất sóng – lệnh chưa tới` : ""}`);
      return L;
    }
    guiChu() { const o = this.$("#r2Chu"), v = o.value.trim(); if (!v) return; o.value = ""; this.guiLenh(v); this.moTab("lenh"); }
    veNhanh() {
      this.$("#r2Nhanh").innerHTML = [["kp", "🗺 Khám phá", "vẽ bản đồ"], ["tim", "🔍 Tìm đồ vật", "chọn đồ"], ["phong", "🚪 Tới phòng", "chọn phòng"], ["tuan", "🛡 Tuần tra", "canh nhà"],
        ["dung", "⏸ Dừng", "đứng yên"], ["tram", "🏠 Về trạm", "sạc, chờ lệnh"], ["quet", "🔄 Quét 360°", "nhìn quanh"], ["huy", "⏹ Hủy nhiệm vụ", "cả bầy về"]]
        .map(([k, n, s]) => `<button data-l="${k}">${n}<small>${s}</small></button>`).join("");
    }
    nhanh(k) {
      const hn = this.hn; if (!hn) return; const box = this.$("#r2Chon");
      const chon = (tieuDe, ds) => { box.hidden = false; box.innerHTML = `<b>${tieuDe}</b> <button data-l="dong">Đóng</button><div>${ds.map((d, j) => `<button data-l="ch${j}">${esc(d.n)}</button>`).join("")}</div>`; this.dsChon = ds; };
      if (k === "dong") { box.hidden = true; return; }
      if (k.startsWith("ch")) { const d = this.dsChon[+k.slice(2)]; box.hidden = true; return d && this.guiLenh(d.l); }
      if (k === "tim") return chon("Tìm đồ vật nào?", hn.sc.obstacles.filter(o => o.id && o.label).map(o => ({ n: (hn.triNho && hn.triNho[o.id] ? "🧠 " : "") + o.label, l: "tìm " + o.label })));
      if (k === "phong") return chon("Tới phòng nào?", Object.values(hn.H.ROOMS).map(r => ({ n: r.name, l: "tới " + r.name })));
      if (k === "huy") { if (!confirm("Hủy nhiệm vụ và đưa CẢ BẦY về trạm?")) return; return this.guiLenh("về trạm", "all"); }
      const T = { kp: "khám phá", tuan: "tuần tra", dung: "dừng", tram: "về trạm", quet: "quét 360" }[k];
      if (k === "kp" || k === "tuan") return this.guiLenh(T, "all");   // nhiệm vụ cả bầy
      this.guiLenh(T);
    }
    mic() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition, tt = this.$("#r2MicTt"), b = this.$("#r2Mic");
      if (!SR) { tt.textContent = "Trình duyệt chưa hỗ trợ nhận giọng nói – bấm 🎤 trên bàn phím iPhone để đọc chính tả."; this.$("#r2Chu").focus(); return; }
      if (this.rec) { this.rec.stop(); return; }
      const r = this.rec = new SR(); r.lang = "vi-VN"; r.interimResults = true; b.classList.add("on"); tt.textContent = "🔴 Đang nghe…";
      r.onresult = e => { const k = e.results[e.results.length - 1], v = k[0].transcript; this.$("#r2Chu").value = v; if (k.isFinal) this.guiChu(); };
      r.onerror = e => { tt.textContent = e.error === "not-allowed" ? "Chưa cho phép micro (Cài đặt → Safari → Micro)." : "Không nghe rõ, thử lại."; };
      r.onend = () => { this.rec = null; b.classList.remove("on"); }; r.start();
    }
    /* ---------------- can thiệp cứng ---------------- */
    dungKhan(on) {
      const hn = this.hn; if (!hn) return; const ds = this.dich(), toi = [], mat = [];
      for (const c of ds) { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" }; if (k.loai === "mat") { mat.push(c.ten); continue; } c.dungKhan = on; if (on) { c.cheTay = false; c.tay = null; } toi.push(c.ten); }
      if (on) { if (toi.length) hn.ghi(`⛔ DỪNG KHẨN từ điện thoại: ${toi.join(", ")}.`); this.toast(`⛔ Đã dừng khẩn: <b>${toi.join(", ") || "–"}</b>${mat.length ? `<br>✖ Không tới: ${mat.join(", ")} (mất sóng)` : ""}`); }
      this.tHtml = 0;
    }
    moKhoa(i) { const hn = this.hn, ds = i < 0 ? hn.xe.filter(c => c.dungKhan) : [hn.xe[i]]; for (const c of ds) { c.dungKhan = false; c.path = null; c.trangThai = "chờ lệnh"; } hn.ghi(`✅ Mở khoá dừng khẩn: ${ds.map(c => c.ten).join(", ")} – chờ lệnh mới.`); this.tHtml = 0; }
    batTay() {
      const hn = this.hn; if (!hn) return; const ds = this.dich(), dang = ds.some(c => c.cheTay);
      if (dang) { for (const c of ds) { c.cheTay = false; c.tay = null; c.path = null; c.trangThai = "chờ lệnh"; } hn.ghi(`🕹 Trả quyền tự hành: ${ds.map(c => c.ten).join(", ")}.`); this.tHtml = 0; return; }
      const ok = [], ko = [];
      for (const c of ds) { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" }; if (k.loai !== "wifi" || c.loi.honghan || c.loi.hetpin) { ko.push(c.ten + (k.loai === "lora" ? " (chỉ LoRa)" : k.loai === "mat" ? " (mất sóng)" : " (hỏng/hết pin)")); continue; } c.dungKhan = false; c.cheTay = true; c.tay = null; ok.push(c.ten); }
      if (hn.tuanTra && ok.length === hn.xe.length) hn.tuanTra = false;
      if (ok.length) hn.ghi(`🕹 Điện thoại nhận lái tay: ${ok.join(", ")} (luật tự hành tạm dừng).`);
      this.toast(`🕹 Lái tay: <b>${ok.join(", ") || "–"}</b>${ko.length ? `<br>✖ Không nhận: ${ko.join(", ")}` : ""}`); this.tHtml = 0;
    }
    canLai() {
      const p = this.$("#r2Can"), nub = p.firstChild;
      const dat = e => { const r = p.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        nub.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; this.can = { v: -y * this.vmax, w: -x * 2.2, giu: true }; };
      p.addEventListener("pointerdown", e => { if (!this.dich().some(c => c.cheTay)) { this.toast("Bấm “🕹 Nhận lái tay” trước"); return; } p.setPointerCapture(e.pointerId); dat(e); e.preventDefault(); });
      p.addEventListener("pointermove", e => { if (this.can.giu) dat(e); });
      const tha = () => { this.thaCan(); nub.style.transform = ""; }; p.addEventListener("pointerup", tha); p.addEventListener("pointercancel", tha);
    }
    thaCan() { this.can = { v: 0, w: 0, giu: false }; }
    guiCan() { const hn = this.hn; if (!hn || !this.can.giu) return; for (const c of this.dich()) if (c.cheTay) c.tay = { v: this.can.v, w: this.can.w, t: hn.t, chongVa: this.chongVa }; }
    /* ---------------- bản đồ ---------------- */
    chamBanDo() {
      const cv = this.$("#r2Cv"); let giu = null;
      const diem = e => { const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; return this.vePhan ? this.vePhan.nguoc((e.clientX - r.left) * d, (e.clientY - r.top) * d) : null; };
      cv.addEventListener("pointerdown", e => { const p = diem(e); if (!p) return; giu = { p, id: setTimeout(() => { giu = null; this.toiDiem(p); }, 600) }; });
      cv.addEventListener("pointerup", e => { if (!giu) return; clearTimeout(giu.id); const p = giu.p; giu = null; let b = null, bd = 0.45; for (const c of this.xe) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; b = c; } } this.chonXe(b ? b.i : -1); });
      cv.addEventListener("pointercancel", () => { if (giu) clearTimeout(giu.id); giu = null; });
    }
    toiDiem(p) {
      const hn = this.hn; if (this.chon < 0) return this.toast("Chọn 1 robot trước (chạm vào xe hoặc thanh trên)");
      const c = hn.xe[this.chon], k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" }; if (k.loai === "mat") return this.toast(`✖ ${c.ten} mất sóng`);
      if (c.cheTay || c.dungKhan) return this.toast(`${c.ten} đang ${c.cheTay ? "lái tay" : "dừng khẩn"} – trả quyền trước`);
      this.api.goi(() => hn.lenh("diem", { i: c.i, p }), `${c.ten} tới điểm`); this.toast(`➤ ${c.ten} tới (${SO(p.x)}; ${SO(p.y)})`);
    }
    veBanDo() {
      const hn = this.hn, cv = this.$("#r2Cv"), d = Math.min(2, window.devicePixelRatio || 1), r = cv.parentNode.getBoundingClientRect(); if (r.width < 10) return;
      if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = r.width * d; cv.height = r.height * d; }
      const g = cv.getContext("2d"), G = hn.grid, W = cv.width, H = cv.height, B = hn.bounds;
      let S = Math.min((W - 16 * d) / (B.x1 - B.x0), (H - 70 * d) / (B.y1 - B.y0)), cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2;
      if (this.zoom > 1) { S *= this.zoom; const c = hn.xe[this.chon] || hn.xe[0]; cx = c.x; cy = c.y; }
      const X = x => W / 2 + S * (x - cx), Y = y => H / 2 + 22 * d - S * (y - cy);
      this.vePhan = { nguoc: (px, py) => ({ x: cx + (px - W / 2) / S, y: cy - (py - H / 2 - 22 * d) / S }) };
      g.fillStyle = "#F4F6FA"; g.fillRect(0, 0, W, H);
      if (this.nenG !== G) { const c = this.nen = this.nen || document.createElement("canvas"); c.width = G.nx; c.height = G.ny; const q = c.getContext("2d"), im = q.createImageData(G.nx, G.ny);
        for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const k = j * G.nx + i, o = 4 * ((G.ny - 1 - j) * G.nx + i), v = G.occ[k] ? [150, 163, 184] : G.near[k] ? [234, 238, 244] : [255, 255, 255]; im.data.set([v[0], v[1], v[2], 255], o); }
        q.putImageData(im, 0, 0); this.nenG = G; }
      g.imageSmoothingEnabled = false; g.drawImage(this.nen, X(G.x0), Y(G.y0 + G.ny * G.cs), G.nx * G.cs * S, G.ny * G.cs * S);
      if (this.lop.phong) { g.fillStyle = "rgba(11,37,69,.55)"; g.font = `600 ${11 * d}px system-ui`; g.textAlign = "center"; for (const R of Object.values(hn.H.ROOMS)) g.fillText(R.name, X(R.center.x), Y(R.center.y)); }
      if (hn.dock) { g.fillStyle = "#1F8A4C"; g.fillRect(X(hn.dock.x) - 7 * d, Y(hn.dock.y) - 7 * d, 14 * d, 14 * d); g.fillStyle = "#fff"; g.font = `700 ${9 * d}px system-ui`; g.fillText("T", X(hn.dock.x), Y(hn.dock.y) + 3 * d); }
      if (this.lop.mang && hn.dock) { g.lineWidth = 1.5 * d; g.setLineDash([4 * d, 4 * d]); for (const c of hn.xe) { const ch = this.cha(c); if (!ch) continue; g.strokeStyle = "rgba(31,95,214,.7)"; g.beginPath(); g.moveTo(X(c.x), Y(c.y)); g.lineTo(X(ch.x), Y(ch.y)); g.stroke(); } g.setLineDash([]); }
      for (const c of hn.xe) {
        const on = this.chon < 0 || this.chon === c.i;
        if (this.lop.tia && c.tia && on) { g.fillStyle = "rgba(31,95,214,.08)"; g.beginPath(); g.moveTo(X(c.x), Y(c.y)); const n = c.tia.length; for (let k = 0; k <= n; k++) { const rr = k % n, s = Math.floor(rr / 6), j = rr % 6, a = c.yaw + s * Math.PI / 6 + (j - 2.5) * Math.PI / 36, dd = Math.min(c.tia[rr], 4); g.lineTo(X(c.x + dd * Math.cos(a)), Y(c.y + dd * Math.sin(a))); } g.fill(); }
        if (this.lop.duong && c.path && on) { g.strokeStyle = c.mau; g.globalAlpha = .7; g.lineWidth = 2 * d; g.setLineDash([6 * d, 4 * d]); g.beginPath(); g.moveTo(X(c.x), Y(c.y)); for (const q of c.path.slice(c.k || 0)) g.lineTo(X(q.x), Y(q.y)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      }
      for (const c of hn.xe) { const x = X(c.x), y = Y(c.y), rr = Math.max(6 * d, 0.13 * S), sel = this.chon === c.i;
        if (sel) { g.strokeStyle = "#8B1A1A"; g.lineWidth = 3 * d; g.beginPath(); g.arc(x, y, rr + 5 * d, 0, 7); g.stroke(); }
        g.fillStyle = c.dungKhan ? "#C0392B" : c.mau; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2 * d; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr * 1.3 * Math.cos(c.yaw), y - rr * 1.3 * Math.sin(c.yaw)); g.stroke();
        g.fillStyle = "#0B2545"; g.font = `700 ${11 * d}px system-ui`; g.textAlign = "center"; g.fillText(c.ten + (c.cheTay ? " 🕹" : c.dungKhan ? " ⛔" : ""), x, y - rr - 5 * d); }
      const c = hn.xe[this.chon]; this.$("#r2BdTt").innerHTML = c ? this.mot(c, true) : `<b>Cả bầy</b> · ${hn.xe.length} xe · chạm 1 xe để xem chi tiết`;
    }
    cha(c) { const hn = this.hn; if (c.buocMang == null) return null; if (c.buocMang <= 1) return hn.dock; return hn.xe.find(o => o.buocMang === c.buocMang - 1 && hn.lienKet && hn.lienKet(o, c)) || null; }
    /* ---------------- thông tin ---------------- */
    nv() { const hn = this.hn, N = hn.nhiemVu;
      if (hn.kp && !hn.kp.xong) return { ten: hn.kp.tim ? "🔍 Tìm đồ vật" : "🗺 Khám phá", pct: hn.kp.pct || 0 };
      if (hn.tuanTra) return { ten: "🛡 Tuần tra" + (hn.ttChuKy ? ` · chu kỳ ${hn.ttChuKy} s` : ""), pct: null };
      if (!N) return { ten: "Chưa có nhiệm vụ", pct: null };
      const T = { vat: "Tới đồ vật", phong: "Tới phòng", tram: "Về trạm", diem: "Tới điểm chọn", tuantra: "Tuần tra" }[N.loai] || N.loai;
      const den = hn.xe.filter(c => !c.path).length; return { ten: (N.tXong ? "✔ " : "▶ ") + T + (N.loai === "vat" ? "" : ""), pct: N.tXong ? 100 : Math.round(100 * den / hn.xe.length) }; }
    tt(c) { return root.ManHinh ? root.ManHinh.trangThai(this.hn, c) : { chinh: c.trangThai, phu: "" }; }
    mot(c, dai) {
      const hn = this.hn, s = this.tt(c), k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi", chang: 1 }, pin = Math.round(c.pin ?? 100), L = Object.keys(c.loi || {});
      const chinh = c.dungKhan ? "⛔ DỪNG KHẨN" : c.cheTay ? "🕹 LÁI TAY" : s.chinh, phu = c.dungKhan ? "chờ người mở khoá" : c.cheTay ? (c.chan ? "chặn va " + c.chan : "điện thoại đang lái") : s.phu;
      const gan = hn.sc.obstacles.filter(o => o.label).map(o => ({ o, d: Math.hypot(o.x - c.x, o.y - c.y) })).sort((a, b) => a.d - b.d)[0], fr = c.lid ? Math.min(c.lid[0], c.lid[1], c.lid[11]) : null, R = hn.H.roomAt ? hn.H.roomAt(c.x, c.y) : null;
      return `<div class="r2-mot ${L.length || c.ket ? "loi" : ""}"><div class="r2-mh"><b style="color:${c.mau}">● ${c.ten}</b><span>${KENH(k)}</span><span class="r2-pin ${pin < 20 ? "thap" : ""}"><i style="width:${pin}%"></i><u>${pin}%</u></span></div>
        <div class="r2-tt1">${esc(chinh)}</div><div class="r2-nho">${esc(phu || "")}</div>
        ${dai ? `<div class="r2-nho">📍 ${R ? esc((hn.H.ROOMS[R] && hn.H.ROOMS[R].name) || R.name || R) : "?"} (${SO(c.x)}; ${SO(c.y)}) · gần ${gan ? esc(gan.o.label) + " " + SO(gan.d) + " m" : "–"} · trống phía trước ${fr == null ? "?" : SO(fr) + " m"} · v ${SO(c.lenh ? c.lenh[0] : 0, 2)} m/s</div>` : ""}
        <div class="r2-mn"><button data-c="dung" data-i="${c.i}">⏸ Dừng</button><button data-c="tram" data-i="${c.i}">🏠 Về trạm</button><button data-c="lai" data-i="${c.i}">🕹 Lái</button>${dai ? "" : `<button data-c="bd" data-i="${c.i}">🗺</button>`}${c.dungKhan ? `<button data-mo="${c.i}" class="r2-chinh">✅ Mở khoá</button>` : ""}</div></div>`;
    }
    veXe() {
      const hn = this.hn; if (!hn) return;
      this.$("#r2Xe").innerHTML = `<button data-xe="-1" class="${this.chon < 0 ? "on" : ""}">🐝<small>Cả bầy</small></button>` + hn.xe.map(c => { const s = this.tt(c), k = hn.kenhToi ? hn.kenhToi(c).loai : "wifi", L = Object.keys(c.loi || {}).length || c.ket;
        return `<button data-xe="${c.i}" class="${this.chon === c.i ? "on" : ""} ${L || c.dungKhan ? "loi" : ""}"><b style="color:${c.mau}">${c.ten}</b><small>${k === "mat" ? "✖" : k === "lora" ? "📡" : "📶"} ${Math.round(c.pin ?? 100)}%</small><em>${esc((c.dungKhan ? "DỪNG KHẨN" : c.cheTay ? "LÁI TAY" : s.chinh).replace(/^[^\p{L}]+/u, "").slice(0, 11) || s.chinh)}</em></button>`; }).join("");
      this.$("#r2Stop").innerHTML = `⛔<small>DỪNG ${this.chon < 0 ? "CẢ BẦY" : "R" + (this.chon + 1)}</small>`;
      const kh = hn.xe.filter(c => c.dungKhan); const bx = this.$("#r2Khan"); bx.hidden = !kh.length; if (kh.length) bx.innerHTML = `⛔ Đang dừng khẩn: <b>${kh.map(c => c.ten).join(", ")}</b> <button data-mo="-1">✅ Mở khoá tất cả</button>`;
    }
    veTq() {
      const hn = this.hn, n = this.nv(), A = this.api.canhBao ? this.api.canhBao() : [], ok = hn.xe.filter(c => !Object.keys(c.loi || {}).length && !c.ket).length;
      this.$("#r2SoCb").hidden = !A.length; this.$("#r2SoCb").textContent = A.length;
      const ds = this.chon < 0 ? hn.xe : [hn.xe[this.chon]];
      this.$("#r2Tq").innerHTML = `<div class="r2-the"><div class="r2-nho">NHIỆM VỤ HIỆN TẠI</div><div class="r2-tt1">${esc(n.ten)}</div>${n.pct != null ? `<div class="r2-bar"><i style="width:${n.pct}%"></i></div><div class="r2-nho">${n.pct}%</div>` : ""}
        <div class="r2-tk"><span>🤖 <b>${ok}/${hn.xe.length}</b> xe ổn</span><span>📶 <b>${hn.xe.filter(c => c.buocMang != null).length}</b> trong Wi-Fi</span><span>⚠ <b>${A.length}</b> cảnh báo</span></div></div>
        ${A.length ? `<div class="r2-the cb"><div class="r2-nho">CẢNH BÁO</div>${A.slice(0, 5).map(a => `<div class="r2-cb m${a.muc}">${esc(a.s)}</div>`).join("")}</div>` : ""}
        <h4>${this.chon < 0 ? "Các robot thành viên" : "Robot đang kết nối"}</h4>${ds.map(c => this.mot(c, this.chon >= 0)).join("")}`;
    }
    veLs() {
      const hn = this.hn; this.$("#r2Ls").innerHTML = this.lsLenh.length ? this.lsLenh.map(L => { const tram = hn.t - L.t >= 0.04;
        return `<div class="r2-goi"><div class="r2-mh"><b>${esc(L.txt)}</b><span class="r2-nho">${SO(hn.t - L.t, 0)} s trước</span></div>
          <div class="r2-buoc"><span class="xong">🔏 Ký #${String(L.so).slice(-5)} · ${L.ky}</span><span class="${tram ? "xong" : ""}">${tram ? "✓" : "…"} Tới trạm</span></div>
          <div class="r2-ack">${L.xe.map(x => { const v = x.loai === "mat" ? "ko" : hn.t - L.t >= x.tre ? "ok" : "cho"; return `<span class="${v}" title="${esc(x.ly)}">${x.ten} ${v === "ok" ? "✓" : v === "ko" ? "✖" : "⏳"}</span>`; }).join("")}</div>
          ${L.kq ? `<div class="r2-nho">${esc(L.kq).slice(0, 160)}</div>` : ""}</div>`; }).join("") : `<div class="r2-nho">Chưa gửi lệnh nào.</div>`;
    }
    veLai() {
      const hn = this.hn, ds = this.dich(), c = ds[0], dang = ds.some(x => x.cheTay);
      this.$("#r2Tay").textContent = dang ? "↩ Trả quyền tự hành" : `🕹 Nhận lái tay ${this.tenDich()}`; this.$("#r2Tay").classList.toggle("r2-do", dang);
      this.$("#r2LaiTt").innerHTML = ds.length === 1 ? this.mot(c, true) : `<b>Lái cả bầy</b>: mọi xe nhận cùng lệnh tốc độ (${ds.filter(x => x.cheTay).length}/${ds.length} đang lái tay).`;
    }
    veCam() {
      const hn = this.hn, c = this.dich()[0], cv = this.$("#r2Cam"), g = cv.getContext("2d"), tt = this.$("#r2CamTt"); if (!c) return;
      const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" };
      if (!this.camOn || k.loai !== "wifi") { g.fillStyle = "#E9EDF3"; g.fillRect(0, 0, 320, 240); tt.textContent = !this.camOn ? "Camera tắt" : `${c.ten}: ${k.loai === "lora" ? "chỉ LoRa – không đủ băng thông cho hình" : "mất sóng"}`; }
      else { const src = this.api.cam ? this.api.cam(c.i, 320, 240) : null; if (src) { g.drawImage(src, 0, 0, 320, 240); tt.textContent = `📷 ${c.ten} · trực tiếp`; } else tt.textContent = "Trình duyệt không có WebGL"; }
      const r = this.$("#r2Radar"), q = r.getContext("2d"); q.clearRect(0, 0, 120, 120); q.fillStyle = "rgba(255,255,255,.85)"; q.beginPath(); q.arc(60, 60, 58, 0, 7); q.fill();
      if (c.lid) for (let s = 0; s < 12; s++) { const d = c.lid[s], a = -Math.PI / 2 - s * Math.PI / 6, rr = Math.min(1, d / 1.5) * 52; q.fillStyle = d < 0.3 ? "rgba(192,57,43,.8)" : d < 0.7 ? "rgba(230,145,30,.7)" : "rgba(31,138,76,.45)"; q.beginPath(); q.moveTo(60, 60); q.arc(60, 60, rr, a - Math.PI / 12, a + Math.PI / 12); q.fill(); }
      q.fillStyle = "#0B2545"; q.beginPath(); q.moveTo(60, 50); q.lineTo(54, 66); q.lineTo(66, 66); q.fill();
    }
    /* ---------------- kỹ thuật ---------------- */
    ghiSuKien() { const hn = this.hn; for (const e of hn.nhatKy) if (e.t > this.tKy) { if (/⚠|🔁|📋|✅|⛔|🕹|hỏng|kẹt|mất|giao|sửa|khôi phục|nhận thay/i.test(e.s)) this.suKien.unshift(e); this.tKy = e.t; } if (this.suKien.length > 40) this.suKien.length = 40;
      if (hn.t - this.tCsv >= 1) { this.tCsv = hn.t; for (const c of hn.xe) { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "" }; this.csv.push([SO(hn.t, 1).replace(",", "."), c.ten, c.x.toFixed(2), c.y.toFixed(2), (c.yaw * 57.3).toFixed(0), Math.round(c.pin ?? 100), k.loai, c.buocMang ?? "", '"' + String(c.trangThai || "").replace(/"/g, "'") + '"', c.cheTay ? 1 : 0, c.dungKhan ? 1 : 0].join(",")); } if (this.csv.length > 40000) this.csv.splice(0, 5000); } }
    xuatCsv() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿thoi_gian_s,xe,x_m,y_m,huong_do,pin_pct,kenh,so_chang,trang_thai,lai_tay,dung_khan\n" + this.csv.join("\n")], { type: "text/csv" })); a.download = "robot_link_nhat_ky.csv"; a.click(); this.toast(`⬇ Đã xuất ${this.csv.length} dòng CSV`); }
    veKt() {
      const hn = this.hn, mem = hn.triNho ? Object.keys(hn.triNho).length : 0, ban = (() => { try { return localStorage.getItem("rbd.dt.ban") || "moi"; } catch (e) { return "moi"; } })();
      this.$("#r2Kt").innerHTML = `<div class="r2-the"><div class="r2-nho">MẠNG LƯỚI (MESH) – ai chuyển tiếp cho ai</div>${hn.xe.map(c => { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "" }, ch = this.cha(c); return `<div class="r2-dong"><b style="color:${c.mau}">${c.ten}</b><span>${k.loai === "wifi" ? `→ ${ch === hn.dock || !ch ? "Trạm" : ch.ten}${c.buocMang > 1 ? " → … → Trạm" : ""} · ${c.buocMang} chặng` : KENH(k)}</span></div>`; }).join("")}</div>
        <div class="r2-the"><div class="r2-nho">ĐIỀU PHỐI – mỗi xe đang giữ việc gì</div>${hn.xe.map(c => `<div class="r2-dong"><b style="color:${c.mau}">${c.ten}</b><span>${esc(c.dungKhan ? "dừng khẩn" : c.cheTay ? "lái tay" : c.vai === "chuyenTiep" ? "giữ sóng (chuyển tiếp)" : c.ly || (c.path ? "đang đi" : "rảnh"))}${c.dich ? ` → (${SO(c.dich.x)}; ${SO(c.dich.y)})` : ""}</span></div>`).join("")}${hn.viecCho && hn.viecCho.length ? `<div class="r2-nho">📋 ${hn.viecCho.length} việc chờ xe rảnh</div>` : ""}</div>
        <div class="r2-the"><div class="r2-nho">PHỤC HỒI KHI LỖI – dòng thời gian</div>${this.suKien.slice(0, 10).map(e => `<div class="r2-dong"><span class="r2-nho">${SO(e.t, 0)} s</span><span>${esc(e.s)}</span></div>`).join("") || `<div class="r2-nho">Chưa có sự cố.</div>`}</div>
        <div class="r2-the"><div class="r2-nho">TRÍ NHỚ TẬP THỂ</div><div>🧠 Nhớ vị trí <b>${mem}</b> đồ vật · bản đồ chung ${hn.kp ? SO(hn.kp.pct || 0, 0) + "%" : "–"}</div></div>
        <div class="r2-the"><div class="r2-nho">ĐÁNH GIÁ</div><div>${this.csv.length} dòng nhật ký (1 dòng/xe/giây)</div><button data-csv class="r2-chinh">⬇ Xuất CSV</button></div>
        <div class="r2-the"><div class="r2-nho">PHIÊN BẢN ỨNG DỤNG</div><div class="r2-mn"><button data-ban="moi" class="${ban !== "cu" ? "r2-chinh" : ""}">App mới</button><button data-ban="cu" class="${ban === "cu" ? "r2-chinh" : ""}">App cũ</button></div></div>`;
    }
    /* ---------------- vòng vẽ (gọi mỗi khung hình) ---------------- */
    ve() {
      const hn = this.hn; if (!hn) return;
      if (this.hnId !== hn) { this.hnId = hn; this.chon = -1; this.lsLenh = []; this.suKien = []; this.tKy = -1; this.csv = []; this.tCsv = -9; this.nenG = null; this.tHtml = 0; }
      this.guiCan(); this.ghiSuKien();
      const now = performance.now();
      if (now - this.tHtml > 500) { this.tHtml = now; const d = new Date(); this.$("#r2Gio").textContent = d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
        const n = this.nv(); this.$("#r2Nv").textContent = n.ten.slice(0, 26);
        this.veXe(); if (this.tab === "tq") this.veTq(); else if (this.tab === "lenh") this.veLs(); else if (this.tab === "lai") this.veLai(); else if (this.tab === "kt") this.veKt(); }
      if (this.tab === "bd" && now - this.tVe > 50) { this.tVe = now; this.veBanDo(); }
      if (this.tab === "lai" && now - this.tCam > 150) { this.tCam = now; this.veCam(); }
    }
  }
  DienThoai2.CSS = `.r2 [hidden]{display:none!important}.r2{position:relative;height:100%;display:flex;flex-direction:column;background:#F4F6FA;color:#0B2545;font:14px/1.35 system-ui,-apple-system,sans-serif;overflow:hidden}
  .r2 button{font:inherit;color:inherit;border:1px solid #D3DAE5;background:#fff;border-radius:12px;min-height:44px;padding:0 12px;cursor:pointer;touch-action:manipulation}
  .r2 .r2-chinh{background:#8B1A1A;color:#fff;border-color:#8B1A1A}.r2 .r2-do{background:#FCECEA;color:#8B1A1A;border-color:#8B1A1A}
  .r2-tai{display:flex;justify-content:space-between;padding:8px 18px 2px;font-size:12px;font-weight:600}
  .r2-dau{display:flex;justify-content:space-between;align-items:center;padding:4px 64px 6px 14px;gap:8px}.r2-dau b{font-size:17px;letter-spacing:1px;color:#8B1A1A}.r2-dau small{display:block;font-size:10.5px;color:#5A6B82}
  .r2-nv{font-size:11.5px;background:#fff;border:1px solid #D3DAE5;border-radius:10px;padding:3px 8px;max-width:48%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .r2-xe{display:flex;gap:6px;overflow-x:auto;padding:4px 10px 8px;-webkit-overflow-scrolling:touch;flex:none}
  .r2-xe button{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:66px;min-height:56px;padding:2px 6px;line-height:1.15}
  .r2-xe button small{font-size:10.5px;color:#5A6B82}.r2-xe button em{font-style:normal;font-size:9.5px;line-height:1.5;color:#5A6B82;max-width:70px;white-space:nowrap;overflow:hidden}
  .r2-xe button.on{border:2px solid #8B1A1A;background:#FBF3F3}.r2-xe button.loi{background:#FFF4E5}
  .r2-khan{margin:0 10px 6px;background:#FCECEA;border:1px solid #C0392B;border-radius:12px;padding:6px 10px;font-size:13px;display:flex;align-items:center;gap:8px;justify-content:space-between}.r2-khan button{min-height:36px}
  .r2-than{flex:1;overflow-y:auto;padding:0 10px 150px;-webkit-overflow-scrolling:touch}.r2-than section[data-p="bd"]{height:100%;display:flex;flex-direction:column}
  .r2 h4{margin:12px 2px 6px;font-size:13px}.r2 h4 small{font-weight:400;color:#5A6B82}
  .r2-the,.r2-mot,.r2-goi{background:#fff;border:1px solid #DDE3EC;border-radius:16px;padding:10px 12px;margin-bottom:8px}.r2-the.cb{border-color:#E6A23C}
  .r2-mot.loi{border-color:#E6A23C;background:#FFFBF4}.r2-mh{display:flex;align-items:center;gap:8px;justify-content:space-between;font-size:12px}.r2-mh b{font-size:14px}
  .r2-tt1{font-weight:700;font-size:15px;margin-top:4px}.r2-nho{font-size:12px;color:#5A6B82}
  .r2-pin{position:relative;display:inline-block;width:54px;height:16px;border:1px solid #9AA8BA;border-radius:4px;font-size:10px;text-align:center;line-height:14px;overflow:hidden}.r2-pin i{position:absolute;left:0;top:0;bottom:0;background:#BFE6CC;z-index:0}.r2-pin.thap i{background:#F5C1BB}.r2-pin u{position:relative;z-index:1;text-decoration:none;font-weight:700}
  .r2-mn{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.r2-mn button{flex:1;min-width:64px;padding:0 6px}
  .r2-bar{height:8px;background:#E6EAF0;border-radius:4px;overflow:hidden;margin-top:6px}.r2-bar i{display:block;height:100%;background:#8B1A1A}
  .r2-tk{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:12.5px}.r2-cb{padding:5px 0;border-top:1px solid #F0F2F6;font-size:13px}.r2-cb.m3{color:#B03A2E;font-weight:600}
  .r2-bdk{position:relative;flex:1;min-height:340px;border-radius:16px;overflow:hidden;border:1px solid #DDE3EC;background:#fff}.r2-bdk canvas{width:100%;height:100%;display:block;touch-action:none}
  .r2-lop{position:absolute;left:6px;right:6px;top:6px;display:flex;gap:4px;overflow-x:auto}.r2-lop button{min-height:34px;padding:0 9px;font-size:12px;background:rgba(255,255,255,.95);flex:none}.r2-lop button.on{border-color:#8B1A1A;color:#8B1A1A;background:#FBF3F3}
  .r2-goiy{position:absolute;left:6px;right:6px;bottom:6px;font-size:11px;color:#5A6B82;text-align:center;background:rgba(255,255,255,.85);border-radius:8px;padding:2px}
  .r2-tt{margin-top:8px}
  .r2-go{display:flex;gap:6px;background:#fff;border:2px solid #8B1A1A;border-radius:16px;padding:4px;margin-top:4px}.r2-go input{flex:1;min-width:0;border:0;outline:none;font-size:16px;padding:0 8px;background:transparent}.r2-go button{min-width:48px;padding:0}.r2 #r2Mic.on{background:#FCECEA}
  .r2-luoi{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}.r2-luoi button{text-align:left;min-height:56px;padding:6px 10px;font-weight:600}.r2-luoi small{display:block;font-weight:400;font-size:11px;color:#5A6B82}
  .r2-chonds{background:#fff;border:1px solid #8B1A1A;border-radius:14px;padding:8px;margin-top:8px}.r2-chonds div{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.r2-chonds div button{min-height:40px}
  .r2-buoc,.r2-ack{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;font-size:11.5px}.r2-buoc span,.r2-ack span{border:1px solid #DDE3EC;border-radius:8px;padding:2px 6px;color:#5A6B82}.r2-buoc .xong,.r2-ack .ok{background:#E7F5EC;border-color:#9ED3B0;color:#1F6B3A}.r2-ack .ko{background:#FCECEA;border-color:#E6A49B;color:#B03A2E}.r2-ack .cho{background:#FFF6E5}
  .r2-cam{position:relative;border-radius:16px;overflow:hidden;border:1px solid #DDE3EC;background:#E9EDF3}.r2-cam #r2Cam{width:100%;display:block;aspect-ratio:4/3}.r2-cam #r2Radar{position:absolute;right:6px;bottom:6px;width:84px;height:84px}
  .r2-cam span{position:absolute;left:8px;top:6px;background:rgba(255,255,255,.9);border-radius:8px;padding:2px 8px;font-size:12px}
  .r2-lai{display:flex;gap:12px;align-items:center;margin-top:10px}.r2-can{flex:none;width:150px;height:150px;border-radius:50%;background:radial-gradient(#fff 55%,#E6EAF0);border:2px solid #C9D2DE;position:relative;touch-action:none}
  .r2-can i{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:#8B1A1A;box-shadow:0 4px 12px rgba(139,26,26,.35);transition:transform .08s}
  .r2-laiNut{flex:1;display:flex;flex-direction:column;gap:8px;font-size:12.5px}.r2-laiNut input[type=range]{width:100%}.r2-sw{display:flex;align-items:center;gap:6px}
  .r2-dong{display:flex;gap:8px;justify-content:space-between;padding:5px 0;border-top:1px solid #F0F2F6;font-size:12.5px}.r2-dong span:last-child{text-align:right}
  .r2-estop{position:absolute;right:12px;bottom:84px;z-index:5;width:76px;height:76px;border-radius:50%!important;background:#C0392B!important;color:#fff!important;border:4px solid #fff!important;box-shadow:0 6px 18px rgba(192,57,43,.45);font-size:24px!important;line-height:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0!important}
  .r2-estop small{font-size:8.5px;font-weight:800;max-width:66px;text-align:center}
  .r2-tab{position:absolute;left:0;right:0;bottom:0;display:flex;background:#fff;border-top:1px solid #DDE3EC;padding:4px 4px calc(6px + env(safe-area-inset-bottom))}
  .r2-tab button{flex:1;border:0!important;background:none!important;display:flex;flex-direction:column;align-items:center;font-size:19px;min-height:56px;padding:2px 0;position:relative;border-radius:10px}.r2-tab small{font-size:10.5px}.r2-tab button.on{color:#8B1A1A}.r2-tab button.on small{font-weight:700}
  .r2-tab i{position:absolute;top:2px;right:18%;background:#C0392B;color:#fff;font-style:normal;font-size:10px;border-radius:9px;padding:0 5px}
  .r2-toast{position:absolute;left:12px;right:96px;bottom:84px;z-index:6;background:#fff;color:#0B2545;border:2px solid #8B1A1A;border-radius:14px;padding:8px 12px;font-size:13px;box-shadow:0 6px 18px rgba(11,37,69,.3)}`;
  root.DienThoai2 = DienThoai2;
})(typeof window !== "undefined" ? window : globalThis);
