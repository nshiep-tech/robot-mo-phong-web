"""THOÁT KẸT (mục 17) – NGUYỄN SỸ HIỆP, ICTU. Chép logic web/honhat-mo-rong.js (thoatTick):
phát hiện bằng QUÃNG DỊCH CHUYỂN THẬT (4 s < 8 cm, hoặc 12 s quanh quẩn < 30 cm) → lùi thẳng / tiến ra khỏi hốc → xoay về hướng trống
→ xoay không nổi thì quay CHỮ K → tiến 0,3 m → tìm đường mới, tránh chỗ kẹt 25 s. > 3 lần / 60 s → KẸT CỨNG: dừng, báo người, 20 s sau thử lại."""
import math


class ThoatKet:
    def __init__(self):
        self.ls = []; self.pha = None; self.t0 = 0; self.yaw0 = 0; self.x0 = self.y0 = 0; self.huong = None
        self.ket = None; self.lanLs = []; self.cung = False; self.tThuLai = 0; self.tHet = -99; self.tGiao = -99; self.tranh = []

    def doi_dich(self, t): self.tGiao = t; self.ls = []

    def bat_dau(self, x, y, yaw, L, t, ly):
        self.lanLs = [q for q in self.lanLs if t - q < 60] + [t]
        self.ket = dict(t0=self.ket["t0"] if self.ket else t, x=x, y=y, lan=len(self.lanLs), ly=ly)
        if len(self.lanLs) > 3 and "người" not in ly: self.cung = True; self.tThuLai = t + 20; self.pha = None; return "cung"
        self.pha = "lui" if L[6] > 0.2 else "tienthang" if L[0] > 0.25 else "xoay"; self._doi(self.pha, x, y, yaw, t); self.huong = None; return "thoat"

    def _doi(self, p, x, y, yaw, t): self.pha = p; self.t0 = t; self.yaw0 = yaw; self.x0, self.y0 = x, y

    def phai_thoat(self, x, y, t, dang_di, gan_dich):
        """Gọi mỗi nhịp. Trả lý do nếu cần bắt đầu thoát."""
        if not self.ls or t - self.ls[-1][0] >= 0.5: self.ls.append((t, x, y)); self.ls = self.ls[-26:]
        self.tranh = [q for q in self.tranh if t - q[2] < 25]
        if self.ket and not self.pha and math.hypot(x - self.ket["x"], y - self.ket["y"]) > 0.6: self.ket = None
        if not dang_di or self.pha or self.cung or t - self.tHet < 3 or t - self.tGiao < 4: return None
        def tim(dt):
            for q in reversed(self.ls):
                if t - q[0] >= dt: return q
        a4, a12 = tim(4), tim(12)
        if a4 and math.hypot(x - a4[1], y - a4[2]) < 0.08: return "4 s không nhích được 8 cm"   # cả khi gần đích (<0,5 m): trước 02/01/2027 bỏ qua → xe tì vào góc vật sát đích mãi
        if a12 and not gan_dich and t - self.tGiao > 12 and math.hypot(x - a12[1], y - a12[2]) < 0.3 and any(math.hypot(q[1] - x, q[2] - y) > 0.1 for q in self.ls[-24:]): return "12 s loanh quanh một chỗ"

    def buoc(self, x, y, yaw, L, t, dich_ke):
        """Đang thoát → (v, ω); thoát xong → 'xong'; không thoát → None."""
        if self.cung:
            if t < self.tThuLai: return (0.0, 0.0)
            self.cung = False; self.lanLs = []; self.bat_dau(x, y, yaw, L, t, "tự thử lại")
        if not self.pha: return None
        dt = t - self.t0; v = w = 0.0; sauTrong = L[6] > 0.2; truocTrong = L[0] > 0.25
        if self.pha == "lui":
            trai = min(L[1], L[2], L[3]); phai = min(L[9], L[10], L[11]); v = -0.13; w = (1.4 if L[7] > 0.15 else 0) if trai < phai else (-1.4 if L[5] > 0.15 else 0)
            if L[6] < 0.12 or dt > 1.1: self._doi("xoay", x, y, yaw, t)
        elif self.pha == "tienthang":
            v = 0.13
            if L[0] < 0.14 or dt > 1.6 or math.hypot(x - self.x0, y - self.y0) > 0.22: self._doi("xoay", x, y, yaw, t)
        elif self.pha in ("xoay", "k"):
            if self.huong is None:
                gd = math.atan2(dich_ke[1] - y, dich_ke[0] - x) if dich_ke else yaw; best = -1e9
                for s in range(12):
                    a = yaw + s * math.pi / 6; d = min(L[s], 2.0); diem = d + 0.6 * math.cos(a - gd)
                    if d > 0.35 and diem > best: best = diem; self.huong = a
                if self.huong is None: self.huong = yaw + math.pi
            e = math.atan2(math.sin(self.huong - yaw), math.cos(self.huong - yaw))
            if self.pha == "xoay":
                w = max(-2.2, min(2.2, 4 * e))
                if abs(e) < 0.25: self._doi("tien", x, y, yaw, t)
                elif dt > 1.0 and abs(math.atan2(math.sin(yaw - self.yaw0), math.cos(yaw - self.yaw0))) < 0.12: h = self.huong; self._doi("k", x, y, yaw, t); self.huong = h
            else:
                seg = int(dt / 0.7); lui = (sauTrong or not truocTrong) if seg % 2 == 0 else (not truocTrong and sauTrong)
                v = (-0.1 if L[6] > 0.13 else 0) if lui else (0.1 if L[0] > 0.15 else 0); w = math.copysign(1.8, e or 1)
                if abs(e) < 0.3 or dt > 6: self._doi("tien", x, y, yaw, t)
        else:
            e = math.atan2(math.sin((self.huong or yaw) - yaw), math.cos((self.huong or yaw) - yaw)); w = 3 * e
            chan = L[0] < 0.13 if abs(e) < 0.3 else min(L[0], L[1], L[11]) < 0.13; v = 0 if chan else 0.16
            if math.hypot(x - self.x0, y - self.y0) > 0.3 or dt > 2.5 or (v == 0 and dt > 0.3):
                k = self.ket or dict(x=self.x0, y=self.y0); self.tranh.append((k["x"], k["y"], t)); self.pha = None; self.tHet = t; self.ls = []; return "xong"
        return (v, w)
