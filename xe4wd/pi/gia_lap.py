"""GIẢ LẬP PHẦN CỨNG để chạy thử mã Pi KHÔNG cần xe (thế giới 2D động học) – NGUYỄN SỸ HIỆP, ICTU.
Giả lập ĐÚNG giao diện của esp32.Esp32 (tt, lenh, hien, mat_ket_noi…) và ld06.LD06 (quet, mat_tin_hieu) nên xe.py chạy y nguyên.
Có: trễ động cơ, trượt bánh, nhiễu encoder/IMU/lidar, watchdog 200 ms và phanh ToF như firmware. Không có: vật lý va chạm chi tiết (đã kiểm ở MuJoCo)."""
import math, random, threading, time
import numpy as np
import cau_hinh as C
import giao_thuc as G
from ld06 import Quet

# căn hộ 8 × 6 m: 3 phòng, 2 cửa 0,9 m, vài đồ đạc; (x0, y0, x1, y1)
NHA = [(-4, -3, 4, -2.95), (-4, 2.95, 4, 3), (-4, -3, -3.95, 3), (3.95, -3, 4, 3),
       (0.98, -3, 1.02, -0.5), (0.98, 0.4, 1.02, 3), (1, 0.98, 2.0, 1.02), (2.9, 0.98, 4, 1.02),
       (-2.6, 1.0, -1.4, 1.8), (-3.95, -2.95, -3.2, -1.2), (2.2, -2.0, 2.8, -1.4), (-0.6, -1.0, -0.2, -0.6), (3.2, 2.2, 3.95, 2.95)]


def _nha_lon():
    """Nhà LỚN 16 × 12 m cho bản chạy với điện thoại: hành lang giữa + 7 phòng, cửa 1 m. Đứng ở trạm chỉ thấy một phần nhỏ → thấy rõ xe khám phá."""
    h = [(-8, -6, 8, -5.95), (-8, 5.95, 8, 6), (-8, -6, -7.95, 6), (7.95, -6, 8, 6)]
    def ngang(y, x0, x1, cua):                                  # tường ngang có các cửa rộng 1 m (tâm cửa)
        x = x0
        for c in cua: h.append((x, y - .03, c - .5, y + .03)); x = c + .5
        h.append((x, y - .03, x1, y + .03))
    ngang(1.2, -8, 8, [-5.5, 0.9, 5.5]); ngang(-1.2, -8, 8, [-6.2, -2.0, 2.6, 6.4])
    for x in (-3, 3): h.append((x - .03, 1.2, x + .03, 6))      # tường dọc phía trên: 3 phòng
    for x in (-4.4, 0.2, 4.6): h.append((x - .03, -6, x + .03, -1.2))   # phía dưới: 4 phòng
    h += [(-7.3, 3.8, -5.6, 5.4), (-1.6, 3.4, -0.2, 4.4), (1.5, 5.3, 2.9, 5.95), (5.0, 3.6, 6.4, 5.0),            # giường, bàn, tủ, bàn
          (-7.95, -5.95, -7.2, -4.2), (-3.0, -4.6, -1.4, -3.6), (1.6, -4.6, 2.8, -3.4), (6.0, -5.95, 7.95, -5.0), (-7.95, -0.4, -7.4, 0.4)]
    return h


NHA_LON = _nha_lon()


def tia(ox, oy, a, hop, rmax=12.0):
    """Khoảng cách theo các góc a (mảng) tới tập hộp – phương pháp phiến, vector hoá."""
    dx = np.cos(a); dy = np.sin(a); best = np.full(a.shape, rmax)
    with np.errstate(divide="ignore", invalid="ignore"):
        for x0, y0, x1, y1 in hop:
            tx0 = (x0 - ox) / dx; tx1 = (x1 - ox) / dx; ty0 = (y0 - oy) / dy; ty1 = (y1 - oy) / dy
            tmin = np.maximum(np.minimum(tx0, tx1), np.minimum(ty0, ty1)); tmax = np.minimum(np.maximum(tx0, tx1), np.maximum(ty0, ty1))
            ok = (tmax >= np.maximum(tmin, 0)) & (tmin > 0.0); best = np.where(ok & (tmin < best), tmin, best)
    return best


class DongHo:
    def __init__(self): self.t = 1000.0
    def __call__(self): return self.t


class EspGia:
    def __init__(self, tg, ma, x, y, yaw):
        self.dau = (x, y, yaw); self.tg, self.ma = tg, ma; self.x, self.y, self.yaw = x, y, yaw; self.vl = self.vr = 0.0; self.xung = [0, 0, 0, 0]; self.lenhV = self.lenhW = 0.0; self.chay = False
        self.tLenh = -9; self.tt = None; self.tTT = 0; self.pin = 12400.0; self.troi = random.gauss(0, 0.002); self.yawImu = 0.0; self.hien_tai = None; self.cham = 0; self.khi_espnow = None; self.ch = {}; self.tra_loi = {}

    def lenh(self, v, w, chay=True): self.lenhV, self.lenhW, self.chay, self.tLenh = v, w, chay, time.time()
    def hien(self, *a): self.hien_tai = a
    def cau_hinh(self, k, v):                                  # giả lập NVS: trả lại giá trị đang dùng như firmware
        self.__dict__.setdefault("ch", {}); self.__dict__.setdefault("tra_loi", {})
        if k == G.K_DOC: self.tra_loi[int(v)] = self.ch.get(int(v), float("nan"))
        elif k == G.K_LUU: self.da_luu = dict(self.ch)
        else: self.ch[k] = float(v); self.tra_loi[k] = float(v)
    def espnow(self, du): pass
    def ve_dau(self): self.lenhV = self.lenhW = self.vl = self.vr = 0.0; self.x, self.y, self.yaw = self.dau; self.pin = 12400.0      # chỉ thân giả lập: đặt lại về trạm khi mở phiên mới
    def mat_ket_noi(self, s=0.3): return time.time() - self.tTT > s

    def tof_truoc(self):
        d = []
        for lat in (0.04, -0.04):
            ox = self.x + 0.09 * math.cos(self.yaw) - lat * math.sin(self.yaw); oy = self.y + 0.09 * math.sin(self.yaw) + lat * math.cos(self.yaw)
            d.append(float(tia(ox, oy, np.array([self.yaw]), self.tg.hop_cho(self) + self.tg.thap)[0]))
        return d

    def buoc(self, dt):
        now = time.time(); loi = 0; v, w = self.lenhV, self.lenhW
        if now - self.tLenh > 0.2 or not self.chay: v = w = 0.0; loi |= G.L_WATCHDOG if now - self.tLenh > 0.2 else 0
        tof = self.tof_truoc()
        if min(tof) < 0.10 and v > 0: v = 0.0; loi |= G.L_TOF_PHANH
        v = max(-0.55, min(0.55, v)); w = max(-3, min(3, w))
        ml, mr = v - w * C.VET_BANH / 2, v + w * C.VET_BANH / 2; k = min(1, dt / 0.08)
        self.vl += (ml - self.vl) * k; self.vr += (mr - self.vr) * k
        ds = (self.vl + self.vr) / 2 * dt; dyaw = (self.vr - self.vl) / C.VET_BANH * dt * 0.85        # xoay trượt ~15 % (4 bánh)
        nx, ny = self.x + ds * math.cos(self.yaw + dyaw / 2), self.y + ds * math.sin(self.yaw + dyaw / 2)
        if self.tg.trong(nx, ny, self): self.x, self.y = nx, ny
        elif abs(ds) > 1e-5: self.cham += 1
        self.yaw = math.atan2(math.sin(self.yaw + dyaw), math.cos(self.yaw + dyaw)); self.yawImu += dyaw + self.troi * dt
        for i, vb in enumerate((self.vl, self.vl, self.vr, self.vr)): self.xung[i] += int(round(vb * dt / C.BAN_KINH_BANH / (2 * math.pi) * C.XUNG_MOI_VONG * random.gauss(1, 0.01)))
        self.pin -= (0.002 + 0.03 * abs(v)) * dt * 1000 * 0.02
        self.tt = dict(t_ms=int(now * 1000), xung=list(self.xung), toc_banh=[0] * 4, gz=0, yaw=math.degrees(self.yawImu), ax=0, ay=0, tof=tof + [None, 0.03], pin_mv=int(self.pin), dong_ma=0, loi=loi, banh_ket=0); self.tTT = now


class LidarGia:
    def __init__(self, esp): self.esp = esp; self.quet = Quet(C.RMAX); self.tCuoi = 0
    def mat_tin_hieu(self, s=0.5): return time.time() - self.tCuoi > s
    def quay(self):
        e = self.esp; a = np.radians(np.arange(0, 360, 1.0)); ox = e.x + C.LIDAR_DX * math.cos(e.yaw); oy = e.y + C.LIDAR_DX * math.sin(e.yaw)
        d = tia(ox, oy, e.yaw + a, e.tg.hop_cho(e)) + np.random.normal(0, 0.01, a.shape)
        self.quet.them([(float(g), float(r)) for g, r in zip(np.degrees(a), d) if r < 11.5 and random.random() > 0.03]); self.tCuoi = time.time()


class TheGioi:
    def __init__(self, hop=NHA): self.hop = list(hop); self.thap = []; self.xe = []; self.dh = None   # thap: vật THẤP hơn lidar (lidar không thấy, ToF và thân xe thì chạm)
    def them_xe(self, ma, vi_tri):
        e = EspGia(self, ma, *vi_tri); l = LidarGia(e); self.xe.append((e, l)); return e, l
    def hop_cho(self, e):                                   # xe khác cũng là vật cản cho lidar/ToF
        return self.hop + [(o.x - 0.09, o.y - 0.09, o.x + 0.09, o.y + 0.09) for o, _ in self.xe if o is not e]
    def trong(self, x, y, e, r=0.11):
        for x0, y0, x1, y1 in self.hop + self.thap + [(o.x - 0.1, o.y - 0.1, o.x + 0.1, o.y + 0.1) for o, _ in self.xe if o is not e]:
            cx = min(max(x, x0), x1); cy = min(max(y, y0), y1)
            if math.hypot(x - cx, y - cy) < r: return False
        return True
    def buoc(self, dt=0.01):
        for e, l in self.xe: e.buoc(dt)
    def lidar(self):
        for e, l in self.xe: l.quay()

    def dong_ho_ao(self):
        """Dùng cho bài thử: thay time.time bằng đồng hồ ảo để chạy nhanh hơn thời gian thật."""
        self.dh = DongHo(); time.time = self.dh; return self.dh

    def chay_nen(self):
        def v():
            n = 0
            while True:
                self.buoc(0.01); n += 1
                if n % 10 == 0: self.lidar()
                time.sleep(0.01)
        threading.Thread(target=v, daemon=True).start()
