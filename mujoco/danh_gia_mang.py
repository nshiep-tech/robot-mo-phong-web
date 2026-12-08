"""Chạy mạng lái đã học (mang_lai.npz) trên bãi thử MuJoCo CPU có tường THẬT và lidar THẬT (rangefinder) – NGUYỄN SỸ HIỆP, ICTU.
Đây là bước kiểm tra chuyển giao "mô phỏng → mô phỏng" trước khi nạp xuống xe thật.
python danh_gia_mang.py ketqua_warp/mang_lai.npz
"""
import sys, math, json, numpy as np, kiem_thu as K, mujoco
W = np.load(sys.argv[1] if len(sys.argv) > 1 else "ketqua_warp/mang_lai.npz")
def mang(o):
    h = np.tanh(W["0.weight"] @ o + W["0.bias"]); h = np.tanh(W["2.weight"] @ h + W["2.bias"]); return np.clip(W["4.weight"] @ h + W["4.bias"], -1, 1)
DICH = K.DIEM[-1]
def chay(mu=0.8, kg=0.7):
    m, d = K.tai(ma_sat=mu, khoi_luong=kg); K.dat_xe(m, d, -0.6, 0.0); a_prev = np.zeros(2); cham = [0]; den = [None]
    tuong = {mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_GEOM, n) for n in ("t1", "t2", "cua_a", "cua_b", "vatcan")}
    def f(d, t):
        nonlocal a_prev
        x, y, yaw, v = K.tu_the(d); lid = K.lidar(m, d); lid = np.where(lid < 0, 4.0, lid).clip(0, 4)
        gx, gy = DICH[0] - x, DICH[1] - y; g = math.atan2(gy, gx) - yaw
        o = np.concatenate([lid / 4, [math.hypot(gx, gy) / 4, math.cos(g), math.sin(g), v / 0.5, d.qvel[5] / 4], a_prev])
        a = mang(o); a_prev = a; vv = 0.175 + 0.375 * a[0]; ww = 4 * a[1]; K.lenh(d, vv, ww)
        if math.hypot(gx, gy) < 0.15 and den[0] is None: den[0] = t
        if any(c.geom1 in tuong or c.geom2 in tuong for c in d.contact[:d.ncon]): cham[0] += 1
    def g(d, t):                 # điều khiển 20 Hz như lúc học
        if round(t / 0.05) != getattr(g, "k", -1): g.k = round(t / 0.05); f(d, t)
    L = K.chay(m, d, 20.0, g); return {"ve_dich": den[0] is not None, "t": den[0], "cham": cham[0]}, L
if __name__ == "__main__":
    R = [chay(mu, kg)[0] for mu in (0.5, 0.8, 1.0) for kg in (0.7, 1.2)]
    print(json.dumps(R, default=float))
