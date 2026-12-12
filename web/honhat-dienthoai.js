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
      this.goiThang = api.goi; this.hangLen = []; this.soGoi = 0;
      api.goi = (f, nhan) => { this.hangLen.push({ id: ++this.soGoi, f, nhan, lan: 0, den: (this.hn ? this.hn.t : 0) + 0.03 + Math.random() * 0.05 }); return "đang gửi lên trạm…"; };   // ĐT → trạm: gói lệnh qua Wi-Fi
    }
    tickLen() {                                                     // gói lệnh tới trạm (hoặc mất → gửi lại sau 0,3 s, tối đa 6 lần)
      const hn = this.hn; if (!hn) return; const con = [];
      for (const g of this.hangLen) { if (hn.t < g.den) { con.push(g); continue; }
        if (Math.random() < this.mat) { g.lan++; this.dem.mat++; if (g.lan >= 6) { this.toast(`✖ Lệnh “${g.nhan}” không tới được trạm sau 6 lần gửi`); continue; } g.den = hn.t + 0.3; con.push(g); continue; }
        this.dem.goi++; const kq = this.goiThang(g.f, g.nhan + (g.lan ? ` (gửi lại ${g.lan} lần)` : ""));
        const kenh = hn.xe.map(c => hn.kenhToi ? hn.kenhToi(c).loai : "wifi"), L = this.lsLenh.find(l => l.id === g.id);
        if (L) { L.kenh = kenh; L.tre = Math.round(1000 * (hn.t - L.t)); L.lan = g.lan; L.kq = typeof kq === "string" ? kq : ""; this.veLs(); } }
      this.hangLen = con; }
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
        this.gui("p", { t, xe: hn.xe.map(c => { const e = hn.tuDinhVi && c.est ? c.est : c; return { i: c.i, ten: c.ten, mau: c.mau, x: e.x, y: e.y, yaw: e.yaw, kenh: hn.kenhToi ? hn.kenhToi(c).loai : "wifi", pin: c.pin ?? 100, ok: c.buocMang != null, s: root.ManHinh ? root.ManHinh.trangThai(hn, c) : { chinh: c.trangThai }, path: c.path ? c.path.slice(c.k || 0, (c.k || 0) + 30).map(q => [q.x, q.y]) : null, loi: Object.keys(c.loi || {}) }; }),
          kp: hn.kp ? { pct: hn.kp.pct, xong: hn.kp.xong, tXong: hn.kp.tXong } : null, nv: hn.nhiemVu ? { loai: hn.nhiemVu.loai, t0: hn.nhiemVu.t0, tXong: hn.nhiemVu.tXong } : null,
          an: hn.anNinh ? { ai: hn.anNinh.ai } : null, dock: hn.dock ? [hn.dock.x, hn.dock.y] : null }, 16 + 20 * hn.xe.length, t); }
      if (t - this.tGui.l >= (this.che === "lidar" ? 0.2 : 0.5)) { this.tGui.l = t; this.gui("l", { t, xe: hn.xe.map(c => { const e = hn.tuDinhVi && c.est ? c.est : c; return { x: e.x, y: e.y, yaw: e.yaw, lid: c.loi && (c.loi.lidar || c.loi.pitreo) ? null : Array.from(c.lid || []), tia: c.loi && (c.loi.lidar || c.loi.pitreo) || !c.tia ? null : Array.from(c.tia) }; }) }, 8 + 152 * hn.xe.length, t); }
      if (t - this.tGui.b >= this.chuKy) { this.tGui.b = t; const G = hn.grid, N = G.nx * G.ny;
        if (!this.ban || this.ban.length !== N) { this.ban = new Uint8Array(N); this.banTram = null; }
        let nguon = hn.kp && hn.chung ? hn.chung : null;
        if (!nguon) { const r = hn.taiBanDo ? hn.taiBanDo() : null; if (r) { nguon = r.ban; this.bdInfo = r; } else { if (!this.banTrong || this.banTrong.length !== N) this.banTrong = new Uint8Array(N); nguon = this.banTrong; this.bdInfo = null; } }
        const thay = []; for (let k = 0; k < N; k++) if (nguon[k] !== this.ban[k]) thay.push(k, nguon[k]);   // so với bản điện thoại đã xác nhận
        this.gui("b", { thay, luu: !(hn.kp && hn.chung) && !!this.bdInfo, info: this.bdInfo ? { pct: this.bdInfo.pct, luc: this.bdInfo.luc } : null, t }, 12 + 2 * thay.length, t); }   // không đổi vẫn gửi gói 12 B (số phiên bản) để ĐT biết bản đồ còn mới
      // phía ĐIỆN THOẠI: nhận gói đã tới
      const con = []; for (const g of this.hang) { if (g.den > t) { con.push(g); continue; }
        if (g.loai === "p") { this.tm = g.du; this.tmDen = t; } else if (g.loai === "l") { this.lid = g.du; this.lsQuet.push(g.du); if (this.lsQuet.length > 10) this.lsQuet.shift(); }
        else { const a = g.du.thay; for (let q = 0; q < a.length; q += 2) this.ban[a[q]] = a[q + 1]; this.tBan = g.du.t; this.banLuuCo = g.du.luu; this.bdNhan = g.du.info; } }
      this.hang = con; this.dem.ls = this.dem.ls.filter(q => q.t > t - 5);
    }
    /* ---------------- giao diện cảm ứng ---------------- */
    dung() {
      this.el.innerHTML = `<div class="dt-man">
        <div class="dt-tai"><span id="dtGio">9:41</span><span class="dt-nho">📶 Wi-Fi: <b>TRAM-BAYROBOT</b></span><span id="dtPin">🔋</span></div>
        <div class="dt-dau"><div><b>🏠 Trạm robot bầy</b><div class="dt-tg">NGUYỄN SỸ HIỆP · ICTU</div></div><span id="dtTre" class="dt-nho"></span></div>
        <div class="dt-than">
          <div data-tab="map" class="dt-trang"><div class="dt-khung"><canvas class="dt-cv"></canvas>
            <div class="dt-tren"><div class="dt-seg"><button data-che="chung" class="on">🗺 Bản đồ chung</button><button data-che="lidar">📡 Góc nhìn lidar</button></div>
              <div class="dt-xelid" hidden></div><span id="dtTien" class="dt-chip"></span><span id="dtCu" class="dt-chip"></span></div>
            <div class="dt-lop"><button data-lop="tia" class="on">Tia lidar</button><button data-lop="duong" class="on">Đường đi</button><button data-nut="fit">⤢</button></div>
            <div class="dt-nutto"><button data-nut="ve" class="dt-chinh">🗺 Vẽ bản đồ</button><button data-nut="tram">🏠 Về trạm</button><button data-nut="dung" class="dt-do">⏹</button></div>
            <div class="dt-sheet" hidden></div>
            <div class="dt-goiy">1 ngón: kéo · 2 ngón: phóng to · chạm xe: chi tiết · giữ 0,6 s: gửi xe tới đó</div></div></div>
          <div data-tab="lenh" class="dt-trang" hidden>
            <div class="dt-nhan">Gửi cho</div><div class="dt-ai" id="dtAi"></div>
            <div class="dt-go"><input id="dtChu" type="text" enterkeyhint="send" placeholder="vd: tìm tủ lạnh · R2 tới bếp" autocomplete="off"><button id="dtMic" aria-label="Nói lệnh">🎤</button><button id="dtGui" class="dt-gui" aria-label="Gửi">➤</button></div>
            <div class="dt-nho" id="dtMicTt">Bấm 🎤 rồi nói tiếng Việt, hoặc gõ lệnh.</div>
            <div class="dt-nhan">Trước hành trình</div><div class="dt-luoi2">
              <button data-l="kp">🗺 Khám phá<small>vẽ bản đồ nơi chưa biết</small></button><button data-l="tim">🔍 Tìm đồ vật<small>khám phá + 2 xe xác nhận</small></button>
              <button data-l="phong">🚪 Tới phòng<small>chọn phòng</small></button><button data-l="tuan">🛡 Tuần tra<small>canh nhà, an ninh</small></button></div>
            <div class="dt-nhan">Trong hành trình</div><div class="dt-luoi2">
              <button data-l="dung">⏸ Tạm dừng<small>đứng yên tại chỗ</small></button><button data-l="tram">🏠 Về trạm<small>sạc, chờ lệnh</small></button>
              <button data-l="chup">📸 Chụp ảnh<small>xe đang chọn gửi về</small></button><button data-l="huy" class="dt-do2">⏹ Hủy nhiệm vụ<small>cần xác nhận</small></button></div>
            <div class="dt-chon" id="dtChon" hidden></div>
            <div class="dt-nhan">Lệnh đã gửi</div><div id="dtLs" class="dt-ls"><div class="dt-nho">Chưa có lệnh.</div></div></div>
          <div data-tab="cam" class="dt-trang" hidden>
            <div class="dt-ai" id="dtCamXe"></div>
            <div class="dt-camk"><canvas id="dtCamCv" width="640" height="480"></canvas><div class="dt-camtt" id="dtCamTt">Chọn xe rồi bấm Xem trực tiếp</div><span class="dt-rec" id="dtRec" hidden>● TRỰC TIẾP</span></div>
            <div class="dt-hang"><button id="dtXem" class="dt-xanh">▶ Xem trực tiếp</button><button id="dtChup">📸 Chụp ảnh</button></div>
            <div class="dt-hang dt-yolo"><label for="dtYolo">🔎 YOLO</label><select id="dtYolo"><option value="gia" selected>Giả lập COCO (nhẹ)</option><option value="that">YOLO26n thật (tải 21 MB)</option><option value="tat">Tắt</option></select></div>
            <div class="dt-hang"><label class="dt-anhthat">📷 Thử YOLO26n trên ảnh thật (chụp bằng điện thoại)<input type="file" id="dtAnhThat" accept="image/*" hidden></label></div>
            <div id="dtAnhThatKq" hidden><canvas id="dtAnhThatCv" style="width:100%;border-radius:10px;border:1px solid #D9DFE8"></canvas><div class="dt-nho" id="dtAnhThatDs"></div></div>
            <div class="dt-nho" id="dtYoloDs">YOLO giả lập: chiếu đồ vật lên ảnh, gán lớp COCO, có bỏ sót/nhận nhầm. Đồ COCO không có lớp (tủ quần áo, kệ, bàn trà…) sẽ không có nhãn.</div>
            <div class="dt-nho" id="dtCamGhi">Xem trực tiếp cần xe ở trong mạng Wi-Fi của bầy (thẳng tới trạm hoặc qua xe chuyển tiếp). Qua LoRa chỉ gửi được lệnh và cảnh báo, không đủ băng thông cho hình.</div>
            <div class="dt-nhan">Ảnh đã nhận <span id="dtSoAnh"></span></div><div class="dt-anh" id="dtAnh"><div class="dt-nho">Chưa có ảnh. Ảnh an ninh (🚨) tự về khi xe phát hiện người lạ.</div></div></div>
          <div data-tab="cb" class="dt-trang" hidden></div>
          <div data-tab="cai" class="dt-trang" hidden><div id="dtCaiBat"></div><div id="dtCaiMang"></div></div>
        </div>
        <nav class="dt-tab"><button data-t="map" class="on">🗺<small>Bản đồ</small></button><button data-t="lenh">💬<small>Lệnh</small></button><button data-t="cam">📷<small>Camera</small></button><button data-t="cb">⚠<small>Cảnh báo</small><i id="dtSoCb" hidden></i></button><button data-t="cai">⚙<small>Cài đặt</small></button></nav></div>`;
      const $ = s => this.el.querySelector(s); this.cv = $(".dt-cv");
      this.el.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.el.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b)); this.el.querySelectorAll(".dt-trang").forEach(p => p.hidden = p.dataset.tab !== this.tab); this.veTrang(true); });
      this.el.querySelectorAll("[data-lop]").forEach(b => b.onclick = () => { this.lop[b.dataset.lop] = !this.lop[b.dataset.lop]; b.classList.toggle("on", this.lop[b.dataset.lop]); });
      this.el.addEventListener("click", e => { const b = e.target.closest("[data-nut]"); if (b) this.nut(b.dataset.nut, b.dataset.i);
        const c = e.target.closest("[data-che]"); if (c) { this.che = c.dataset.che; this.el.querySelectorAll("[data-che]").forEach(x => x.classList.toggle("on", x === c)); this.el.querySelector(".dt-xelid").hidden = this.che !== "lidar"; this.el.querySelector(".dt-lop").hidden = this.che === "lidar"; this.sheet(null); }
        const x = e.target.closest("[data-xl]"); if (x) { this.xeLid = +x.dataset.xl; } });
      this.cham(); this.ai = -1; this.camXe = 0; this.xem = false; this.anh = []; this.lsLenh = []; this.anNinhCu = null;
      $("#dtGui").onclick = () => this.guiChu(); $("#dtChu").addEventListener("keydown", e => { if (e.key === "Enter") this.guiChu(); });
      $("#dtMic").onclick = () => this.nghe();
      this.el.querySelectorAll("[data-l]").forEach(b => b.onclick = () => this.lenhNhanh(b.dataset.l));
      $("#dtXem").onclick = () => { this.xem = !this.xem; }; $("#dtAnhThat").onchange = async e => { const f = e.target.files && e.target.files[0]; if (!f || !root.YoloThat) return; const ds = $("#dtAnhThatDs"), cv = $("#dtAnhThatCv"); $("#dtAnhThatKq").hidden = false; ds.textContent = "Đang đọc ảnh…";
        try { const im = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(im.width, im.height)); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); const g = cv.getContext("2d"); g.drawImage(im, 0, 0, cv.width, cv.height);
          await root.YoloThat.nap(m => ds.textContent = m); ds.textContent = "Đang nhận diện…"; const r = await root.YoloThat.nhanDien(cv, 0.3), Y = root.YoloSim;
          if (Y) Y.veHop(g, r); ds.innerHTML = `<b>YOLO26n trên ảnh thật</b> (${Math.round(r.ms)} ms): ${r.length ? r.map(v => `${v.lop}${Y && Y.VI[v.lop] ? " (" + Y.VI[v.lop] + ")" : ""} ${v.conf.toFixed(2)}`).join(" · ") : "không nhận ra vật nào"}. Ảnh chỉ xử lý trên máy này, không gửi đi đâu.`;
        } catch (err) { ds.textContent = "⚠ " + err.message; } e.target.value = ""; }; $("#dtYolo").onchange = e => { this.yoloChe = e.target.value; this.yKq = null; this.tKhung = 0;
        if (this.yoloChe === "that" && root.YoloThat && !root.YoloThat.san) { const ds = $("#dtYoloDs"); root.YoloThat.nap(m => ds.textContent = m).then(() => ds.textContent = "✓ Đã nạp YOLO26n – đang nhận diện trên ảnh camera.").catch(err => ds.textContent = "⚠ Không tải được mô hình: " + err.message); } };
      $("#dtChup").onclick = () => this.chup(this.camXe, "📸 Chụp theo yêu cầu");
      this.el.addEventListener("click", e => { const a = e.target.closest("[data-ai]"); if (a) { this.ai = +a.dataset.ai; this.veAi(); }
        const c = e.target.closest("[data-cx]"); if (c) { this.camXe = +c.dataset.cx; this.veAi(); }
        const g = e.target.closest("[data-anh]"); if (g) this.moAnh(+g.dataset.anh); });
    }
    /* ---------- LỆNH: chữ, giọng nói, nút nhanh ---------- */
    ten(i) { return i < 0 ? "Cả bầy" : "R" + (i + 1); }
    guiLenh(txt, fn) {
      const hn = this.hn; this.api.goi(fn || (() => hn.lenhChu(txt)), "📱 " + txt);
      this.lsLenh.unshift({ id: this.soGoi, t: hn.t, txt, kenh: null }); if (this.lsLenh.length > 8) this.lsLenh.pop();
      this.toast(`📤 Đang gửi lên trạm: ${txt}`); this.veLs();
    }
    guiChu() { const e = this.el.querySelector("#dtChu"), v = e.value.trim(); if (!v) return; const txt = this.ai >= 0 && !/\br\d\b/i.test(v) ? `R${this.ai + 1} ${v}` : v; this.guiLenh(txt); e.value = ""; e.blur(); }
    nghe() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition, tt = this.el.querySelector("#dtMicTt"), mic = this.el.querySelector("#dtMic");
      if (!SR) { tt.textContent = "Trình duyệt này chưa hỗ trợ nhận giọng nói. Trên iPhone: dùng Safari, hoặc bấm 🎤 trên bàn phím iOS để đọc chính tả vào ô lệnh."; return; }
      if (this.rec) { this.rec.stop(); return; }
      const r = this.rec = new SR(); r.lang = "vi-VN"; r.interimResults = true; r.maxAlternatives = 1;
      mic.classList.add("on"); tt.textContent = "🔴 Đang nghe… nói lệnh, ví dụ “tìm tủ lạnh”";
      r.onresult = e => { const k = e.results[e.results.length - 1], v = k[0].transcript; this.el.querySelector("#dtChu").value = v; if (k.isFinal) { tt.textContent = `Nghe được: “${v}” → gửi`; this.guiChu(); } };
      r.onerror = e => { tt.textContent = e.error === "not-allowed" ? "Chưa cho phép micro. Vào Cài đặt Safari → Micro → Cho phép." : "Không nghe rõ (" + e.error + "), thử lại."; };
      r.onend = () => { mic.classList.remove("on"); this.rec = null; }; try { r.start(); } catch (e) { tt.textContent = "Không mở được micro."; }
    }
    lenhNhanh(k) {
      const hn = this.hn, ai = this.ai, x = ai >= 0 ? `R${ai + 1} ` : "", box = this.el.querySelector("#dtChon");
      const chon = (tieuDe, ds) => { box.innerHTML = `<div class="dt-sh"><b>${tieuDe}</b><button data-dong="1">✕</button></div><div class="dt-luoi3">${ds.map((d, i) => `<button data-c="${i}">${d.n}</button>`).join("")}</div>`; box.hidden = false;
        box.querySelector("[data-dong]").onclick = () => box.hidden = true; box.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { box.hidden = true; ds[+b.dataset.c].lam(); }); };
      if (k === "kp") { const r = hn.taiBanDo && hn.taiBanDo(); if (!r) this.guiLenh("Khám phá bản đồ chưa biết", () => hn.kpBatDau({ song: true }));
        else chon(`Đã có bản đồ lưu (${Math.round(r.pct)} %)`, [{ n: "➕ Bổ sung phần còn thiếu", lam: () => this.guiLenh("Khám phá – bổ sung bản đồ đã lưu", () => hn.kpBatDau({ song: true })) }, { n: "🔄 Vẽ lại từ đầu", lam: () => this.guiLenh("Khám phá – vẽ lại từ đầu", () => hn.kpBatDau({ song: true, moi: true })) }]); }
      else if (k === "tuan") this.guiLenh("Tuần tra", () => hn.lenhChu("tuần tra"));
      else if (k === "tram") this.guiLenh(x + "về trạm");
      else if (k === "dung") { const c = this.api.chay(); this.api.chay(!c); this.toast(c ? "⏸ Cả bầy tạm dừng" : "▶ Chạy tiếp"); this.el.querySelector("[data-l=dung]").firstChild.textContent = c ? "▶ Chạy tiếp" : "⏸ Tạm dừng"; }
      else if (k === "chup") { const i = ai >= 0 ? ai : this.camXe; this.chup(i, "📸 Chụp theo yêu cầu"); this.toast(`📸 Đã yêu cầu R${i + 1} chụp – xem ở tab Camera`); }
      else if (k === "huy") chon("Hủy nhiệm vụ đang chạy?", [{ n: "✔ Đồng ý hủy", lam: () => this.guiLenh("dừng lại") }, { n: "✖ Không", lam: () => {} }]);
      else if (k === "phong") chon("Tới phòng nào?", Object.entries(hn.H.ROOMS).map(([id, R]) => ({ n: R.name, lam: () => ai >= 0 ? this.guiLenh(`R${ai + 1} tới ${R.name}`, () => hn.lenh("diem", { i: ai, p: { x: R.center.x, y: R.center.y } })) : this.guiLenh(`Cả bầy tới ${R.name}`, () => hn.lenh("phong", id)) })));
      else if (k === "tim") chon("Tìm đồ vật nào?", hn.sc.obstacles.filter(o => o.id).map(o => ({ n: (hn.triNho && hn.triNho[o.id] ? "🧠 " : "") + o.label, lam: () => this.guiLenh("Tìm " + o.label, () => hn.kpBatDau({ tim: o.id, song: true })) })));
    }
    veAi() {
      const tm = this.tm; if (!tm) return; const chip = (i, ten, mau, ok, sel, at) => `<button ${at}="${i}" class="${sel ? "on" : ""}" style="${mau ? "color:" + mau : ""}">${ten}${ok === false ? " ✖" : ""}</button>`;
      const a = this.el.querySelector("#dtAi"); a.innerHTML = chip(-1, "👥 Cả bầy", null, null, this.ai < 0, "data-ai") + tm.xe.map(c => chip(c.i, c.ten, c.mau, c.ok, this.ai === c.i, "data-ai")).join("");
      const b = this.el.querySelector("#dtCamXe"); b.innerHTML = tm.xe.map(c => chip(c.i, "📷 " + c.ten, c.mau, c.ok, this.camXe === c.i, "data-cx")).join("");
    }
    veLs() { const L = this.el.querySelector("#dtLs"); if (!this.lsLenh.length) return;
      const K = { wifi: "✓", lora: "📡", mat: "⏳" };
      L.innerHTML = this.lsLenh.map(l => `<div class="dt-lsd"><div><b>${l.txt}</b><span class="dt-nho"> · ${Math.round(l.t)} s</span></div><div class="dt-nho">${!l.kenh ? "📤 đang gửi lên trạm (Wi-Fi)…" : `trạm nhận sau ${l.tre} ms${l.lan ? `, gửi lại ${l.lan} lần` : ""} → ${l.kenh.map((k, i) => `R${i + 1}${K[k]}`).join(" ")}${l.kq ? " · " + l.kq : ""}`}</div></div>`).join("")
        + `<div class="dt-nho">✓ tới xe qua Wi-Fi · 📡 qua LoRa (~1,5 s) · ⏳ nằm chờ ở trạm tới khi xe có sóng</div>`; }
    /* ---------- CAMERA: xem trực tiếp, chụp, ảnh an ninh ---------- */
    duongTruyen(i) { const c = this.hn.xe[i]; if (!c || c.loi.pitreo || c.loi.hetpin) return { ok: false, ly: "xe hỏng / Pi treo" };
      if (c.buocMang == null) return { ok: false, ly: "ngoài vùng Wi-Fi – chỉ còn LoRa (không truyền được hình)" };
      return { ok: true, chang: Math.max(1, c.buocMang), fps: c.buocMang <= 1 ? 5 : 2 }; }
    chup(i, nhan) { const hn = this.hn, cv = this.api.cam ? this.api.cam(i, 640, 480) : null; if (!cv) return this.toast("⚠ Không chụp được (trình duyệt không có WebGL)");
      const url = cv.toDataURL("image/jpeg", 0.72), kb = Math.round(url.length * 0.75 / 1024), c = hn.xe[i];
      this.anh.unshift({ url, xe: c.ten, mau: c.mau, t: hn.t, nhan, kb, x: c.x, y: c.y, den: null, ok: false }); if (this.anh.length > 24) this.anh.pop(); this.dem.byte += kb * 1024; this.veAnh(); }
    tickAnh() { const hn = this.hn; for (const a of this.anh) if (!a.ok) { const i = +a.xe.slice(1) - 1, d = this.duongTruyen(i);
        if (d.ok) { if (a.den == null) a.den = hn.t + 0.25 * d.chang + a.kb / 400; if (hn.t >= a.den) { a.ok = true; a.chang = d.chang; this.veAnh(); if (/🚨/.test(a.nhan)) this.toast(`🚨 Ảnh người lạ từ ${a.xe} đã về`); } } }
      const A = hn.anNinh; if (A && A !== this.anNinhCu) { this.anNinhCu = A; this.tAnNinh = hn.t; const c = hn.xe.find(x => x.ten === A.ai); if (c) this.chup(c.i, "🚨 Phát hiện người lạ"); }
      else if (A && hn.t - this.tAnNinh > 10) { this.tAnNinh = hn.t; const c = hn.xe.find(x => x.ten === A.ai); if (c) this.chup(c.i, "🚨 Đang bám theo"); } }
    veAnh() { const G = this.el.querySelector("#dtAnh"); if (!this.anh.length) return; this.el.querySelector("#dtSoAnh").textContent = `(${this.anh.length})`;
      G.innerHTML = this.anh.map((a, k) => `<div class="dt-o" data-anh="${k}">${a.ok ? `<img src="${a.url}" alt="${a.nhan}">` : `<div class="dt-cho">⏳ đang gửi…</div>`}<div class="dt-oc"><b style="color:${a.mau}">${a.xe}</b> ${a.nhan}<br>${Math.round(a.t)} s · ${a.kb} KB${a.ok ? ` · ${a.chang} chặng` : ""}</div></div>`).join(""); }
    moAnh(k) { const a = this.anh[k]; if (!a || !a.ok) return; this.sheetToan(`<img src="${a.url}" style="width:100%;border-radius:10px"><div class="dt-sh"><b style="color:${a.mau}">${a.xe} · ${a.nhan}</b><span>${Math.round(a.t)} s</span></div><div class="dt-nho">Vị trí (${SO(a.x)}; ${SO(a.y)}) m · ${a.kb} KB · về trạm qua ${a.chang} chặng sóng</div><div class="dt-hang"><a class="dt-taive" href="${a.url}" download="anh_${a.xe}_${Math.round(a.t)}s.jpg">⬇ Lưu ảnh</a><button data-dongtoan="1">Đóng</button></div>`); }
    sheetToan(html) { let s = this.el.querySelector(".dt-toan"); if (!s) { s = document.createElement("div"); s.className = "dt-toan"; this.el.querySelector(".dt-man").appendChild(s); s.addEventListener("click", e => { if (e.target.closest("[data-dongtoan]")) s.hidden = true; }); } s.innerHTML = html; s.hidden = false; }
    veCam() { const tt = this.el.querySelector("#dtCamTt"), rec = this.el.querySelector("#dtRec"), xem = this.el.querySelector("#dtXem"), d = this.duongTruyen(this.camXe), c = this.hn.xe[this.camXe];
      xem.textContent = this.xem ? "⏹ Dừng xem" : "▶ Xem trực tiếp"; this.el.querySelector("#dtChup").disabled = !d.ok;
      if (!this.xem) { rec.hidden = true; tt.hidden = false; tt.textContent = d.ok ? `${c.ten}: bấm Xem trực tiếp (${d.fps} hình/s, ~${d.fps * 15} KB/s)` : `${c.ten}: ${d.ly}`; return; }
      if (!d.ok) { rec.hidden = true; tt.hidden = false; tt.textContent = `⚠ Mất hình: ${c.ten} ${d.ly}`; return; }
      const now = performance.now(); if (this.tKhung && now - this.tKhung < 1000 / d.fps) return; this.tKhung = now;
      const cv = this.api.cam ? this.api.cam(this.camXe, 640, 480) : null; if (!cv) { tt.textContent = "Trình duyệt không có WebGL"; return; }
      const g = this.el.querySelector("#dtCamCv").getContext("2d"); g.drawImage(cv, 0, 0, 640, 480); this.veYolo(g, cv);
      g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(0, 446, 640, 34); g.fillStyle = "#0E1A2B"; g.font = "bold 20px system-ui"; g.fillText(`${c.ten} · ${Math.round(this.hn.t)} s · ${d.chang} chặng · ${d.fps} hình/s`, 12, 470);
      this.dem.byte += 15000; this.dem.ls.push({ t: this.hn.t, b: 15000 }); rec.hidden = false; tt.hidden = true; }
    veYolo(g, cv) {                                       // khung YOLO trên ảnh camera (honhat-them.js / yolo-that.js)
      const che = this.yoloChe || "gia", Y = root.YoloSim, ds = this.el.querySelector("#dtYoloDs"); if (che === "tat" || !Y) return;
      const ten = v => `${v.lop}${Y.VI[v.lop] ? " (" + Y.VI[v.lop] + ")" : ""} ${v.conf.toFixed(2)}`;
      const gia = Y.yoloGiaLap(this.hn, this.camXe, 640, 480);
      if (che === "gia") { Y.veHop(g, gia); ds.textContent = gia.length ? "Giả lập thấy: " + gia.map(ten).join(" · ") : "Giả lập: không có vật thuộc lớp COCO trong khung."; return; }
      const T = root.YoloThat; if (!T || !T.san) return;
      if (!this.yBan) { this.yBan = true; const c = document.createElement("canvas"); c.width = 640; c.height = 480; c.getContext("2d").drawImage(cv, 0, 0, 640, 480);
        T.nhanDien(c).then(r => { this.yKq = r; this.yBan = false; }).catch(() => { this.yBan = false; }); }
      const r = this.yKq || []; Y.veHop(g, r);
      ds.innerHTML = `<b>YOLO26n thật</b>${r.ms ? ` (${Math.round(r.ms)} ms/ảnh trên máy này)` : ""}: ${r.length ? r.map(ten).join(" · ") : "không nhận ra vật nào"}<br><span style="color:#55627A">Mô phỏng biết trong khung có: ${gia.length ? gia.map(v => v.ten + " → " + v.that).join(" · ") : "không có vật thuộc lớp COCO"}</span>`;
    }
    nut(k, i) {
      const hn = this.hn, api = this.api; i = i != null ? +i : null;
      const ok = c => c && this.tm && this.tm.xe[c.i] && this.tm.xe[c.i].ok;
      if (k === "ve") { if (hn.kp && !hn.kp.xong) return; const co = hn.taiBanDo && hn.taiBanDo(); api.goi(() => hn.kpBatDau({ song: true }), "📱 Vẽ bản đồ"); this.toast(co ? `Bổ sung bản đồ đã lưu (${Math.round(co.pct)} %) – chỉ đi vào phần còn thiếu` : "Bắt đầu vẽ bản đồ nơi chưa biết"); }
      else if (k === "tram") { api.goi(() => hn.lenh("tram"), "📱 Về trạm"); this.toast("Cả bầy về trạm"); }
      else if (k === "dung") { api.goi(() => hn.lenhChu("dừng lại"), "📱 DỪNG"); this.toast("🛑 Cả bầy dừng tại chỗ"); }
      else if (k === "fit") this.view = null;
      else if (k === "dong") this.sheet(null);
      else if (k === "xeTram") { const c = hn.xe[i]; api.goi(() => hn.lenhChu(c.ten + " về trạm"), "📱 " + c.ten + " về trạm"); this.sheet(null); this.toast(c.ten + " về trạm"); }
      else if (k === "xeThoat") { this.thoatKet(i); this.sheet(null); }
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
      if (best) { const i = best.c.i, n = performance.now(), d = this.cham3 && this.cham3.i === i && n - this.cham3.t < 600 ? this.cham3 : { i, n: 0 }; d.n++; d.t = n; this.cham3 = d;
        if (d.n >= 3) { d.n = 0; this.thoatKet(i); return; } this.chonXe = i; this.veSheetXe(); } else this.sheet(null); }
    thoatKet(i) { const hn = this.hn; if (navigator.vibrate) navigator.vibrate([40, 40, 40]); if (hn.thoatKet && hn.thoatKet(i, true)) this.toast(`🆘 R${i + 1}: ưu tiên thoát kẹt`); else this.toast(`R${i + 1} không thể tự thoát (hỏng / hết pin)`); }
    veSheetXe() { const c = this.tm && this.tm.xe[this.chonXe]; if (!c) return; const hn = this.hn;
      this.sheet(`<div class="dt-sh"><b style="color:${c.mau}">${c.ten}</b> <span>${c.s.chinh}</span></div><div class="dt-nho">${c.s.phu || ""}</div>
        <div class="dt-nho">🔋 ${hn.pinOn ? Math.round(c.pin) + " %" : "–"} · ${c.ok ? "📶 có sóng" : "✖ mất sóng"} · (${SO(c.x)}; ${SO(c.y)}) m</div>
        <div class="dt-hang"><button data-nut="xeTram" data-i="${c.i}">🏠 Về trạm</button><button data-nut="xeDung" data-i="${c.i}">⏹ Dừng</button><button data-nut="xeThoat" data-i="${c.i}" style="${c.s.ma === "ket" ? "background:#E3121B;color:#fff;border-color:#B30E15" : ""}">🆘 Thoát kẹt</button><button data-nut="dong">Đóng</button></div><div class="dt-nho">Mẹo: chạm nhanh 3 lần vào xe trên bản đồ = ưu tiên thoát kẹt.</div>`); }
    giuLau(p) { if (!this.tm || !this.view) return; const m = this.p2m(p); this.diemGiu = m; if (navigator.vibrate) navigator.vibrate(30);
      this.sheet(`<div class="dt-sh"><b>📍 Gửi xe tới điểm này</b><span>(${SO(m.x)}; ${SO(m.y)}) m</span></div><div class="dt-hang">${this.tm.xe.map(c => `<button data-nut="toi" data-i="${c.i}" style="border-color:${c.mau};color:${c.mau}" ${c.ok && !c.loi.length ? "" : "disabled"}>${c.ten}</button>`).join("")}<button data-nut="dong">Hủy</button></div>`); }
    /* ---------------- vẽ ---------------- */
    ve() {
      const hn = this.hn; if (!hn) return; this.tick(); this.tickLen(); const t = hn.t, tm = this.tm;
      const dongHo = new Date(); this.el.querySelector("#dtGio").textContent = dongHo.getHours() + ":" + String(dongHo.getMinutes()).padStart(2, "0");
      const ls = this.dem.ls, kbs = ls.reduce((a, q) => a + q.b, 0) / 5 / 1024;
      if (!tm && !this.tMo) this.tMo = Date.now(); if (tm) this.tMo = 0;
      this.el.querySelector("#dtTre").innerHTML = tm ? `trễ ${Math.round(1000 * Math.max(0, t - tm.t))} ms · ${kbs.toFixed(1).replace(".", ",")} KB/s` : (Date.now() - this.tMo > 8000 ? '<b style="color:#B30E15">⚠ Mô phỏng chưa chạy – bấm ✕ rồi tải lại trang</b>' : "đang kết nối…");
      const cb = this.dsCanhBao(); const so = this.el.querySelector("#dtSoCb"); so.hidden = !cb.length; so.textContent = cb.length;
      this.daBao = this.daBao || new Set(); for (const a of cb) if (!this.daBao.has(a) && /🚨|⚠|🪫|⛔/.test(a)) { this.daBao.add(a); this.baoTB("Trạm robot bầy", a); } for (const a of [...this.daBao]) if (!cb.includes(a)) this.daBao.delete(a);
      this.tickAnh();
      if (this.tab === "map") this.veMap(); else if (this.tab === "cam") this.veCam();
      if (this.tab !== "map" && (!this.tVeTrang || performance.now() - this.tVeTrang > 500)) this.veTrang();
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
        if (c.s && c.s.ma === "ket") { const bl = Math.floor(performance.now() / 350) % 2, tx = p.x + R + 2, ty = p.y + R - 3; g.strokeStyle = "#E3121B"; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, R + (bl ? 4 : 7), 0, 7); g.stroke();
          g.fillStyle = bl ? "#E3121B" : "#FDECEC"; g.fillRect(tx, ty, 24, 15); g.strokeStyle = "#E3121B"; g.lineWidth = 1; g.strokeRect(tx, ty, 24, 15); g.fillStyle = bl ? "#fff" : "#B30E15"; g.font = "bold 11px system-ui"; g.fillText(c.ten, tx + 3, ty + 11.5);
          g.font = "bold 9px system-ui"; g.fillStyle = "#B30E15"; g.fillText(c.s.chinh.includes("CỨNG") ? "KẸT CỨNG" : "thoát kẹt", tx + 27, ty + 11); }
        else { g.fillStyle = "#0E1A2B"; g.font = "bold 11px system-ui"; g.fillText(c.ten, p.x + R + 2, p.y + R + 8); } }
      const tien = this.el.querySelector("#dtTien"), cu = this.el.querySelector("#dtCu");
      if (tm && tm.kp) tien.textContent = tm.kp.xong ? `✔ Bản đồ xong: ${Math.round(tm.kp.pct)} %${tm.kp.tXong != null ? ` · ${Math.round(tm.kp.tXong)} s` : ""}` : `🗺 Đang vẽ: ${Math.round(tm.kp.pct)} % · ${Math.round(hn.t - (tm.nv ? tm.nv.t0 : 0))} s`;
      else tien.textContent = this.banLuuCo && this.bdNhan ? `🗂 Bản đồ đã lưu · ${Math.round(this.bdNhan.pct)} % · ${new Date(this.bdNhan.luc).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}` : "Chưa có bản đồ – bấm 🗺 Khám phá";
      cu.textContent = this.tBan != null ? `cập nhật ${SO(Math.max(0, hn.t - this.tBan))} s trước` : "";
      this.capNut();
    }
    capNut() { const tm = this.tm;
      const nv = this.el.querySelector("[data-nut=ve]"), dangVe = tm && tm.kp && !tm.kp.xong; nv.disabled = !!dangVe; nv.textContent = dangVe ? "⏳ Đang vẽ…" : "🗺 Vẽ bản đồ";
      if (this.chonXe != null && (!this.tVeSh || performance.now() - this.tVeSh > 500)) { this.tVeSh = performance.now(); this.veSheetXe(); }
    }
    baoTB(tieuDe, noiDung) { try { if (!("Notification" in window) || Notification.permission !== "granted") return; const o = { body: noiDung, icon: "icons/app-192.png", badge: "icons/app-192.png", tag: tieuDe };
        if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(tieuDe, o)); else new Notification(tieuDe, o); } catch (e) {} }
    dsCanhBao() { const tm = this.tm, A = []; if (!tm) return A; if (tm.an) A.push(`🚨 Người lạ – ${tm.an.ai} đang bám theo`);
      for (const c of tm.xe) { if (c.s && c.s.ma === "ket") A.push(`⛔ ${c.ten}: ${c.s.chinh.replace("⛔ ", "")} – chạm 3 lần vào xe để ra lệnh thoát`); else if (c.loi.length) A.push(`⚠ ${c.ten}: ${c.s.chinh.replace("⚠ ", "")}`); else if (!c.ok) A.push(`📡 ${c.ten} mất sóng với trạm`); else if (this.hn.pinOn && c.pin < 20) A.push(`🔋 ${c.ten} pin ${Math.round(c.pin)} %`); } return A; }
    veTrang() {
      this.tVeTrang = performance.now(); const tm = this.tm, hn = this.hn, P = this.el.querySelector(`[data-tab="${this.tab}"]`); if (!P || this.tab === "map") return;
      if (this.tab === "lenh" || this.tab === "cam") { if (!this.aiDa || performance.now() - this.aiDa > 1500) { this.aiDa = performance.now(); this.veAi(); } return; }
      if (this.tab === "cb") { const A = this.dsCanhBao(), an = this.anh.filter(a => /🚨/.test(a.nhan));
        P.innerHTML = (A.length ? A.map(s => `<div class="dt-the dt-canh">${s}</div>`).join("") : `<div class="dt-the">✔ Không có cảnh báo</div>`)
          + (tm ? `<div class="dt-nhan">Trạng thái từng xe</div>` + tm.xe.map(c => `<div class="dt-the" style="border-left:5px solid ${c.mau}"><div class="dt-sh"><b>${c.ten}</b><span>${c.s.chinh}</span></div><div class="dt-nho">${c.s.phu || ""} · 🔋 ${hn.pinOn ? Math.round(c.pin) + " %" : "–"} · ${c.ok ? "📶 Wi-Fi" : "✖ ngoài Wi-Fi"}</div></div>`).join("") : "")
          + (an.length ? `<div class="dt-nhan">Ảnh an ninh</div><div class="dt-anh">${an.map(a => `<div class="dt-o" data-anh="${this.anh.indexOf(a)}">${a.ok ? `<img src="${a.url}">` : `<div class="dt-cho">⏳</div>`}<div class="dt-oc">${a.xe} · ${Math.round(a.t)} s</div></div>`).join("")}</div>` : ""); return; }
      if (this.tab === "cai") { const api = this.api, b = (id, n, g) => { let v = false; try { v = api.lay(id); } catch (e) {} return `<label class="dt-bat"><span>${n}${g ? `<small>${g}</small>` : ""}</span><input type="checkbox" data-bat="${id}" ${v ? "checked" : ""}><i></i></label>`; },
          ch = (id, n) => { let t = ""; try { t = api.chonLua(id).ten; } catch (e) {} return `<button class="dt-bat dt-batc" data-doi="${id}"><span>${n}<small>${t}</small></span><b>›</b></button>`; };
        const B = P.querySelector("#dtCaiBat"); if (!B.dataset.da || performance.now() - (this.caiDa || 0) > 3000) { this.caiDa = performance.now(); B.dataset.da = 1;
          B.innerHTML = `<div class="dt-nhan">Tính năng của bầy</div><div class="dt-nhom">${b("dpOn", "Điều phối bầy", "đấu giá việc, nhịp 1 Hz")}${b("pinOn", "Pin & tự về sạc")}${ch("pinMul", "Tốc độ hao pin")}${b("ctOn", "Tự làm trạm chuyển tiếp", "xe rảnh ra giữa đường nối sóng")}${ch("song", "Tầm sóng giữa các xe")}${b("dvOn", "Tự định vị bằng lidar")}${b("kpMat", "Khám phá khi mất sóng", "chỉ trao bản đồ khi gặp nhau")}</div>`;
          B.querySelectorAll("[data-bat]").forEach(x => x.onchange = () => { api.dat(x.dataset.bat, x.checked); this.toast((x.checked ? "Bật: " : "Tắt: ") + x.closest("label").querySelector("span").firstChild.textContent); });
          B.querySelectorAll("[data-doi]").forEach(x => x.onclick = () => { api.doi(x.dataset.doi); this.caiDa = 0; this.veTrang(); }); }
        const BD = P.querySelector("#dtCaiBD") || (() => { const x = document.createElement("div"); x.id = "dtCaiBD"; P.insertBefore(x, P.querySelector("#dtCaiMang")); return x; })();
        const r = hn.taiBanDo && hn.taiBanDo(), dangVe = hn.kp && !hn.kp.xong;
        if (BD.dataset.k !== String(!!r) + (r && r.luc) + dangVe) { BD.dataset.k = String(!!r) + (r && r.luc) + dangVe;
          BD.innerHTML = `<div class="dt-nhan">Bản đồ lưu ở trạm</div><div class="dt-the">${r ? `🗂 <b>${Math.round(r.pct)} %</b> mặt bằng · lưu ${new Date(r.luc).toLocaleString("vi-VN")}<div class="dt-nho">Lần khám phá sau bầy chỉ đi vào phần còn thiếu (nhanh hơn nhiều).</div>` : `<div class="dt-nho">Chưa có. Bản đồ tự lưu khi khám phá xong.</div>`}
            <div class="dt-hang"><button data-bd="luu" ${hn.chung ? "" : "disabled"}>💾 Lưu ngay</button><button data-bd="xoa" ${r ? "" : "disabled"}>🗑 Xoá, vẽ lại</button></div></div>`;
          BD.querySelectorAll("[data-bd]").forEach(b2 => b2.onclick = () => { if (b2.dataset.bd === "luu") { hn.luuBanDo(); this.toast("💾 Đã lưu bản đồ"); } else if (b2.dataset.xn) { hn.xoaBanDo(); this.toast("🗑 Đã xoá bản đồ"); } else { b2.dataset.xn = 1; b2.textContent = "Bấm lần nữa để xoá"; return; } BD.dataset.k = ""; this.veTrang(); }); }
        const CA = P.querySelector("#dtCaiApp") || (() => { const x = document.createElement("div"); x.id = "dtCaiApp"; P.appendChild(x); return x; })();
        if (!CA.dataset.da) { CA.dataset.da = 1; const da = matchMedia("(display-mode: standalone)").matches || navigator.standalone, ios = /iPhone|iPad/.test(navigator.userAgent);
          const tb = "Notification" in window ? Notification.permission : "khong";
          CA.innerHTML = `<div class="dt-nhan">Ứng dụng trên điện thoại</div><div class="dt-the">${da ? "✅ Đang chạy như ứng dụng (đã cài lên màn hình chính)." : ios ? "<b>Cài lên màn hình chính iPhone:</b> trong Safari bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên) → <b>Thêm vào MH chính</b> → Thêm. Ứng dụng mở toàn màn hình, không thanh địa chỉ." : `<button id="dtCaiDat" class="dt-xanh" style="width:100%;min-height:44px;border-radius:12px;border:0;font-weight:700">⬇ Cài ứng dụng</button><div class="dt-nho">Hoặc menu trình duyệt → Cài đặt ứng dụng / Thêm vào màn hình chính.</div>`}
            <div class="dt-hang"><button id="dtTB">${tb === "granted" ? "🔔 Thông báo: đã bật" : tb === "khong" ? "🔕 Máy chưa hỗ trợ thông báo" : "🔔 Bật thông báo cảnh báo"}</button></div>
            <div class="dt-nho">iPhone (iOS 16.4+) chỉ cho thông báo khi ứng dụng đã được cài lên màn hình chính. Khi khoá máy, trạm thật sẽ đẩy thông báo qua Web Push.</div></div>`;
          const nut = CA.querySelector("#dtCaiDat"); if (nut) nut.onclick = async () => { const e = window.__hoiCai; if (e) { e.prompt(); await e.userChoice; } else this.toast("Dùng menu trình duyệt → Cài đặt ứng dụng"); };
          CA.querySelector("#dtTB").onclick = async () => { if (!("Notification" in window)) return; const q = await Notification.requestPermission(); CA.dataset.da = ""; this.veTrang(); if (q === "granted") this.baoTB("Thông báo đã bật", "Anh sẽ nhận cảnh báo người lạ, xe hỏng, hết pin."); }; }
        const d = this.dem, kbs = d.ls.reduce((a, q) => a + q.b, 0) / 5 / 1024, M = P.querySelector("#dtCaiMang");
        M.innerHTML = `<div class="dt-nhan">Kết nối</div><div class="dt-the"><div class="dt-nho">Điện thoại ↔ trạm: <b>Wi-Fi do trạm phát</b> (TRAM-BAYROBOT), WebSocket. Xe ↔ xe ↔ trạm: <b>Wi-Fi/ESP-NOW</b> cho bản đồ, ảnh, camera; <b>LoRa</b> dự phòng cho lệnh, nhịp sống, cảnh báo khi xa.</div>
          <table class="dt-tb"><tr><td>Gói đã gửi / mất</td><td>${d.goi} / ${d.mat}</td></tr><tr><td>Lưu lượng</td><td>${kbs.toFixed(1).replace(".", ",")} KB/s</td></tr><tr><td>Bản đồ trên ĐT cũ</td><td>${this.tBan != null ? SO(hn.t - this.tBan) + " s" : "–"}</td></tr>
          ${tm ? tm.xe.map(c => `<tr><td>${c.ten}</td><td>${c.ok ? "📶 trong mạng Wi-Fi" : "📡 chỉ LoRa"}</td></tr>`).join("") : ""}</table></div>
          <div class="dt-nhan">Giả lập sóng kém (Wi-Fi điện thoại)</div><div class="dt-hang">${[0, 0.2, 0.5].map(m => `<button data-mat="${m}" class="${this.mat === m ? "on" : ""}">Mất ${m * 100} %</button>`).join("")}</div>`;
        M.querySelectorAll("[data-mat]").forEach(b2 => b2.onclick = () => { this.mat = +b2.dataset.mat; this.veTrang(); }); }
    }
  }
  DienThoai.CSS = `.dt-vo{position:fixed;z-index:60;right:16px;top:12px;width:390px;height:min(844px,calc(100vh - 24px));border-radius:46px;border:10px solid #D5DBE4;background:#fff;box-shadow:0 10px 40px rgba(11,37,69,.25);overflow:hidden}
  @media (max-width:520px){.dt-vo{inset:0;width:auto;height:100dvh;border:0;border-radius:0}}
  .dt-man{position:relative;height:100%;display:flex;flex-direction:column;font:14px system-ui,-apple-system,sans-serif;color:#0E1A2B}
  .dt-tai{display:flex;justify-content:space-between;align-items:center;padding:10px 64px 2px 22px;font-weight:600;font-size:13px}.dt-nho{font-size:11.5px;color:#55627A;font-weight:400}
  .dt-dau{display:flex;justify-content:space-between;align-items:baseline;padding:4px 64px 6px 14px;border-bottom:1px solid #EEF1F6}
  .dt-than{flex:1;position:relative;overflow:hidden}.dt-trang{position:absolute;inset:0;overflow:auto;padding:10px}.dt-trang[data-tab=map]{padding:0}
  .dt-khung{position:absolute;inset:0}.dt-cv{width:100%;height:100%;display:block}
  .dt-tren{position:absolute;top:8px;left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}.dt-tren>*{pointer-events:auto}
  .dt-lop[hidden],.dt-xelid[hidden],.dt-camtt[hidden],.dt-toan[hidden],.dt-chon[hidden]{display:none!important}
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
  .dt-anhthat{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;border:1px dashed #8B1A1A;border-radius:10px;color:#8B1A1A;font-weight:700;cursor:pointer;padding:6px;text-align:center}.dt-yolo{align-items:center;gap:8px}.dt-yolo label{font-weight:700;color:#0B2545;flex:none}.dt-yolo select{flex:1;min-height:40px;border:1px solid #D9DFE8;border-radius:10px;background:#fff;font:inherit;padding:0 8px}
  .dt-the{background:#F7F9FC;border-radius:12px;padding:10px;margin-bottom:8px}.dt-canh{background:#FDECEC;color:#8B1A1A}.dt-tb{width:100%;font-size:13px;margin-top:6px}.dt-tb td{padding:4px 0;border-top:1px solid #EEF1F6}.dt-tb td:last-child{text-align:right}
  .dt-toast{position:absolute;left:50%;bottom:96px;transform:translate(-50%,10px);background:#FFF8E1;color:#0E1A2B;border:1px solid #E0A800;border-radius:14px;padding:8px 14px;font-size:13px;opacity:0;transition:.25s;pointer-events:none;z-index:5;max-width:90%}.dt-toast.on{opacity:.92;transform:translate(-50%,0)}
  .dt-man *{box-sizing:border-box}.dt-luoi2 button,.dt-hang button{min-width:0}
  .dt-tg{font-size:10px;color:#8B1A1A;font-weight:600;letter-spacing:.3px}.dt-nhan{font-size:12px;font-weight:700;color:#55627A;margin:12px 2px 6px;text-transform:uppercase;letter-spacing:.4px}
  .dt-ai{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.dt-ai button{flex:0 0 auto;min-height:40px;padding:0 14px;border-radius:20px;background:#fff;border:1px solid #D5DBE4;font-weight:700;font-size:14px}.dt-ai button.on{background:#F7EDED;border:2px solid #8B1A1A}
  .dt-go{display:flex;gap:6px;margin:10px 0 4px}.dt-go input{flex:1;min-width:0;min-height:46px;border-radius:14px;border:1px solid #CBD2DC;padding:0 12px;font-size:16px}.dt-go button{width:46px;min-height:46px;border-radius:14px;border:1px solid #CBD2DC;background:#fff;font-size:20px}
  .dt-go #dtMic.on{background:#FDECEC;border-color:#E3121B;animation:dtNhip 1s infinite}.dt-go .dt-gui{background:#8B1A1A;color:#fff;border-color:#8B1A1A}@keyframes dtNhip{50%{transform:scale(1.08)}}
  .dt-luoi2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dt-luoi2 button{min-height:62px;border-radius:14px;background:#fff;border:1px solid #D5DBE4;font-size:15px;font-weight:700;text-align:left;padding:8px 10px}.dt-luoi2 small{display:block;font-weight:400;font-size:11px;color:#7A8699;margin-top:2px}.dt-luoi2 .dt-do2{color:#B30E15;border-color:#F3B4B4}
  .dt-chon{background:#F7F9FC;border:1px solid #D5DBE4;border-radius:14px;padding:10px;margin-top:8px}.dt-chon .dt-sh button{border:0;background:none;font-size:18px}.dt-luoi3{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:220px;overflow:auto}.dt-luoi3 button{min-height:44px;border-radius:10px;background:#fff;border:1px solid #D5DBE4;font-size:14px}
  .dt-ls{display:flex;flex-direction:column;gap:6px}.dt-lsd{background:#F7F9FC;border-radius:10px;padding:8px 10px}
  .dt-camk{position:relative;margin-top:10px;border-radius:14px;overflow:hidden;background:#EEF1F6;aspect-ratio:4/3}.dt-camk canvas{width:100%;height:100%;display:block}.dt-camtt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;color:#55627A;font-size:13px;background:#EEF1F6}
  .dt-rec{position:absolute;top:8px;left:8px;background:rgba(255,255,255,.9);color:#E3121B;font-weight:700;font-size:12px;border-radius:10px;padding:2px 8px}.dt-xanh{background:#8B1A1A!important;color:#fff;border-color:#8B1A1A!important}
  .dt-anh{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dt-o{background:#F7F9FC;border-radius:10px;overflow:hidden;cursor:pointer}.dt-o img{width:100%;display:block;aspect-ratio:4/3;object-fit:cover}.dt-cho{aspect-ratio:4/3;display:flex;align-items:center;justify-content:center;color:#7A8699;font-size:12px}.dt-oc{font-size:11px;padding:4px 6px;color:#3D4A60}
  .dt-toan{position:absolute;inset:60px 8px 70px;background:#fff;border-radius:18px;box-shadow:0 8px 30px rgba(11,37,69,.25);padding:10px;z-index:7;overflow:auto}.dt-taive{flex:1;min-height:44px;border-radius:12px;border:1px solid #CBD2DC;display:flex;align-items:center;justify-content:center;text-decoration:none;color:#0E1A2B;font-weight:600}
  .dt-nhom{background:#fff;border:1px solid #E3E8EF;border-radius:14px;overflow:hidden}.dt-bat{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-top:1px solid #EEF1F6;min-height:52px;width:100%;background:#fff;border-left:0;border-right:0;border-bottom:0;text-align:left;font-size:15px;color:#0E1A2B}.dt-bat:first-child{border-top:0}.dt-bat small{display:block;font-size:11px;color:#7A8699}
  .dt-bat input{position:absolute;opacity:0;pointer-events:none}.dt-bat i{flex:0 0 50px;height:30px;border-radius:15px;background:#D5DBE4;position:relative;transition:.2s}.dt-bat i::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:.2s}.dt-bat input:checked+i{background:#1A9E45}.dt-bat input:checked+i::after{left:23px}.dt-batc b{color:#9AA3B2;font-size:20px}
  @media (min-width:521px){.dt-vo .dt-tai,.dt-vo .dt-dau{cursor:grab;user-select:none;-webkit-user-select:none}.dt-vo.dang-keo{opacity:.92;box-shadow:0 16px 50px rgba(11,37,69,.35)}.dt-vo.dang-keo .dt-tai,.dt-vo.dang-keo .dt-dau{cursor:grabbing}}
  .dt-nhoBtn{position:absolute;top:8px;right:48px;z-index:6;border-radius:50%;width:30px;height:30px;padding:0;background:#fff;border:1px solid #CBD2DC;font-weight:700;font-size:18px;line-height:1;cursor:pointer}
  .dt-bong{position:fixed;z-index:60;left:20px;bottom:20px;width:56px;height:56px;border-radius:50%;border:2px solid #8B1A1A;background:#fff;font-size:26px;box-shadow:0 6px 20px rgba(11,37,69,.25);cursor:pointer}
  .dt-dong{position:absolute;top:6px;right:8px;z-index:60;border-radius:50%;width:44px;height:44px;padding:0;background:#fff;border:1px solid #CBD2DC;font-size:18px;font-weight:700;touch-action:manipulation;-webkit-tap-highlight-color:rgba(0,0,0,.1)}`;
  root.DienThoai = DienThoai;
})(typeof globalThis !== "undefined" ? globalThis : this);
