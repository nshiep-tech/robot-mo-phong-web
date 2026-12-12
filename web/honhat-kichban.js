/* KỊCH BẢN & TÌNH HUỐNG CHO BẢN HỢP NHẤT – chuyển từ bản Nhà (mô-đun riêng, gắn vào HopNhat.prototype)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   • Gây sự cố kiểu bản Nhà: chọn xe (một/nhiều/ngẫu nhiên N), loại (hỏng hẳn · cắt sóng · kẹt 30 s · lỗi bất kỳ · sửa),
     lúc xảy ra (ngay · sau 10/30 s · ngẫu nhiên trong 60 s, không báo trước).
   • Gây nhiễu toàn bộ sóng; xe mất liên lạc quá 60 s mà đang làm việc → coi là sự cố, giao việc cho xe khác.
   • Đặt pin; tốc độ xe tối đa; thời hạn mỗi nhiệm vụ (quá hạn → tự về trạm); kẹt lâu → tự về trạm, kẹt tiếp → chờ người gỡ.
   • Đồ đạc: lấy đồ khỏi nhà / khôi phục, về chỗ cũ, xáo trộn, trả lại tất cả – robot KHÔNG được báo, chỉ biết khi tự thấy.
   • Cảnh giới: “thích nghi” (chỗ lâu chưa xem hút xe tới) hoặc “cố định theo vùng” (xe hỏng → xe gần nhất nhận thêm vùng); chu kỳ 15/30/60 s.
   • Bước “quét”: quay 360° tại chỗ cho camera nhìn hết phòng. */
(function (root) {
  "use strict";
  const HN = root.HopNhat || (typeof require === "function" ? require("./honhat.js") : null);
  if (!HN) return;
  const P = HN.prototype, R_BANH = 0.0325, VET = 0.16, XA = 300;
  const TEN = { honghan: "hỏng hẳn (đứng yên, thành vật cản)", matsong: "cắt sóng (vẫn chạy, mất liên lạc)", ket30: "kẹt 30 giây", dongco: "kẹt động cơ", lidar: "mất lidar", sutap: "sụt áp", pitreo: "Pi treo", nhac: "bị nhấc đặt chỗ khác" };
  const BATKY = ["honghan", "matsong", "ket30", "dongco", "lidar", "sutap", "pitreo", "nhac"];

  /* ---------- sóng: cắt sóng từng xe / gây nhiễu cả vùng ---------- */
  const oLK = P.lienKet;
  P.lienKet = function (a, b) { if (this.nhieu || (a && a.matSong) || (b && b.matSong)) return false; return oLK.call(this, a, b); };
  const oKenh = P.kenhToi;
  P.kenhToi = function (c) { if (this.nhieu || c.matSong) return { loai: "mat", ly: this.nhieu ? "bị gây nhiễu" : "mất sóng" }; return oKenh.call(this, c); };
  P.datNhieu = function (on) { this.nhieu = !!on; for (const c of this.xe) if (on && c.tMat60 == null) c.tMat60 = this.t; else if (!on && !c.matSong) c.tMat60 = null;
    this.ghi(on ? "📵 GÂY NHIỄU: tắt toàn bộ sóng (Wi-Fi/ESP-NOW và LoRa). Xe vẫn chạy theo việc đang làm, trạm không gửi được lệnh." : "📶 Hết nhiễu – sóng trở lại, lệnh đang chờ sẽ được gửi."); };

  /* ---------- giao lại việc của xe gặp sự cố ---------- */
  P.giaoLai = function (c, ly) {
    if (!c.dich || Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) < 0.3 || this.tuanTra) return false;
    const ok = o => o !== c && !this.coLoi(o) && !o.pinMode && !o.matSong && !this.nhieu && o.vai !== "bam";
    const ranh = this.xe.filter(o => ok(o) && !o.path).concat(this.xe.filter(o => ok(o) && o.path)).sort((a, b) => (!!a.path - !!b.path) || Math.hypot(a.x - c.dich.x, a.y - c.dich.y) - Math.hypot(b.x - c.dich.x, b.y - c.dich.y))[0];
    if (ranh && !ranh.path) { this.ghi(`🔁 ${ly}: giao việc “${c.ly || "đi tới"}” của ${c.ten} cho ${ranh.ten}.`); this.giao(ranh, c.dich, c.ly); }
    else { (this.viecCho = this.viecCho || []).push({ dich: c.dich, ly: c.ly, tu: c.ten }); this.ghi(`📋 ${ly}: việc của ${c.ten} chờ xe rảnh${this.nhieu ? " (đang nhiễu – chưa xe nào nhận được)" : ""}.`); }
    return true;
  };

  /* ---------- gây sự cố ---------- */
  P.suCoNgay = function (i, loai) {
    const c = this.xe[i]; if (!c) return;
    if (loai === "batky") loai = BATKY[Math.floor(Math.random() * BATKY.length)];
    if (loai === "sua") { const co = c.matSong; c.matSong = false; c.tMat60 = this.nhieu ? c.tMat60 : null; c.daGiao60 = false; if (this.coLoi(c)) this.khoiPhuc(i); else if (co) this.ghi(`📶 ${c.ten} có sóng lại.`); else this.ghi(`🔧 ${c.ten} vốn không lỗi.`); return; }
    if (loai === "matsong") { if (c.matSong) return; c.matSong = true; c.tMat60 = this.t; c.daGiao60 = false; this.ghi(`⚠ GÂY SỰ CỐ ${c.ten}: ${TEN.matsong}.`); return; }
    if (loai === "honghan" || loai === "ket30") { c.loi[loai] = { t: this.t, phatHien: null }; this.ghi(`⚠ GÂY SỰ CỐ ${c.ten}: ${TEN[loai]}.`); return; }
    this.gayLoi(i, loai);
  };
  P.henSuCo = function (ds, loai, sau) {             // sau: số giây, hoặc "ngaunhien" = ngẫu nhiên trong 60 s và không báo trước
    this.lichSuCo = this.lichSuCo || [];
    for (const i of ds) { const t = sau === "ngaunhien" ? this.t + 3 + Math.random() * 57 : this.t + (+sau || 0); this.lichSuCo.push({ t, i, loai, giau: sau === "ngaunhien" }); }
    const ten = ds.map(i => this.xe[i] && this.xe[i].ten).join(", "), tl = loai === "batky" ? "lỗi bất kỳ (máy chọn)" : loai === "sua" ? "sửa" : TEN[loai];
    if (!(+sau) && sau !== "ngaunhien") this.suCoTick(); else this.ghi(sau === "ngaunhien" ? `🎲 Đã hẹn ${tl} cho ${ten} vào lúc ngẫu nhiên trong 60 s tới (không báo trước).` : `⏲ Đã hẹn ${tl} cho ${ten} sau ${sau} s.`);
    return ten;
  };
  P.chonNgauNhien = function (n) { const ds = this.xe.filter(c => !this.coLoi(c) && !c.matSong).map(c => c.i); for (let k = ds.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [ds[k], ds[j]] = [ds[j], ds[k]]; } return ds.slice(0, n); };
  P.suCoTick = function () {
    const L = this.lichSuCo; if (L && L.length) { for (const e of L.slice()) if (this.t >= e.t) { L.splice(L.indexOf(e), 1); this.suCoNgay(e.i, e.loai); } }
    for (const c of this.xe) {
      if (c.loi.honghan && c.loi.honghan.phatHien == null && this.t - c.loi.honghan.t >= 1) {
        this.phatHien(c, "honghan", "động cơ không phản hồi, đứng yên → báo trạm, giao việc cho xe khác. Xe nằm lại thành vật cản.");
        if (!this.giaoLai(c, `${c.ten} hỏng hẳn`)) { /* tuần tra/khám phá tự phủ */ } c.path = null; c.trangThai = "hỏng hẳn – chờ sửa"; }
      if (c.loi.ket30) { const k = c.loi.ket30; if (k.phatHien == null && this.t - k.t >= 4) this.phatHien(c, "ket30", "bánh quay mà xe không nhích (kẹt) → giữ việc, thử thoát…");
        if (this.t - k.t >= 30) { delete c.loi.ket30; this.ghi(`🔓 ${c.ten} tự thoát sau 30 s kẹt → làm tiếp.`); if (c.dich && c.trangThai !== "xong") this.giao(c, c.dich, c.ly); } }
      const mat = c.matSong || this.nhieu;                      // mất liên lạc quá 60 s khi đang làm việc → coi là sự cố
      if (mat && c.tMat60 == null) c.tMat60 = this.t;
      if (mat && this.matLau60 !== false && !c.daGiao60 && c.path && this.t - c.tMat60 > 60) { c.daGiao60 = true; this.giaoLai(c, `📵 ${c.ten} mất liên lạc quá 60 s – trạm coi là sự cố`) || this.ghi(`📵 ${c.ten} mất liên lạc quá 60 s – bầy tự phủ phần việc của nó.`); }
      if (!mat) { c.tMat60 = null; c.daGiao60 = false; }
    }
  };

  /* ---------- tự điều khiển bánh: hỏng hẳn / kẹt 30 s / quét 360° ---------- */
  const oThoat = P.thoatTick;
  P.thoatTick = function (c) {
    const ct = this.d.ctrl, dung = () => { for (const a of c.act) ct[a] = 0; c.lenh = [0, 0]; return true; };
    if (c.loi.honghan) { c.trangThai = "hỏng hẳn – chờ sửa"; return dung(); }
    if (c.loi.ket30) { c.trangThai = "kẹt"; return dung(); }
    if (c.quet) { const Q = c.quet; let d = c.yaw - Q.truoc; d = Math.atan2(Math.sin(d), Math.cos(d)); Q.goc += Math.abs(d); Q.truoc = c.yaw;
      if (Q.goc >= 2 * Math.PI || this.t - Q.t0 > 14) { c.quet = null; c.trangThai = "quét xong"; this.ghi(`🔄 ${c.ten} quét 360° xong (${(this.t - Q.t0).toFixed(1)} s).`); return dung(); }
      const w = 1.4, wl = (-w * VET / 2) / R_BANH, wr = (w * VET / 2) / R_BANH; ct[c.act[0]] = c.loi.dongco ? 0 : wl; ct[c.act[1]] = wl; ct[c.act[2]] = wr; ct[c.act[3]] = wr; c.lenh = [0, w]; c.trangThai = "quét 360°"; return true; }
    return oThoat ? oThoat.call(this, c) : false;
  };
  P.quetXe = function (ds) { for (const c of ds) if (!this.coLoi(c)) { c.path = null; c.quet = { t0: this.t, goc: 0, truoc: c.yaw }; } };

  /* ---------- pin, tốc độ, thời hạn, kẹt lâu ---------- */
  P.datPin = function (i, pct) { const c = this.xe[i]; if (!c) return; c.pin = pct; c.tKtPin = -9; this.ghi(`🔋 Đặt pin ${c.ten} = ${pct} %${this.pinOn === false ? " (mô phỏng pin đang TẮT – bật lên để xe phản ứng)" : ""}.`); };
  P.datVmax = function (v) { this.vNguoi = v; for (const c of this.xe) if (!this.coLoi(c)) c.vcap = v; this.ghi(`🏎 Tốc độ xe tối đa ${v.toFixed(2).replace(".", ",")} m/s (bộ lái ES học ở 0,55 m/s).`); };
  const oKP = P.khoiPhuc; P.khoiPhuc = function (i) { oKP.call(this, i); const c = this.xe[i]; if (c && this.vNguoi) c.vcap = this.vNguoi; };
  const oBo = P.boCuoc;
  P.boCuoc = function (c) {
    if (this.tuanTra || this.veKhiKet === false || !oBo) return oBo && oBo.call(this, c);
    c.nKT = 0; const veNha = c.dich && Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) < 0.3;
    if (veNha) { c.path = null; c.trangThai = "kẹt – cần người gỡ"; this.ghi(`🆘 ${c.ten} kẹt cả trên đường về trạm → đứng yên, báo cần người gỡ.`); return; }
    this.ghi(`🪤 ${c.ten} 24 s không tới gần được đích → bỏ nhiệm vụ, tự về trạm.`); this.giaoLai(c, `${c.ten} bỏ việc vì kẹt`); this.giao(c, c.nha, "về trạm");
  };
  P.thoiHanTick = function () {
    const N = this.nhiemVu; if (!this.thoiHan || !N || N.tXong != null || N.quaHan || this.tuanTra || this.t - N.t0 <= this.thoiHan) return;
    N.quaHan = true; if (this.kp && !this.kp.xong) this.kp.xong = true;
    const ds = this.xe.filter(c => c.path && Math.hypot(c.dich.x - c.nha.x, c.dich.y - c.nha.y) > 0.3);
    this.ghi(`⏱ Quá thời hạn ${Math.round(this.thoiHan / 60)} phút – ${ds.length ? ds.map(c => c.ten).join(", ") + " chưa xong → báo trạm, tự về" : "mọi xe đã xong"}.`);
    for (const c of ds) this.giao(c, c.nha, "về trạm (quá hạn)");
  };

  /* ---------- đồ đạc: lấy khỏi nhà, về chỗ cũ, xáo trộn ---------- */
  const oThay = P.thay; P.thay = function (c, o) { return o && o.an ? false : oThay.call(this, c, o); };
  const oDoi = P.doiDo; P.doiDo = function (id) { const o = this.sc.obstacles.find(q => q.id === id); if (o && o.an) { this.ghi(`⚠ ${o.label} đang bị lấy khỏi nhà – khôi phục trước khi dời.`); return null; }
    if (o && !o.goc) o.goc = { x: o.x, y: o.y, ap: o.approach && { x: o.approach.x, y: o.approach.y } }; return oDoi.call(this, id); };
  P.anDo = function (id, an) {
    const o = this.sc.obstacles.find(q => q.id === id); if (!o || !!o.an === !!an) return false;
    if (an) { o.an = true; this.obs = this.obs.filter(q => q !== o); this.kgGeom(o.gid ?? -1, XA + 40, XA + (o.gid || 0) * 0.01); this.ghi(`🗑 Lấy ${o.label} khỏi nhà. Robot không được báo – vẫn nhớ chỗ cũ cho tới khi tự thấy.`); this.kgBao(o, `${o.label} không còn ở đây`); }
    else { o.an = false; this.obs.push(o); this.kgGeom(o.gid ?? -1, o.x, o.y); this.ghi(`↩ Trả ${o.label} về nhà.`); this.kgBao(o, `${o.label} đã có lại`); }
    this.kgv++; return true;
  };
  P.veChoCu = function (id) { const o = this.sc.obstacles.find(q => q.id === id); if (!o || !o.goc) return false; o.x = o.goc.x; o.y = o.goc.y; if (o.goc.ap) o.approach = o.goc.ap; o.goc = null; o.moved = false;
    if (!o.an) this.kgGeom(o.gid ?? -1, o.x, o.y); this.ghi(`↩ ${o.label} về chỗ cũ.`); this.kgBao(o, `${o.label} đã về chỗ cũ`); return true; };
  P.traLaiTatCa = function () { let n = 0; for (const o of this.sc.obstacles) { if (o.an) { this.anDo(o.id, false); n++; } if (o.goc) { this.veChoCu(o.id); n++; } } if (!n) this.ghi("Không có đồ nào bị dời/lấy đi."); };
  P.xaoTron = function (n = 3) { const M = (this.H.MOVABLE && this.H.MOVABLE.length ? this.H.MOVABLE : this.sc.obstacles.filter(o => o.id).map(o => o.id)).filter(id => { const o = this.sc.obstacles.find(q => q.id === id); return o && !o.an; });
    const ds = M.slice().sort(() => Math.random() - 0.5).slice(0, n); let ok = 0; for (const id of ds) if (this.doiDo(id)) ok++; this.ghi(`🔀 Xáo trộn: dời ${ok} món. Robot chỉ biết khi tự nhìn thấy.`); };
  const oDen = P.denNoi;
  P.denNoi = function (c) {                          // tới chỗ của một đồ đã bị lấy đi → báo, xoá nhớ, tự về trạm (tự thu hồi như bản Nhà)
    const o = this.sc.obstacles.find(q => q.an && q.label && c.ly && c.ly.indexOf(q.label) >= 0 && q.approach && Math.hypot(q.approach.x - c.x, q.approach.y - c.y) < 0.9);
    if (o && !this.tuanTra) { this.ghi(`↩ ${c.ten} tới chỗ ${o.label} nhưng không thấy (đã bị lấy đi) → xoá trí nhớ, báo trạm, tự về.`); delete this.triNho[o.id]; this.luuNho && this.luuNho(); this.giao(c, c.nha, "về trạm"); return true; }
    return oDen ? oDen.call(this, c) : false;
  };

  /* ---------- cảnh giới: chế độ & chu kỳ ---------- */
  const oBat = P.batTuanTra;
  P.batTuanTra = function () { oBat.call(this); if (this.tt) { this.tt.period = this.ttChuKy || 30; this.tt.cheDo = this.ttCheDo || "thichnghi"; this.tt.them = {};
    this.ghi(`🛡 Chế độ: ${this.tt.cheDo === "codinh" ? "cố định theo vùng (xe nào lo vùng nấy; hỏng/mất sóng → xe gần nhất nhận thêm vùng)" : "thích nghi (chỗ lâu chưa xem hút xe tới)"}, chu kỳ ${this.tt.period} s.`); } };
  P.ttChoPhep = function (c) {                       // chế độ cố định: chỉ vùng mình + vùng nhận thêm
    const M = this.tt; if (!M || M.cheDo !== "codinh") return null; const s = new Set(M.vung[c.i] || []);
    for (const [k, ai] of Object.entries(M.them || {})) if (ai === c.i) (M.vung[k] || []).forEach(q => s.add(q)); return s;
  };
  const oTT = P.ttTick;
  P.ttTick = function () {
    oTT.call(this); const M = this.tt; if (!this.tuanTra || !M || M.cheDo !== "codinh") return;
    for (const o of this.xe) { const vang = this.coLoi(o) || o.pinMode || ((o.matSong || this.nhieu) && o.tMat60 != null && this.t - o.tMat60 > 20), dangNhan = M.them[o.i];
      if (vang && dangNhan == null && (M.vung[o.i] || []).length) { const ai = this.xe.filter(x => x !== o && !this.coLoi(x) && !x.pinMode && !x.matSong).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0];
        if (ai) { M.them[o.i] = ai.i; this.ghi(`🛡 ${o.ten} ${this.coLoi(o) ? "hỏng" : o.pinMode ? "đi sạc" : "mất liên lạc > 20 s"} → ${ai.ten} nhận thêm vùng ${M.vung[o.i].map(q => this.H.ROOMS[q].name).join(", ")}.`); } }
      if (!vang && dangNhan != null) { delete M.tiep; delete M.them[o.i]; this.ghi(`🛡 ${o.ten} quay lại → nhận lại vùng của mình.`); } }
  };

  /* ---------- lệnh chữ: quét, sự cố, mất sóng, sửa ---------- */
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  const oLenh = P.lenhMot;
  P.lenhMot = function (txt) {                       // một bước lệnh (cả lệnh đơn lẫn từng bước của chuỗi)
    const n = this._vietLai ? this._vietLai(txt) : norm(txt), mr = n.match(/\br(\d)\b/), c = mr ? this.xe[+mr[1] - 1] : null;
    { /* tuần tra có chu kỳ: “cả bầy cảnh giới mỗi ba giây”, “tất cả tuần tra mỗi 3s”, “canh gác 1 phút một lần” */
      if (/\btuan tra\b/.test(n)) { const m = n.match(/(?:moi|cach|chu ky|sau)\s*(\d+)\s*giay\b/) || n.match(/\b(\d+)\s*giay\s*(?:mot lan|1 lan|mot vong|moi lan)\b/);
        if (/\b(co dinh|theo vung|chia vung)\b/.test(n)) this.ttCheDo = "codinh"; else if (/\bthich nghi\b/.test(n)) this.ttCheDo = "thichnghi";
        if (m) { const k = Math.max(3, Math.min(600, +m[1])); this.ttChuKy = k; if (this.tuanTra && this.tt) { this.tt.period = k; this.ghi(`🛡 Đổi chu kỳ cảnh giới: mỗi ${k} s.`); return `Đổi chu kỳ cảnh giới: mỗi ${k} giây.`; } const tl = oLenh.call(this, "tuan tra"); return `${tl} · chu kỳ mỗi ${k} giây.`; } }
      if (/^(quet|quay 1 vong|quay mot vong|quay 360)\b|\bquet\b/.test(n) && !/ban do/.test(n)) { const ds = c ? [c] : this.xe.filter(x => !this.coLoi(x)); this.quetXe(ds); return `${c ? c.ten : "Cả bầy"} quét 360° tại chỗ.`; }
      const m = n.match(/su co ngau nhien\s*(\d)?/); if (m) { const ds = this.chonNgauNhien(+(m[1] || 1)); this.henSuCo(ds, "batky", 0); return `Gây lỗi bất kỳ cho ${ds.map(i => this.xe[i].ten).join(", ") || "(không còn xe khoẻ)"}.`; }
      if (c && /mat song|cat song|mat lien lac/.test(n)) { this.suCoNgay(c.i, "matsong"); return `${c.ten} mất sóng (vẫn chạy).`; }
      if (c && /hong han|hu han|chet may/.test(n)) { this.suCoNgay(c.i, "honghan"); return `${c.ten} hỏng hẳn.`; }
      if (c && /\bket\b/.test(n) && !/ket banh/.test(n)) { this.suCoNgay(c.i, "ket30"); return `${c.ten} bị kẹt 30 giây.`; }
      if (c && /\bsua\b|khoi phuc|co song lai/.test(n) && c.matSong && !this.coLoi(c)) { this.suCoNgay(c.i, "sua"); return `${c.ten} có sóng lại.`; }
      if (/gay nhieu|tat (het |toan bo )?song/.test(n)) { this.datNhieu(true); return "Đã gây nhiễu toàn bộ sóng."; }
      if (/het nhieu|bat (lai )?song/.test(n)) { this.datNhieu(false); return "Sóng đã trở lại."; }
    }
    return oLenh.call(this, txt);
  };

  const oTick = P.moRongTick;
  P.moRongTick = function () { if (oTick) oTick.call(this); this.suCoTick(); this.thoiHanTick(); };
  root.KichBanHN = { TEN };
})(typeof self !== "undefined" ? self : globalThis);
