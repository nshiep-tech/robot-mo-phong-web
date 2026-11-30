"""ĐỊNH VỊ (lớp 4): encoder đo quãng đường, MPU6050 đo góc quay (xe xích trượt khi quay nên tin con quay hơn encoder).
Gốc tọa độ = chỗ đặt xe lúc bật, hướng 0 = mũi xe lúc bật. NGUYỄN SỸ HIỆP – ICTU"""
import math
import cau_hinh as C


class DinhVi:
    def __init__(self):
        self.x = self.y = self.yaw = 0.0; self.v_trai = self.v_phai = 0.0; self.w = 0.0; self.xung_cu = None; self.quang_duong = 0.0

    def cap_nhat(self, xung, gyro_z, dt):
        if self.xung_cu is None: self.xung_cu = xung; return
        dt_ = max(dt, 1e-3)
        dl = (xung[0] - self.xung_cu[0]) / C.XUNG_MOI_MET_TRAI; dr = (xung[1] - self.xung_cu[1]) / C.XUNG_MOI_MET_PHAI; self.xung_cu = xung
        self.v_trai, self.v_phai = dl / dt_, dr / dt_
        d = (dl + dr) / 2; w_enc = (dr - dl) / C.B_HIEU_DUNG / dt_
        self.w = gyro_z if gyro_z is not None else w_enc            # có MPU6050 thì dùng con quay
        self.yaw = math.atan2(math.sin(self.yaw + self.w * dt_), math.cos(self.yaw + self.w * dt_))
        self.x += d * math.cos(self.yaw); self.y += d * math.sin(self.yaw); self.quang_duong += abs(d)

    def toi(self, gx, gy):
        dx, dy = gx - self.x, gy - self.y
        g = math.atan2(dy, dx) - self.yaw
        return math.hypot(dx, dy), math.atan2(math.sin(g), math.cos(g))
