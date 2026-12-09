"""TỰ ĐỊNH VỊ (mục 14) – NGUYỄN SỸ HIỆP, ICTU.
1) Dự đoán: quãng đường từ encoder (trung bình 2 bánh mỗi bên) + hướng từ IMU (BNO085, đã hợp nhất – ít trôi).
2) Sửa: khớp lidar với bản đồ bằng TRƯỜNG KHOẢNG CÁCH (điểm quét rơi đúng tường → điểm cao), tìm 2 lượt thô→mịn quanh dự đoán
   – tương đương khopLidar của mô phỏng (sai số 3–11 cm) nhưng chạy nhanh bằng numpy trên Pi 4."""
import math
import numpy as np


def goc(a): return math.atan2(math.sin(a), math.cos(a))


class DinhVi:
    def __init__(self, x, y, yaw, cau_hinh):
        self.x, self.y, self.yaw = x, y, yaw; self.C = cau_hinh; self.xungCu = None; self.yawImuCu = None; self.diem_khop = 0.0; self.v = 0.0

    def du_doan(self, xung, yaw_imu_do, dt):
        C = self.C
        if self.xungCu is None: self.xungCu = list(xung); self.yawImuCu = yaw_imu_do; return
        d = [(xung[i] - self.xungCu[i]) / C.XUNG_MOI_VONG * 2 * math.pi * C.BAN_KINH_BANH for i in range(4)]; self.xungCu = list(xung)
        trai = (d[0] + d[1]) / 2; phai = (d[2] + d[3]) / 2; ds = (trai + phai) / 2
        if yaw_imu_do is not None:                                     # IMU tin hơn encoder khi bánh trượt lúc xoay
            dyaw = goc(math.radians(yaw_imu_do - self.yawImuCu)); self.yawImuCu = yaw_imu_do
        else: dyaw = (phai - trai) / C.VET_BANH
        self.x += ds * math.cos(self.yaw + dyaw / 2); self.y += ds * math.sin(self.yaw + dyaw / 2); self.yaw = goc(self.yaw + dyaw)
        self.v = ds / max(dt, 1e-3)

    def khop(self, ban_do, goc_tia, kc, toi_thieu_diem=40):
        """Khớp vòng quét (góc rad CCW so với mũi xe, khoảng cách m) với bản đồ. Trả về độ lệch đã sửa (m)."""
        k = (kc > 0.05) & (kc < 3.5)
        if k.sum() < toi_thieu_diem or ban_do.chiem().sum() < 50: return None
        a = goc_tia[k][::2]; d = kc[k][::2]; F = ban_do.truong_kc(); o = ban_do.o; dx = self.C.LIDAR_DX
        def diem(xs, ys, ts):                                          # xs,ys,ts: các ứng viên (N,)
            lx = xs[:, None] + dx * np.cos(ts)[:, None]; ly = ys[:, None] + dx * np.sin(ts)[:, None]
            px = lx + d[None, :] * np.cos(ts[:, None] + a[None, :]); py = ly + d[None, :] * np.sin(ts[:, None] + a[None, :])
            i = ((px - ban_do.x0) / o).astype(int); j = ((py - ban_do.y0) / o).astype(int)
            ok = (i >= 0) & (i < ban_do.nx) & (j >= 0) & (j < ban_do.ny)
            v = np.full(i.shape, 0.5, np.float32); v[ok] = F[j[ok], i[ok]]; return -(np.minimum(v, 0.3) ** 2).sum(1)
        best = (self.x, self.y, self.yaw)
        for buoc, n, bg in ((0.04, 4, 0.03), (0.01, 3, 0.008)):
            g = np.arange(-n, n + 1)
            X, Y, T = np.meshgrid(best[0] + g * buoc, best[1] + g * buoc, best[2] + np.arange(-3, 4) * bg, indexing="ij")
            s = diem(X.ravel(), Y.ravel(), T.ravel()); m = int(np.argmax(s)); best = (X.ravel()[m], Y.ravel()[m], T.ravel()[m]); self.diem_khop = float(s[m] / len(d))
        if self.diem_khop < -0.01: return None                         # khớp kém (đa số điểm lệch > 10 cm) → giữ dự đoán
        lech = math.hypot(best[0] - self.x, best[1] - self.y); self.x, self.y, self.yaw = best[0], best[1], goc(best[2]); return lech
