#!/usr/bin/env python3
"""ROBOT XE XÍCH PI 4 – chương trình chính
NGUYỄN SỸ HIỆP – Trường ĐH Công nghệ Thông tin và Truyền thông, ĐH Thái Nguyên

Chạy:   python3 robot.py              (trên Pi, xe thật)
        python3 robot.py --gia-lap    (trên máy tính, xe ảo – thử trước)
Ra lệnh: gõ vào cửa sổ dòng lệnh, hoặc mở trình duyệt điện thoại: http://<địa chỉ Pi>:8080

Các lớp (giống lab mô phỏng): 1 hiểu lệnh → 2 nhiệm vụ (chuỗi lệnh) → 4 định vị (encoder + MPU6050)
→ 7 lái: bộ não PPO + lớp an toàn + lớp gỡ kẹt → 9 phần cứng. Thêm: tự về đế sạc khi pin < 10 %.
"""
import sys, time, math, re, json, threading, unicodedata, os
import cau_hinh as C
from bo_nao import BoNao, quan_sat
from dinh_vi import DinhVi
from go_ket import GoKet

os.chdir(os.path.dirname(os.path.abspath(__file__)))


def khong_dau(s):
    s = unicodedata.normalize("NFD", s.lower()).replace("đ", "d")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").strip()


def tach_buoc(text):
    return [b.strip() for b in re.split(r",|;|→|\brồi\b|\bsau đó\b|\btiếp theo\b", text) if b.strip()]


class Robot:
    def __init__(self, gia_lap):
        from phan_cung import PhanCungThat, PhanCungGiaLap
        self.hw = PhanCungGiaLap() if gia_lap else PhanCungThat()
        self.nao = BoNao(C.BO_NAO); self.dv = DinhVi(); self.gk = GoKet()
        self.dich = None; self.hang = []; self.viec = "Chờ lệnh"; self.nhat_ky = []; self.lenh_truoc = (0.0, 0.0)
        self.chay = True; self.khoa = threading.Lock(); self.pin = (None, None); self.ve_sac = False; self.sieu_am = C.SIEU_AM_TAM
        self.quay_den = None; self.cho_den = None; self.lenh_cu = None
        self.noi(f"Đã nạp bộ não: {self.nao.ten}")

    def noi(self, s):
        print(time.strftime("%H:%M:%S"), s, flush=True); self.nhat_ky = (self.nhat_ky + [time.strftime("%H:%M:%S ") + s])[-30:]

    # ---------------- lớp 1–2: hiểu lệnh, chuỗi lệnh
    def lenh(self, text):
        with self.khoa:
            t = khong_dau(text)
            if re.match(r"^(dung|stop|huy)\b", t): self.hang = []; self.dich = None; self.quay_den = None; self.cho_den = None; self.viec = "Dừng"; self.noi("■ Dừng."); return True
            buoc = tach_buoc(text)
            if not all(self._hieu(b) for b in buoc): self.noi(f"Chưa hiểu: “{text}”"); return False
            self.hang = buoc; self.lenh_cu = text; self.dich = None; self.quay_den = None; self.cho_den = None; self.gk.dat_lai()
            self.noi(f"Nhận lệnh {len(buoc)} bước: " + " → ".join(buoc)); self._buoc_ke(); return True

    def _hieu(self, b):
        t = khong_dau(b); so = lambda: float(re.findall(r"-?\d+(?:[.,]\d+)?", t)[0].replace(",", "."))
        m = re.match(r"^(?:toi|den|di toi|di den)\s+(-?\d+(?:[.,]\d+)?)\s*[ ,;xy]*\s*(-?\d+(?:[.,]\d+)?)", t)
        if m: return ("toi", float(m.group(1).replace(",", ".")), float(m.group(2).replace(",", ".")))
        if re.match(r"^(tien|di thang)\b", t) and re.search(r"\d", t): return ("tien", so())
        if re.match(r"^lui\b", t) and re.search(r"\d", t): return ("tien", -so())
        if re.match(r"^(quay|re)\s+(trai|phai)", t): return ("quay", (1 if "trai" in t else -1) * (so() if re.search(r"\d", t) else 90))
        if re.match(r"^(cho|nghi|doi)\b", t): return ("cho", so() if re.search(r"\d", t) else 2)
        if re.match(r"^(ve tram|quay ve tram|ve sac|di sac|ve de)\b", t): return ("toi", *C.TRAM)
        if re.match(r"^(quet|quay mot vong|quay 1 vong)\b", t): return ("quay", 360)
        return None

    def _buoc_ke(self):
        if not self.hang: self.viec = "Xong – chờ lệnh"; return
        b = self.hang.pop(0); k = self._hieu(b); p = self.dv
        if k[0] == "toi": self.dich = (k[1], k[2])
        elif k[0] == "tien": self.dich = (p.x + k[1] * math.cos(p.yaw), p.y + k[1] * math.sin(p.yaw))
        elif k[0] == "quay": self.quay_den = [math.radians(k[1]), 0.0]
        elif k[0] == "cho": self.cho_den = time.time() + k[1]
        self.viec = b; self.noi("▶ " + b)

    # ---------------- vòng điều khiển 10 Hz
    def vong(self):
        dt = 1.0 / C.TAN_SO; t_cu = time.time(); mat_sonar = 0.0
        while self.chay:
            t0 = time.time(); d_t = t0 - t_cu; t_cu = t0
            self.dv.cap_nhat(self.hw.xung(), self.hw.gyro_z(), d_t)
            s = self.hw.sieu_am()
            if s is None: mat_sonar += d_t
            else: mat_sonar = 0.0; self.sieu_am = s
            if int(t0) != int(t0 - d_t): self.pin = self.hw.pin(); self._kiem_pin()
            with self.khoa: v, w = self._lai(mat_sonar)
            # lớp an toàn: vật gần < 15 cm thì cấm tiến (lùi/quay vẫn được)
            if v > 0 and self.sieu_am < C.DUNG_AN_TOAN: v = 0.0
            self.lenh_truoc = (v, w)
            ty = C.GIOI_HAN_TOC_DO * C.VMAX / C.V_NAO                    # thu nhỏ đều cả tiến lẫn quay theo tốc độ xe thật
            v_m, w_r = v * C.V_NAO * ty, w * C.W_NAO * ty                # m/s, rad/s
            vt, vp = v_m - w_r * C.B_HIEU_DUNG / 2, v_m + w_r * C.B_HIEU_DUNG / 2
            self.hw.chay(vt / C.VMAX, vp / C.VMAX)
            time.sleep(max(0.0, dt - (time.time() - t0)))
        self.hw.tat()

    def _lai(self, mat_sonar):
        p = self.dv
        if mat_sonar > C.MAT_KET_NOI_DUNG: self.viec = "⚠ Mất tín hiệu siêu âm – dừng"; return 0.0, 0.0
        if self.cho_den:
            if time.time() < self.cho_den: return 0.0, 0.0
            self.cho_den = None; self._buoc_ke(); return 0.0, 0.0
        if self.quay_den:
            goc, da = self.quay_den; da += p.w / C.TAN_SO; self.quay_den[1] = da; con = goc - da
            if abs(con) < 0.06: self.quay_den = None; self._buoc_ke(); return 0.0, 0.0
            return 0.0, max(-0.6, min(0.6, 1.5 * con)) if abs(con) > 0.3 else 0.25 * math.copysign(1, con)
        if not self.dich: return 0.0, 0.0
        kc, goc = p.toi(*self.dich)
        if kc < C.TOI_DICH:
            self.noi(f"✔ Tới ({self.dich[0]:.2f}, {self.dich[1]:.2f}) m"); self.dich = None
            if self.ve_sac and math.hypot(p.x - C.TRAM[0], p.y - C.TRAM[1]) < 0.3: self.viec = "🔌 Ở đế sạc – chờ sạc đầy"; self.ve_sac = "dang_sac"; return 0.0, 0.0
            self._buoc_ke(); return 0.0, 0.0
        g = self.gk.buoc(p, self.sieu_am)
        if g is not None: self.viec = "🧩 Gỡ kẹt: " + {"lui": "lùi ngắn", "quet": "quay quét tìm chỗ thoáng", "xoay": "xoay về hướng thoáng", "ra": "chạy ra chỗ thoáng"}[self.gk.che_do]; return g
        goc = self.gk.lai_huong_dich(goc, kc, p)
        o = quan_sat(self.sieu_am, C.SIEU_AM_TAM, kc, goc, p.w, p.v_trai, p.v_phai, max(0.05, C.VMAX), self.lenh_truoc)
        return self.nao.hanh_dong(o)

    # ---------------- pin & đế sạc
    def _kiem_pin(self):
        v, pt = self.pin
        if pt is None: return
        if self.ve_sac == "dang_sac":
            if pt >= 99: self.noi("✅ Sạc đầy → làm tiếp lệnh cũ"); self.ve_sac = False; self.lenh_cu and self.lenh(self.lenh_cu)
            return
        if not self.ve_sac and pt < C.PIN_VE_SAC:
            self.noi(f"🔋 Pin {pt:.0f} % < {C.PIN_VE_SAC} % → về đế sạc"); cu = self.lenh_cu
            self.lenh("về sạc"); self.lenh_cu = cu; self.ve_sac = True

    def trang_thai(self):
        p = self.dv
        return {"x": round(p.x, 2), "y": round(p.y, 2), "huong": round(math.degrees(p.yaw)), "sieu_am": round(self.sieu_am, 2),
                "pin": None if self.pin[1] is None else round(self.pin[1]), "dien_ap": None if self.pin[0] is None else round(self.pin[0], 2),
                "viec": self.viec, "nhat_ky": self.nhat_ky[-12:], "nao": self.nao.ten, "quang_duong": round(p.quang_duong, 2)}


# ---------------- bảng điều khiển trên điện thoại (không cần cài thêm thư viện)
TRANG = open("bang_dieu_khien.html", encoding="utf-8").read() if os.path.exists("bang_dieu_khien.html") else "<h1>Thiếu bang_dieu_khien.html</h1>"


def chay_web(rb):
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _gui(self, code, body, kieu):
            b = body.encode("utf-8"); self.send_response(code); self.send_header("Content-Type", kieu); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        def do_GET(self):
            if self.path.startswith("/trang_thai"): self._gui(200, json.dumps(rb.trang_thai(), ensure_ascii=False), "application/json; charset=utf-8")
            else: self._gui(200, TRANG, "text/html; charset=utf-8")
        def do_POST(self):
            n = int(self.headers.get("Content-Length", 0)); text = self.rfile.read(n).decode("utf-8")
            ok = rb.lenh(text); self._gui(200, json.dumps({"ok": ok}), "application/json")
    srv = ThreadingHTTPServer(("0.0.0.0", C.CONG_WEB), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    rb.noi(f"Bảng điều khiển: http://<địa chỉ Pi>:{C.CONG_WEB}")


if __name__ == "__main__":
    rb = Robot("--gia-lap" in sys.argv)
    chay_web(rb)
    th = threading.Thread(target=rb.vong, daemon=True); th.start()
    try:
        if "--giu" in sys.argv:                       # chạy nền (systemd): chỉ ra lệnh qua bảng điều khiển web
            while True: time.sleep(1)
        print("Gõ lệnh, ví dụ: tiến 1 | quay trái 90 | tới 1.5 0.5 rồi về trạm | dừng | thoát")
        for dong in sys.stdin:
            if khong_dau(dong) in ("thoat", "exit", "quit"): break
            if dong.strip(): rb.lenh(dong.strip())
    except KeyboardInterrupt: pass
    finally:
        rb.chay = False; th.join(timeout=2); rb.hw.tat(); print("Đã dừng động cơ.")
