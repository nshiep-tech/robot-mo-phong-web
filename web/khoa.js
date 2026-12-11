/* CỔNG ĐĂNG NHẬP – TS. NGUYỄN SỸ HIỆP, ICTU. Nạp ĐẦU TIÊN trong <head> của mọi trang.
   Không lưu mật khẩu: chỉ lưu muối + PBKDF2-SHA256 (150 000 vòng) của "tên\0mật khẩu". Đăng nhập đúng → nhớ 30 ngày trên máy này.
   LƯU Ý: GitHub Pages là trang tĩnh công khai; cổng này chặn người xem thông thường, KHÔNG thay được bảo mật phía máy chủ
   (người rành kỹ thuật vẫn đọc được tệp trong kho mã công khai). */
(function () {
  "use strict";
  var MUOI = "229ba9d1e32f58e3387d31cd4b7d7263", BAM = "a6dfa7e98e0948d9eba5ad4acba44c529423723f7f57c37badf557f688be2717", VONG = 150000, KHOA_LS = "rbd.dn", NGAY = 30;
  try { var v = JSON.parse(localStorage.getItem(KHOA_LS) || "null"); if (v && v.b === BAM && Date.now() < v.h) return; } catch (e) {}
  var st = document.createElement("style"); st.id = "khoaAn"; st.textContent = "html.khoa body>*:not(#khoaCong){display:none!important}html.khoa body{background:#F3F5F9!important}";
  document.documentElement.classList.add("khoa"); (document.head || document.documentElement).appendChild(st);
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function tuHex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function dung(ten, mk) { var e = new TextEncoder();
    return crypto.subtle.importKey("raw", e.encode(ten + "\0" + mk), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", salt: tuHex(MUOI), iterations: VONG, hash: "SHA-256" }, k, 256); }).then(function (b) { return hex(b) === BAM; }); }
  function ve() {
    if (document.getElementById("khoaCong")) return;
    var d = document.createElement("div"); d.id = "khoaCong";
    d.innerHTML = '<style>#khoaCong{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#F3F5F9;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}#khoaCong form{background:#fff;border:1px solid #D9DFE8;border-top:4px solid #8B1A1A;border-radius:14px;box-shadow:0 10px 40px rgba(11,37,69,.12);padding:22px;width:100%;max-width:360px}#khoaCong h1{font-size:18px;margin:0 0 2px;color:#0B2545}#khoaCong .n{font-size:12.5px;color:#55627A;margin:0 0 16px;line-height:1.45}#khoaCong label{display:block;font-size:13px;font-weight:600;color:#0B2545;margin:10px 0 4px}#khoaCong input{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #CBD2DC;border-radius:10px;padding:0 12px;font-size:16px}#khoaCong button{margin-top:16px;width:100%;min-height:46px;border:0;border-radius:10px;background:#8B1A1A;color:#fff;font-size:16px;font-weight:700;cursor:pointer}#khoaCong .l{color:#B30E15;font-size:13px;min-height:18px;margin-top:8px}#khoaCong .c{display:flex;gap:6px;align-items:center;font-weight:400;margin-top:12px}#khoaCong .c input{width:auto;min-height:0}</style>'
      + '<form autocomplete="on"><h1>🔒 ROBOT LINK – Phòng thí nghiệm robot bầy</h1><p class="n"><b>NGUYỄN SỸ HIỆP</b> · Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên</p>'
      + '<label for="khTen">Tên đăng nhập</label><input id="khTen" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" required>'
      + '<label for="khMk">Mật khẩu</label><input id="khMk" name="password" type="password" autocomplete="current-password" required>'
      + '<label class="c"><input type="checkbox" id="khNho" checked> Nhớ trên máy này 30 ngày</label><button type="submit">Đăng nhập</button><div class="l" id="khLoi" role="alert"></div></form>';
    document.body.appendChild(d);
    var f = d.querySelector("form"); setTimeout(function () { d.querySelector("#khTen").focus(); }, 50);
    f.onsubmit = function (ev) { ev.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = "Đang kiểm tra…";
      dung(d.querySelector("#khTen").value.trim(), d.querySelector("#khMk").value).then(function (ok) {
        if (!ok) { d.querySelector("#khLoi").textContent = "Sai tên đăng nhập hoặc mật khẩu."; b.disabled = false; b.textContent = "Đăng nhập"; return; }
        try { localStorage.setItem(KHOA_LS, JSON.stringify({ b: BAM, h: Date.now() + (d.querySelector("#khNho").checked ? NGAY : 0.5) * 864e5 })); } catch (e) {}
        document.documentElement.classList.remove("khoa"); d.remove(); var s2 = document.getElementById("khoaAn"); if (s2) s2.remove();
        if (window.parent === window) location.reload(); });
    };
  }
  if (document.body) ve(); else document.addEventListener("DOMContentLoaded", ve);
  window.dangXuat = function () { try { localStorage.removeItem(KHOA_LS); } catch (e) {} location.reload(); };
})();
