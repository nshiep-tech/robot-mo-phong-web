/* honhat-dt-lai.js – thêm thẻ "🕹 Lái tay" vào ỨNG DỤNG ĐIỆN THOẠI (honhat-dienthoai.js), không sửa file gốc.
   - Chọn 1 robot hoặc cả bầy → "Nhận lái tay" → kéo cần lái. Camera trực tiếp + radar lidar 12 cung.
   - Lái tay đè lên mọi luật tự hành (lớp ngoài cùng của P.thoatTick). Thả cần 0,35 s → xe tự phanh (dead-man).
   - Chống va: lidar báo vật < 24 cm phía trước (< 20 cm phía sau) thì chặn tiến (lùi).
   - Chỉ nhận lái khi xe có Wi-Fi tới trạm (LoRa trễ ~1,5 s, không an toàn để lái). */
(function (root) {
  "use strict";
  const HN = root.HopNhat, DT = root.DienThoai; if (!DT) return;
  if (HN && !HN.prototype.__laiTay) {
    const P = HN.prototype, oThoat = P.thoatTick; P.__laiTay = true;
    P.thoatTick = function (c) {
      if (c.cheTay && !c.loi.honghan && !c.loi.ket30) {
        const ct = this.d.ctrl, T = c.tay;
        if (!T || this.t - T.t > 0.35) { for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; c.trangThai = "🕹 lái tay – chờ cần lái"; return true; }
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
  const SO = (x, n = 1) => (+x).toFixed(n).replace(".", ","), D = DT.prototype, oDung = D.dung, oVe = D.ve, oVeTrang = D.veTrang;

  D.dung = function () {
    oDung.apply(this, arguments);
    this.lt = { chon: -1, v: 0, w: 0, giu: false, vmax: 0.25, chongVa: true, camOn: true, tCam: 0, tTt: 0 };
    const than = this.el.querySelector(".dt-than"), nav = this.el.querySelector(".dt-tab"); if (!than || !nav) return;
    { const L = this.el.querySelector('[data-tab="lenh"]'); if (L) { const k = document.createElement("div"); k.className = "lt-mini"; k.innerHTML = '<canvas></canvas><span>⤢ mở lớn</span>'; L.insertBefore(k, L.firstChild); this.cvMini = k.firstChild;
      k.onclick = () => { const b = this.el.querySelector('.dt-tab [data-t="map"]'); if (b) b.click(); }; } }
    const pg = document.createElement("div"); pg.className = "dt-trang"; pg.dataset.tab = "lai"; pg.hidden = true;
    pg.innerHTML = `<div class="lt-xe" id="ltXe"></div>
      <div class="lt-cam"><canvas id="ltCam" width="320" height="240"></canvas><canvas id="ltRadar" width="120" height="120"></canvas><span id="ltCamTt"></span></div>
      <div class="dt-nho" id="ltTt"></div>
      <div class="lt-lai"><div class="lt-can" id="ltCan"><i></i></div>
        <div class="lt-nut"><button id="ltTay" class="lt-chinh">🕹 Nhận lái tay</button>
          <label><input type="checkbox" id="ltVa" checked> Chống va (lidar)</label>
          <label>Tốc độ tối đa <b id="ltVmaxTxt">0,25</b> m/s<input type="range" id="ltVmax" min="0.1" max="0.45" step="0.05" value="0.25"></label>
          <label><input type="checkbox" id="ltCamOn" checked> Camera</label></div></div>
      <div class="dt-nho">Giữ và kéo cần lái. Thả tay → xe phanh sau 0,35 s. Cần Wi-Fi tới xe (LoRa trễ 1,5 s – không cho lái).</div>`;
    than.appendChild(pg);
    const nb = document.createElement("button"); nb.dataset.t = "lai"; nb.innerHTML = "🕹<small>Lái tay</small>";
    const cai = nav.querySelector('[data-t="cai"]'); nav.insertBefore(nb, cai);
    nb.onclick = () => { this.tab = "lai"; this.el.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === nb)); this.el.querySelectorAll(".dt-trang").forEach(p => p.hidden = p.dataset.tab !== "lai"); this.ltVe(true); };
    nav.querySelectorAll("button").forEach(b => { if (b !== nb) b.addEventListener("click", () => this.ltTha()); });
    const $ = s => pg.querySelector(s);
    pg.addEventListener("click", e => { const b = e.target.closest("[data-lx]"); if (b) { this.ltTha(); this.lt.chon = +b.dataset.lx; this.ltVe(true); } });
    $("#ltTay").onclick = () => this.ltNhan();
    $("#ltVa").onchange = e => this.lt.chongVa = e.target.checked;
    $("#ltCamOn").onchange = e => this.lt.camOn = e.target.checked;
    $("#ltVmax").oninput = e => { this.lt.vmax = +e.target.value; $("#ltVmaxTxt").textContent = SO(this.lt.vmax, 2); };
    const can = $("#ltCan"), nub = can.firstChild;
    const dat = e => { const r = can.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      nub.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; Object.assign(this.lt, { v: -y * this.lt.vmax, w: -x * 2.2, giu: true }); };
    can.addEventListener("pointerdown", e => { if (!this.ltDs().some(c => c.cheTay)) { this.toast("Bấm “🕹 Nhận lái tay” trước"); return; } can.setPointerCapture(e.pointerId); dat(e); e.preventDefault(); });
    can.addEventListener("pointermove", e => { if (this.lt.giu) dat(e); });
    const tha = () => { this.ltTha(); nub.style.transform = ""; }; can.addEventListener("pointerup", tha); can.addEventListener("pointercancel", tha);
  };
  D.ltDs = function () { const hn = this.hn; if (!hn) return []; return this.lt.chon < 0 ? hn.xe : hn.xe.filter(c => c.i === this.lt.chon); };
  D.ltTha = function () { if (this.lt) Object.assign(this.lt, { v: 0, w: 0, giu: false }); };
  D.ltNhan = function () {
    const hn = this.hn; if (!hn) return; const ds = this.ltDs();
    if (ds.some(c => c.cheTay)) { for (const c of ds) { c.cheTay = false; c.tay = null; c.path = null; c.trangThai = "chờ lệnh"; } hn.ghi(`🕹 Trả quyền tự hành: ${ds.map(c => c.ten).join(", ")}.`); this.ltVe(true); return; }
    const ok = [], ko = [];
    for (const c of ds) { const k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" };
      if (k.loai !== "wifi" || c.loi.honghan || c.loi.hetpin) { ko.push(c.ten + (k.loai === "lora" ? " (chỉ LoRa)" : k.loai === "mat" ? " (mất sóng)" : " (hỏng/hết pin)")); continue; }
      c.cheTay = true; c.tay = null; ok.push(c.ten); }
    if (ok.length) hn.ghi(`🕹 Điện thoại nhận lái tay: ${ok.join(", ")} (luật tự hành tạm dừng).`);
    this.toast(`🕹 Lái tay: ${ok.join(", ") || "–"}${ko.length ? ` · không nhận: ${ko.join(", ")}` : ""}`); this.ltVe(true);
  };
  D.ltVe = function (html) {
    const hn = this.hn, P = this.el.querySelector('[data-tab="lai"]'); if (!hn || !P || P.hidden) return; const lt = this.lt, now = performance.now();
    if (html || now - lt.tTt > 500) { lt.tTt = now; const ds = this.ltDs(), dang = ds.some(c => c.cheTay);
      const kx = lt.chon + "|" + hn.xe.map(c => c.ten + (c.cheTay ? 1 : 0)).join(","); if (kx !== lt.kx) { lt.kx = kx; P.querySelector("#ltXe").innerHTML = `<button data-lx="-1" class="${lt.chon < 0 ? "on" : ""}">🐝 Cả bầy</button>` + hn.xe.map(c => `<button data-lx="${c.i}" class="${lt.chon === c.i ? "on" : ""}"><b style="color:${c.mau}">${c.ten}</b>${c.cheTay ? " 🕹" : ""}</button>`).join(""); }
      const b = P.querySelector("#ltTay"); b.textContent = dang ? "↩ Trả quyền tự hành" : `🕹 Nhận lái tay ${lt.chon < 0 ? "cả bầy" : "R" + (lt.chon + 1)}`; b.classList.toggle("lt-do", dang);
      const c = ds[0], k = c && hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" };
      P.querySelector("#ltTt").innerHTML = ds.length === 1 && c ? `<b style="color:${c.mau}">${c.ten}</b> · ${k.loai === "wifi" ? "📶 Wi-Fi" : k.loai === "lora" ? "📡 LoRa" : "✖ mất sóng"} · pin ${Math.round(c.pin ?? 100)}% · ${c.trangThai || ""} · v ${SO(c.lenh ? c.lenh[0] : 0, 2)} m/s · trống phía trước ${c.lid ? SO(Math.min(c.lid[0], c.lid[1], c.lid[11])) + " m" : "?"}`
        : `Lái cả bầy: mọi xe nhận cùng tốc độ (${ds.filter(x => x.cheTay).length}/${ds.length} đang lái tay).`; }
    if (now - lt.tCam > 150) { lt.tCam = now; const c = this.ltDs()[0]; if (!c) return;
      const cv = P.querySelector("#ltCam"), g = cv.getContext("2d"), tt = P.querySelector("#ltCamTt"), k = hn.kenhToi ? hn.kenhToi(c) : { loai: "wifi" };
      if (!lt.camOn || k.loai !== "wifi") { g.fillStyle = "#E9EDF3"; g.fillRect(0, 0, 320, 240); tt.textContent = !lt.camOn ? "Camera tắt" : `${c.ten}: ${k.loai === "lora" ? "chỉ LoRa – không đủ băng thông cho hình" : "mất sóng"}`; }
      else { const src = this.api.cam ? this.api.cam(c.i, 320, 240) : null; if (src) { g.drawImage(src, 0, 0, 320, 240); tt.textContent = `📷 ${c.ten} · trực tiếp`; } else tt.textContent = "Trình duyệt không có WebGL"; }
      const q = P.querySelector("#ltRadar").getContext("2d"); q.clearRect(0, 0, 120, 120); q.fillStyle = "rgba(255,255,255,.85)"; q.beginPath(); q.arc(60, 60, 58, 0, 7); q.fill();
      if (c.lid) for (let s = 0; s < 12; s++) { const d = c.lid[s], a = -Math.PI / 2 - s * Math.PI / 6, rr = Math.min(1, d / 1.5) * 52; q.fillStyle = d < 0.3 ? "rgba(192,57,43,.8)" : d < 0.7 ? "rgba(230,145,30,.7)" : "rgba(31,138,76,.45)"; q.beginPath(); q.moveTo(60, 60); q.arc(60, 60, rr, a - Math.PI / 12, a + Math.PI / 12); q.fill(); }
      q.fillStyle = "#0B2545"; q.beginPath(); q.moveTo(60, 50); q.lineTo(54, 66); q.lineTo(66, 66); q.fill(); }
  };
  D.ve = function () {
    const r = oVe.apply(this, arguments), hn = this.hn;
    if (hn && this.lt) { if (this.lt.giu) for (const c of this.ltDs()) if (c.cheTay) c.tay = { v: this.lt.v, w: this.lt.w, t: hn.t, chongVa: this.lt.chongVa }; if (this.tab === "lai") this.ltVe(false); }
    if (hn && this.cvMini && this.tab === "lenh" && this.veMap) { const g0 = this.cv, v0 = this.view; this.cv = this.cvMini; { const B0 = hn.bounds, k0 = this.cvMini.parentNode, w0 = k0.clientWidth; if (w0) { const hh = Math.round(Math.min(innerHeight * 0.6, w0 * (B0.y1 - B0.y0) / (B0.x1 - B0.x0) + 8)) + "px"; if (k0.style.height !== hh) k0.style.height = hh; } }
      { const r = this.cvMini.getBoundingClientRect(), B = hn.bounds, sc = Math.min((r.width - 4) / (B.x1 - B.x0), (r.height - 4) / (B.y1 - B.y0)); this.view = { s: sc, ox: (r.width - sc * (B.x1 - B.x0)) / 2 - sc * B.x0, oy: (r.height + sc * (B.y1 - B.y0)) / 2 + sc * B.y0 }; } try { if (this.cvMini.getBoundingClientRect().width) this.veMap(); } catch (e) {} this.cv = g0; this.view = v0; }
    return r;
  };
  D.veTrang = function () { if (this.tab === "lai") return this.ltVe(true); return oVeTrang.apply(this, arguments); };
  DT.CSS_LAI = `[data-tab="lenh"] .dt-luoi2{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}[data-tab="lenh"] .dt-luoi2 button{min-height:46px;padding:2px 2px;font-size:11.5px;line-height:1.15;text-align:center}[data-tab="lenh"] .dt-luoi2 button small{display:none}
  [data-tab="lenh"] .dt-nhan{margin:6px 0 3px;font-size:10.5px}[data-tab="lenh"] .dt-ai button{min-height:36px;padding:0 10px}[data-tab="lenh"] .dt-go input,[data-tab="lenh"] .dt-go button{min-height:40px}[data-tab="lenh"] #dtMicTt{display:none}
  .lt-mini{position:relative;height:min(48dvh,440px);border:1px solid #DDE3EC;border-radius:14px;overflow:hidden;margin:2px 0 8px;background:#F4F6F9;cursor:pointer}.lt-mini canvas{width:100%;height:100%;display:block}.lt-mini span{position:absolute;right:6px;top:6px;font-size:11px;background:rgba(255,255,255,.9);border-radius:8px;padding:2px 8px;color:#41546E}
  .dt-tab button small{white-space:nowrap}
  .lt-xe{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px}.lt-xe button{flex:none;min-height:44px;padding:0 12px;border:1px solid #D3DAE5;border-radius:12px;background:#fff;font-size:14px}.lt-xe button.on{border:2px solid #8B1A1A;background:#FBF3F3}
  .lt-cam{position:relative;border-radius:14px;overflow:hidden;border:1px solid #DDE3EC;background:#E9EDF3}.lt-cam #ltCam{width:100%;display:block;aspect-ratio:4/3}.lt-cam #ltRadar{position:absolute;right:6px;bottom:6px;width:80px;height:80px}
  .lt-cam span{position:absolute;left:8px;top:6px;background:rgba(255,255,255,.9);border-radius:8px;padding:2px 8px;font-size:12px}
  .lt-lai{display:flex;gap:12px;align-items:center;margin:10px 0}.lt-can{flex:none;width:150px;height:150px;border-radius:50%;background:radial-gradient(#fff 55%,#E6EAF0);border:2px solid #C9D2DE;position:relative;touch-action:none}
  .lt-can i{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:#8B1A1A;box-shadow:0 4px 12px rgba(139,26,26,.35);transition:transform .08s}
  .lt-nut{flex:1;display:flex;flex-direction:column;gap:8px;font-size:12.5px}.lt-nut input[type=range]{width:100%}.lt-nut label{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
  .lt-nut button{min-height:44px;border-radius:12px;border:1px solid #8B1A1A;font-size:14px}.lt-chinh{background:#8B1A1A;color:#fff}.lt-chinh.lt-do{background:#FCECEA;color:#8B1A1A}`;
})(typeof window !== "undefined" ? window : globalThis);
