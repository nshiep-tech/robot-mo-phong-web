"""Kiểm thử vật lý xe 4WD trên MuJoCo (CPU) – NGUYỄN SỸ HIỆP, ICTU.
Chạy:  python kiem_thu.py            (in bảng kết quả + lưu hình vào ./ketqua)
Cùng mô hình này chạy song song hàng nghìn bản trên GPU bằng MuJoCo Warp (xem huan_luyen_kaggle.py).
"""
import os, json, math
import numpy as np
import mujoco

HERE = os.path.dirname(os.path.abspath(__file__))
XML = os.path.join(HERE, "xe4wd.xml")
OUT = os.path.join(HERE, "ketqua"); os.makedirs(OUT, exist_ok=True)
R_BANH, VET = 0.0325, 0.13


def tai(ma_sat=None, khoi_luong=None):
    m = mujoco.MjModel.from_xml_path(XML)
    if ma_sat is not None:                                   # ngẫu nhiên hóa / quét ma sát sàn – bánh
        for i in range(m.ngeom):
            if m.geom_bodyid[i] != 0 or mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_GEOM, i) == "san":
                m.geom_friction[i, 0] = ma_sat
    if khoi_luong is not None:                               # đổi khối lượng thân (giữ trọng tâm)
        b = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_BODY, "xe")
        k = khoi_luong / (m.body_subtreemass[b])
        for i in range(m.nbody):
            if i == b or m.body_parentid[i] == b:
                m.body_mass[i] *= k; m.body_inertia[i] *= k
    return m, mujoco.MjData(m)


def tu_the(d):
    """x, y, góc hướng (rad), vận tốc tiến (m/s)."""
    q = d.qpos[3:7]; yaw = math.atan2(2 * (q[0] * q[3] + q[1] * q[2]), 1 - 2 * (q[2] ** 2 + q[3] ** 2))
    v = d.qvel[0] * math.cos(yaw) + d.qvel[1] * math.sin(yaw)
    return d.qpos[0], d.qpos[1], yaw, v


def lenh(d, v, w):
    """v (m/s) tiến, w (rad/s) quay → vận tốc bánh trái/phải (rad/s) theo động học skid-steer."""
    wl = (v - w * VET / 2) / R_BANH; wr = (v + w * VET / 2) / R_BANH
    d.ctrl[:] = [wl, wl, wr, wr]   # thứ tự actuator: tt, st, tp, sp


def chay(m, d, giay, f):
    log = []
    for k in range(int(giay / m.opt.timestep)):
        if k % 10 == 0: f(d, d.time)                         # bộ điều khiển 50 Hz
        mujoco.mj_step(m, d)
        if k % 25 == 0: log.append((d.time, *tu_the(d)))
    return np.array(log)


def dat_xe(m, d, x=-0.6, y=0.0, yaw=0.0):
    mujoco.mj_resetData(m, d); d.qpos[0:3] = [x, y, 0.04]
    d.qpos[3:7] = [math.cos(yaw / 2), 0, 0, math.sin(yaw / 2)]; mujoco.mj_forward(m, d)


def lidar(m, d):
    return np.array([d.sensor(f"r{i}").data[0] for i in range(12)])


# ---------------- 4 bài thử cơ bản (giống phiếu đo trên xe thật) ----------------
def bt_thang(m, d):          # B1: chạy thẳng 2 m (chỗ trống ngoài bãi)
    dat_xe(m, d, -0.5, -1.6); L = chay(m, d, 5.0, lambda d, t: lenh(d, 0.5, 0))
    x0, y0 = L[0, 1], L[0, 2]; i = np.argmax(np.hypot(L[:, 1] - x0, L[:, 2] - y0) >= 2.0)
    return {"thoi_gian_2m_s": round(L[i, 0], 2) if i else None, "v_max_mps": round(L[:, 4].max(), 3), "lech_ngang_cm": round(abs(L[i, 2] - y0) * 100, 2) if i else None}, L


def bt_tang_toc(m, d):       # B2: thời gian đạt 90 % vận tốc đặt (0,5 m/s)
    dat_xe(m, d, -0.5, -1.6); L = chay(m, d, 1.5, lambda d, t: lenh(d, 0.5, 0))
    i = np.argmax(L[:, 4] >= 0.45); return {"t90_s": round(L[i, 0], 3) if i else None}, L


def bt_quay(m, d):           # B3: quay tại chỗ, lệnh 2 rad/s trong 3 s → so góc thực với góc lệnh (đo trượt)
    dat_xe(m, d, -0.5, -1.6); L = chay(m, d, 3.0, lambda d, t: lenh(d, 0, 2.0))
    goc = np.unwrap(L[:, 3]); thuc = goc[-1] - goc[0]
    return {"goc_lenh_do": round(math.degrees(6.0)), "goc_thuc_do": round(math.degrees(thuc)), "hieu_suat_quay_pct": round(100 * thuc / 6.0, 1),
            "troi_tam_cm": round(100 * math.hypot(L[-1, 1] - L[0, 1], L[-1, 2] - L[0, 2]), 2)}, L


def bt_phanh(m, d):          # B4: chạy 0,5 m/s rồi phanh (lệnh 0) → quãng dừng
    dat_xe(m, d, -0.5, -1.6)
    L = chay(m, d, 3.0, lambda d, t: lenh(d, 0.5 if t < 1.5 else 0, 0))
    i0 = np.argmax(L[:, 0] >= 1.5); j = i0 + np.argmax(np.abs(L[i0:, 4]) < 0.01)
    return {"quang_dung_cm": round(100 * math.hypot(L[j, 1] - L[i0, 1], L[j, 2] - L[i0, 2]), 2), "thoi_gian_dung_s": round(L[j, 0] - L[i0, 0], 3)}, L


# ---------------- Bài thử tổng hợp: qua hành lang 0,6 m, né vật cản, chui cửa 0,5 m ----------------
DIEM = [(-0.6, 0.0), (1.2, 0.0), (1.9, 0.12), (2.3, 0.0), (2.9, 0.0), (3.3, 0.0)]


def dieu_khien_luat(d, wp, tham_so=None):
    """Bộ lái kinh điển: bám điểm (pure pursuit) + né theo lidar. tham_so = [kp_quay, v_max, k_ne, kc_an_toan] (có thể học)."""
    kp, vmax, kn, an = tham_so if tham_so is not None else (2.5, 0.35, 0.8, 0.18)
    x, y, yaw, v = tu_the(d)
    while wp[0] < len(DIEM) - 1 and math.hypot(DIEM[wp[0]][0] - x, DIEM[wp[0]][1] - y) < 0.15: wp[0] += 1
    tx, ty = DIEM[wp[0]]; e = math.atan2(ty - y, tx - x) - yaw; e = math.atan2(math.sin(e), math.cos(e))
    r = lidar(d.model if hasattr(d, "model") else MODEL, d); r = np.where(r < 0, 4.0, r)
    trai = min(r[1], r[2]); phai = min(r[10], r[11]); truoc = r[0]
    w = kp * e + kn * (1 / max(phai, 0.05) - 1 / max(trai, 0.05)) * 0.1
    vv = vmax * max(0.0, math.cos(e)) * min(1.0, max(0.0, (truoc - an) / 0.3))
    if truoc < an: vv = -0.05
    return vv, max(-3, min(3, w))


def bt_hanh_lang(m, d, tham_so=None, ma_sat=None):
    global MODEL; MODEL = m
    dat_xe(m, d, -0.6, 0.0); wp = [1]; cham = [0]
    tuong = {mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_GEOM, n) for n in ("t1", "t2", "cua_a", "cua_b", "vatcan")}
    than = {i for i in range(m.ngeom) if m.geom_bodyid[i] == mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_BODY, "xe")}

    def f(d, t):
        vv, w = dieu_khien_luat(d, wp, tham_so); lenh(d, vv, w)
        for c in d.contact[:d.ncon]:
            if (c.geom1 in tuong and c.geom2 in than) or (c.geom2 in tuong and c.geom1 in than): cham[0] += 1; break
    L = chay(m, d, 25.0, f); x, y = L[-1, 1], L[-1, 2]
    xong = math.hypot(x - DIEM[-1][0], y - DIEM[-1][1]) < 0.2
    i = np.argmax(np.hypot(L[:, 1] - DIEM[-1][0], L[:, 2] - DIEM[-1][1]) < 0.2)
    return {"ve_dich": bool(xong), "thoi_gian_s": round(L[i, 0], 2) if xong else None, "so_lan_cham": cham[0]}, L


def anh(m, d, ten, L=None):
    """Ảnh 3D toàn cảnh bãi thử (nền sáng) + vệt đường đi."""
    try:
        os.environ.setdefault("MUJOCO_GL", "egl")
        r = mujoco.Renderer(m, 540, 960); cam = mujoco.MjvCamera(); cam.lookat[:] = [1.3, 0, 0]; cam.distance = 3.3; cam.azimuth = 120; cam.elevation = -48
        r.update_scene(d, camera=cam)
        if L is not None:
            for k in range(0, len(L) - 1, 2):
                if r.scene.ngeom >= r.scene.maxgeom: break
                g = r.scene.geoms[r.scene.ngeom]; mujoco.mjv_initGeom(g, mujoco.mjtGeom.mjGEOM_SPHERE, np.array([0.008, 0, 0]), np.array([L[k, 1], L[k, 2], 0.005]), np.eye(3).flatten(), np.array([0.85, 0.1, 0.1, 1], dtype=np.float32)); r.scene.ngeom += 1
        import PIL.Image as I; I.fromarray(r.render()).save(os.path.join(OUT, ten)); return True
    except Exception as e:
        print("Không render được ảnh:", e); return False


if __name__ == "__main__":
    m, d = tai(); kq = {}
    for ten, f in [("B1_chay_thang_2m", bt_thang), ("B2_tang_toc", bt_tang_toc), ("B3_quay_tai_cho", bt_quay), ("B4_phanh", bt_phanh)]:
        kq[ten], _ = f(m, d)
    kq["B5_hanh_lang_cua"], L = bt_hanh_lang(m, d); anh(m, d, "bai_thu_hanh_lang.png", L)
    kq["B6_quet_ma_sat"] = {}
    for mu in (0.4, 0.6, 0.8, 1.0):
        mm, dd = tai(ma_sat=mu); a, _ = bt_quay(mm, dd); b, _ = bt_hanh_lang(mm, dd)
        kq["B6_quet_ma_sat"][str(mu)] = {"hieu_suat_quay_pct": a["hieu_suat_quay_pct"], "hanh_lang_ve_dich": b["ve_dich"], "t_s": b["thoi_gian_s"], "cham": b["so_lan_cham"]}
    print(json.dumps(kq, ensure_ascii=False, indent=1))
    json.dump(kq, open(os.path.join(OUT, "ket_qua.json"), "w"), ensure_ascii=False, indent=1)
