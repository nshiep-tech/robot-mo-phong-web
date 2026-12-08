"""Huấn luyện bộ lái xe SmartEdge-4WD bằng chiến lược tiến hóa (CMA-ES rút gọn) trên CPU – NGUYỄN SỸ HIỆP, ICTU.
Mỗi lần thử: ngẫu nhiên hóa ma sát sàn, khối lượng tải, vị trí xuất phát (domain randomization).
Học 4 tham số: [kp_quay, v_max, k_ne, kc_an_toan]. Bản GPU (MuJoCo Warp) chạy cùng ý tưởng với hàng nghìn xe song song.
"""
import json, math, numpy as np, kiem_thu as K
from multiprocessing import Pool

LO = np.array([0.5, 0.15, 0.0, 0.08]); HI = np.array([8.0, 0.55, 3.0, 0.35])
GOC = np.array([2.5, 0.35, 0.8, 0.18])


def moi_truong(seed):
    r = np.random.default_rng(seed)
    return dict(mu=r.uniform(0.4, 1.1), kg=r.uniform(0.6, 1.6), dy=r.uniform(-0.12, 0.12), yaw=r.uniform(-0.5, 0.5))


def chay_1(args):
    p, e = args
    m, d = K.tai(ma_sat=e["mu"], khoi_luong=e["kg"])
    K.dat_xe_goc = K.dat_xe
    K.dat_xe = lambda m, d, x, y, yaw=0: K.dat_xe_goc(m, d, x, y + e["dy"], e["yaw"])
    try:
        r, L = K.bt_hanh_lang(m, d, tham_so=p)
    finally:
        K.dat_xe = K.dat_xe_goc
    t = r["thoi_gian_s"] if r["ve_dich"] else 25 + 10 * math.hypot(L[-1, 1] - K.DIEM[-1][0], L[-1, 2] - K.DIEM[-1][1])
    return float(t) + 3.0 * min(r["so_lan_cham"], 20) / 20 * 5, r["ve_dich"], r["so_lan_cham"], float(t)


def danh_gia(pool, p, seeds):
    R = pool.map(chay_1, [(p, moi_truong(s)) for s in seeds])
    return np.mean([x[0] for x in R]), R


if __name__ == "__main__":
    pool = Pool(2); rng = np.random.default_rng(0)
    TEST = list(range(1000, 1020))
    f0, R0 = danh_gia(pool, GOC, TEST)
    print("TRƯỚC huấn luyện:", round(f0, 2), "về đích", sum(x[1] for x in R0), "/20", flush=True)
    z = (GOC - LO) / (HI - LO); sig = 0.15; lich = []
    for g in range(14):
        seeds = list(rng.integers(0, 10**6, 4))
        Z = np.clip(z + sig * rng.standard_normal((10, 4)), 0, 1)
        F = [danh_gia(pool, LO + c * (HI - LO), seeds)[0] for c in Z]
        tot = np.argsort(F)[:4]; w = np.array([0.4, 0.3, 0.2, 0.1])
        z = (w[:, None] * Z[tot]).sum(0); sig *= 0.9
        lich.append(float(np.min(F))); print("thế hệ", g, "tốt nhất", round(min(F), 2), np.round(LO + z * (HI - LO), 3), flush=True)
    P = LO + z * (HI - LO)
    f1, R1 = danh_gia(pool, P, TEST)
    print("SAU huấn luyện:", round(f1, 2), "về đích", sum(x[1] for x in R1), "/20", flush=True)
    json.dump({"tham_so_goc": GOC.tolist(), "tham_so_hoc": P.tolist(), "lich_su": lich,
               "truoc": [x[1:] for x in R0], "sau": [x[1:] for x in R1]}, open("ketqua/huan_luyen.json", "w"), default=float, indent=1)
