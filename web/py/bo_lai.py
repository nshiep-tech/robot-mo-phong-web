"""BỘ LÁI ĐÃ HUẤN LUYỆN (mục 16) – NGUYỄN SỸ HIỆP, ICTU.
Chép NGUYÊN công thức tầng lái của web/honhat.js (dieuKhien) với 4 tham số học bằng ES trên MuJoCo:
  e  = góc tới điểm kế tiếp − hướng xe
  ω  = kp·e + kn·(1/phải − 1/trái)·0,1          (trái = min cung 1–2, phải = min cung 10–11)
  v  = vmax·max(0, cos e)·clamp((trước − an)/0,3, 0, 1);  trước < an → lùi 0,05 m/s
Điểm kế tiếp: đường cắt mỗi 0,25 m; qua điểm khi cách < 0,25 m; tới đích khi cách điểm cuối < 0,15 m."""
import math


class BoLai:
    def __init__(self, tham_so, vmax_cap=9.0, dung_chinh=False):
        self.kp, self.vmax, self.kn, self.an = tham_so; self.vcap = vmax_cap
        # dung_chinh (MÔ-ĐUN BẬT/TẮT, mặc định TẮT = đúng hành vi đã huấn luyện): chậm dần khi tới gần đích
        # và chỉ dừng khi cách đích < 4 cm (hoặc < 15 cm và đã loanh quanh 3 s).
        self.chinh = dung_chinh; self.tVao = None
        self.duong = None; self.k = 0; self.dich = None; self.dMin = 1e9; self.tTien = 0.0

    def giao(self, duong, dich, t):
        self.duong = list(duong); self.k = 0; self.dich = dich; self.dMin = 1e9; self.tTien = t; self.tVao = None

    def buoc(self, x, y, yaw, L, t):
        """L: 12 cung lidar (m). Trả (v, ω, trạng thái) – trạng thái: 'di' | 'toi' | 'nghi'."""
        if not self.duong: return 0.0, 0.0, "nghi"
        p = self.duong[self.k]; d = math.hypot(p[0] - x, p[1] - y); cuoi = self.k == len(self.duong) - 1
        if not cuoi and d < 0.25:
            self.k += 1; p = self.duong[self.k]; d = math.hypot(p[0] - x, p[1] - y); self.dMin = d; self.tTien = t; cuoi = self.k == len(self.duong) - 1
        if cuoi and self.chinh:
            if d < 0.04: self.duong = None; return 0.0, 0.0, "toi"
            if d < 0.15:
                self.tVao = t if self.tVao is None else self.tVao
                if t - self.tVao > 3.0: self.duong = None; return 0.0, 0.0, "toi"
        elif cuoi and d < 0.15: self.duong = None; return 0.0, 0.0, "toi"
        if d < self.dMin - 0.05: self.dMin = d; self.tTien = t
        e = math.atan2(p[1] - y, p[0] - x) - yaw; e = math.atan2(math.sin(e), math.cos(e))
        trai = min(L[1], L[2]); phai = min(L[10], L[11]); truoc = L[0]
        w = self.kp * e + self.kn * (1 / max(phai, 0.05) - 1 / max(trai, 0.05)) * 0.1
        v = self.vmax * max(0.0, math.cos(e)) * min(1.0, max(0.0, (truoc - self.an) / 0.3))
        if truoc < self.an: v = -0.05
        if cuoi and self.chinh and d < 0.5: v = min(v, max(0.04, 0.7 * d))         # chậm dần để dừng đúng đích
        w = max(-3.0, min(3.0, w)); v = max(-0.2, min(0.55, self.vcap, v))
        if v > 0 and min(L[0], L[1], L[11]) < 0.10: v = 0.0             # phanh phản xạ (ESP32 cũng chặn bằng ToF)
        return v, w, "di"
