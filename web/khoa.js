/* CỔNG ĐĂNG NHẬP – TS. NGUYỄN SỸ HIỆP, ICTU. Nạp ĐẦU TIÊN trong <head> của mọi trang.
   Không lưu mật khẩu: chỉ lưu muối + PBKDF2-SHA256 của "tên\0mật khẩu". Cấu hình (bật/tắt cổng, danh sách tài khoản, số phiên)
   đọc từ khoa-cau-hinh.json – chỉnh bằng trang quản trị quantri.html. Đăng nhập đúng → nhớ 30 ngày trên máy này.
   Mất mạng/không đọc được tệp cấu hình → dùng bản đã lưu lần trước (hoặc bản mặc định bên dưới).
   LƯU Ý: GitHub Pages là trang tĩnh công khai; cổng này chặn người xem thông thường, KHÔNG thay được bảo mật phía máy chủ
   (người rành kỹ thuật vẫn đọc được tệp trong kho mã công khai). */
(function () {
  "use strict";
  var KHOA_LS = "rbd.dn", CFG_LS = "rbd.cfg", NGAY = 30;
  var MACDINH = { phien: 1, bat: true, tai_khoan: [{ ten: "onegreenfly", muoi: "229ba9d1e32f58e3387d31cd4b7d7263", bam: "a6dfa7e98e0948d9eba5ad4acba44c529423723f7f57c37badf557f688be2717", vong: 150000 }], quan_tri: null };
  var DUONG = "khoa-cau-hinh.json"; try { DUONG = new URL("khoa-cau-hinh.json", document.currentScript.src).href; } catch (e) {}
  function docCfg() { try { var c = JSON.parse(localStorage.getItem(CFG_LS) || "null"); if (c && c.tai_khoan) return c; } catch (e) {} return MACDINH; }
  function dsTK(c) { return (c.tai_khoan || []).concat(c.quan_tri ? [c.quan_tri] : []); }
  function hopLe(c) {                                       // cổng tắt, hoặc đã đăng nhập còn hạn, đúng phiên, tài khoản còn tồn tại
    if (c.bat === false) return true;
    try { var v = JSON.parse(localStorage.getItem(KHOA_LS) || "null");
      return !!(v && (v.p == null ? 1 : v.p) === c.phien && Date.now() < v.h && dsTK(c).some(function (a) { return a.bam === v.b; })); } catch (e) { return false; } }
  var cfg = docCfg(), dangKhoa = false;
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function tuHex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function bam(a, ten, mk) { var e = new TextEncoder();
    return crypto.subtle.importKey("raw", e.encode(ten + "\0" + mk), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", salt: tuHex(a.muoi), iterations: a.vong || 150000, hash: "SHA-256" }, k, 256); }).then(hex); }
  function dung(ten, mk) {                                  // thử lần lượt các tài khoản; trả về tài khoản khớp hoặc null
    var ds = dsTK(cfg).slice(0, 12), i = 0;
    return (function thu() { if (i >= ds.length) return Promise.resolve(null); var a = ds[i++];
      return bam(a, ten, mk).then(function (h) { return h === a.bam ? a : thu(); }); })(); }
  function ve() {
    if (!dangKhoa || document.getElementById("khoaCong")) return;
    var d = document.createElement("div"); d.id = "khoaCong";
    d.innerHTML = '<style>#khoaCong{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#F3F5F9;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}#khoaCong form{background:#fff;border:1px solid #D9DFE8;border-top:4px solid #8B1A1A;border-radius:14px;box-shadow:0 10px 40px rgba(11,37,69,.12);padding:22px;width:100%;max-width:360px}#khoaCong h1{font-size:18px;margin:0 0 2px;color:#0B2545}#khoaCong .n{font-size:12.5px;color:#55627A;margin:0 0 16px;line-height:1.45}#khoaCong label{display:block;font-size:13px;font-weight:600;color:#0B2545;margin:10px 0 4px}#khoaCong input{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #CBD2DC;border-radius:10px;padding:0 12px;font-size:16px}#khoaCong button{margin-top:16px;width:100%;min-height:46px;border:0;border-radius:10px;background:#8B1A1A;color:#fff;font-size:16px;font-weight:700;cursor:pointer}#khoaCong .l{color:#B30E15;font-size:13px;min-height:18px;margin-top:8px}#khoaCong .c{display:flex;gap:6px;align-items:center;font-weight:400;margin-top:12px}#khoaCong .c input{width:auto;min-height:0}</style>'
      + '<form autocomplete="on"><h1>🔒 ROBOT LINK – Phòng thí nghiệm robot bầy</h1><p class="n"><b>NGUYỄN SỸ HIỆP</b> · Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên</p>'
      + '<label for="khTen">Tên đăng nhập</label><input id="khTen" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" required>'
      + '<label for="khMk">Mật khẩu</label><input id="khMk" name="password" type="password" autocomplete="current-password" required>'
      + '<label class="c"><input type="checkbox" id="khNho" checked> Nhớ trên máy này 30 ngày</label><button type="submit">Đăng nhập</button><div class="l" id="khLoi" role="alert"></div></form>';
    document.body.appendChild(d);
    var f = d.querySelector("form"); setTimeout(function () { d.querySelector("#khTen").focus(); }, 50);
    f.onsubmit = function (ev) { ev.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = "Đang kiểm tra…";
      dung(d.querySelector("#khTen").value.trim(), d.querySelector("#khMk").value).then(function (tk) {
        if (!tk) { d.querySelector("#khLoi").textContent = "Sai tên đăng nhập hoặc mật khẩu."; b.disabled = false; b.textContent = "Đăng nhập"; return; }
        try { localStorage.setItem(KHOA_LS, JSON.stringify({ b: tk.bam, p: cfg.phien, h: Date.now() + (d.querySelector("#khNho").checked ? NGAY : 0.5) * 864e5 })); } catch (e) {}
        mo(); if (window.parent === window) location.reload(); });
    };
  }
  function khoa() {
    if (dangKhoa) return; dangKhoa = true;
    var st = document.createElement("style"); st.id = "khoaAn"; st.textContent = "html.khoa body>*:not(#khoaCong){display:none!important}html.khoa body{background:#F3F5F9!important}";
    document.documentElement.classList.add("khoa"); (document.head || document.documentElement).appendChild(st);
    if (document.body) ve(); else document.addEventListener("DOMContentLoaded", ve); }
  function mo() { dangKhoa = false; document.documentElement.classList.remove("khoa"); var c = document.getElementById("khoaCong"); if (c) c.remove(); var s = document.getElementById("khoaAn"); if (s) s.remove(); }
  if (!hopLe(cfg)) khoa();
  // cập nhật cấu hình mới nhất từ máy chủ (bật/tắt cổng, đổi mật khẩu, đăng xuất mọi thiết bị có hiệu lực ngay khi tải được)
  try { fetch(DUONG + "?v=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
    if (!c || !c.tai_khoan) return; try { localStorage.setItem(CFG_LS, JSON.stringify(c)); } catch (e) {} cfg = c; var ok = hopLe(c);
    if (ok && dangKhoa) { mo(); if (window.parent === window) location.reload(); } else if (!ok && !dangKhoa) khoa(); }).catch(function () {}); } catch (e) {}
  window.dangXuat = function () { try { localStorage.removeItem(KHOA_LS); } catch (e) {} location.reload(); };
})();
