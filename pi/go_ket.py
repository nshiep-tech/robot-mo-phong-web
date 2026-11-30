"""LỚP GỠ KẸT – bản Python của core.makeUnstuck trong lab (không cần huấn luyện lại).
2,5 s mà xe dịch < 12 cm, hoặc siêu âm sát vật liên tục → lùi ngắn → quay 1 vòng đo siêu âm → chọn hướng thoáng
(tránh hướng điểm đã kẹt) → chạy ra 0,5–1 m → trả quyền lái cho bộ não. Điểm kẹt được nhớ để không lao vào lại.
NGUYỄN SỸ HIỆP – ICTU"""
import math
import cau_hinh as C

wrap = lambda a: math.atan2(math.sin(a), math.cos(a))


class GoKet:
    def __init__(self):
        self.dat_lai()

    def dat_lai(self):
        self.ls = []; self.chan = 0; self.che_do = "lai"; self.t = 0; self.diem = []; self.quet = []; self.chieu = 1
        self.huong = 0.0; self.goc = None; self.cho = 0; self.da_quay = 0.0; self.yaw_cu = 0.0; self.lan = 0

    def lai_huong_dich(self, goc_dich, kc, p):
        """trường thế ảo: hướng tới đích bị đẩy lệch khỏi các điểm đã kẹt"""
        if not self.diem: return goc_dich
        ga = goc_dich + p.yaw; vx, vy = math.cos(ga), math.sin(ga)
        for q in self.diem:
            dx, dy = p.x - q[0], p.y - q[1]; d = math.hypot(dx, dy)
            if 0.01 < d < 1.6: f = 0.35 * q[2] / (d * d); vx += f * dx / d; vy += f * dy / d
        return wrap(math.atan2(vy, vx) - p.yaw)

    def buoc(self, p, sieu_am):
        """trả (v, w) đã chuẩn hóa [-1,1] nếu đang gỡ kẹt; None nếu để bộ não lái"""
        hz = C.TAN_SO
        if self.che_do == "lai":
            self.ls.append((p.x, p.y)); self.ls = self.ls[-int(2.5 * hz):]
            self.chan = self.chan + 1 if sieu_am < C.DUNG_AN_TOAN + 0.05 else max(0, self.chan - 1)
            if self.cho > 0: self.cho -= 1; return None
            di = math.hypot(p.x - self.ls[0][0], p.y - self.ls[0][1]) if len(self.ls) >= 2.5 * hz else 9
            if di < 0.12 or self.chan > 1.5 * hz:
                cu = next((q for q in self.diem if math.hypot(q[0] - p.x, q[1] - p.y) < 0.5), None)
                if cu: cu[2] += 1
                else: self.diem.append([p.x, p.y, 1])
                self.lan += 1; self.chieu = -self.chieu; self.che_do = "lui"; self.t = 0; self.ls = []; self.chan = 0
            else: return None
        n = max([q[2] for q in self.diem if math.hypot(q[0] - p.x, q[1] - p.y) < 0.8] or [1]); self.t += 1
        if self.che_do == "lui":
            if self.t < 5 + 3 * n: return (-0.4, 0.0)
            self.che_do = "quet"; self.t = 0; self.quet = []; self.da_quay = 0.0; self.yaw_cu = p.yaw
        if self.che_do == "quet":
            self.da_quay += abs(wrap(p.yaw - self.yaw_cu)); self.yaw_cu = p.yaw; self.quet.append((p.yaw, sieu_am))
            if self.da_quay < 2 * math.pi and self.t < 10 * hz: return (0.0, 0.7 * self.chieu)
            best = -1e9
            for a, d in self.quet:
                s = d
                for q in self.diem:
                    b = math.atan2(q[1] - p.y, q[0] - p.x); dd = math.hypot(q[0] - p.x, q[1] - p.y)
                    if dd > 0.05: s -= 0.6 * q[2] * max(0, math.cos(a - b)) / max(0.3, dd)
                if s > best: best, self.huong = s, a
            self.che_do = "xoay"; self.t = 0
        if self.che_do == "xoay":
            e = wrap(self.huong - p.yaw)
            if abs(e) > 0.12 and self.t < 4 * hz: return (0.0, max(-0.7, min(0.7, 2 * e)))
            self.che_do = "ra"; self.t = 0; self.goc = (p.x, p.y)
        if self.che_do == "ra":
            d = math.hypot(p.x - self.goc[0], p.y - self.goc[1]); e = wrap(self.huong - p.yaw)
            if d < 0.5 + 0.35 * n and sieu_am > 0.3 and self.t < 6 * hz: return (0.6, max(-1, min(1, 1.5 * e)))
            self.che_do = "lai"; self.cho = 2 * hz; self.ls = []
        return None
