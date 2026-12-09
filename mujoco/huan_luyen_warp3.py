"""BẢN 4 – Huấn luyện tầng lái xe SmartEdge-4WD: MuJoCo Warp (GPU) + PPO "học phần bù" trên bộ lái ES.
TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên

BẢN 4 (sau chẩn đoán bản 3: 64 bãi, ES thất bại 7 – cả 7 do bộ lái phản xạ lao thẳng vào vật cản nằm giữa
  hai điểm tới rồi kẹt; bãi đều có lối đi): (a) điểm tới lấy từ BỘ TÌM ĐƯỜNG trên lưới 5 cm như tầng nhiệm vụ thật,
  vật cản biết trước 70 %, 30 % là vật lạ chỉ lidar thấy; (b) lidar = 12 cung × 6 tia lấy min (LD06 có ~450 điểm/vòng,
  không phải 12 tia đơn → bản 3 lọt vật cản giữa hai tia); (c) bộ bãi cố định: 8192 bãi học, 2048 bãi kiểm tra riêng;
  (d) ES đã đạt ngưỡng thì KHÔNG huấn luyện.
Rút kinh nghiệm bản 1–2 (tường "ảo", chạm là hết lượt → mạng không biết thoát khi cọ tường; bãi thật chỉ 2/6, 4/6):
  1. TƯỜNG THẬT TRONG VẬT LÝ: mỗi xe (world) có bãi riêng gồm 13 khối (4 tường bao, 2 tường cửa, 2 tường hành lang,
     5 vật cản tròn) đặt bằng mảng mô hình theo từng world (geom_pos/size/aabb/rbound). Va chạm do MuJoCo Warp tính.
     Lưu ý kỹ thuật: geom gắn với world được Warp tính vị trí MỘT LẦN khi tạo Data → phải ghi thẳng d.geom_xpos.
  2. CHẠM KHÔNG KẾT THÚC LƯỢT: phạt rồi chạy tiếp → mạng học cách thoát. Kẹt liên tục 3 s mới kết thúc.
  3. HỌC PHẦN BÙ TRÊN BỘ LÁI ES: hành động = hành động ES + phần bù của mạng; lớp cuối khởi tạo 0
     → lúc bắt đầu mạng CHÍNH LÀ bộ lái ES (7,0 s, 0 chạm trên bãi chuẩn); xấu nhất cũng không kém ES.
  4. GIAO DIỆN ĐÚNG KIẾN TRÚC: mạng nhận "điểm tới" kế tiếp (diem_toi) như tầng nhiệm vụ gửi xuống, không nhận đích cuối.
  5. NGƯỠNG ĐẠT ĐẶT TRƯỚC (trên 2048 bãi kiểm tra chưa gặp): về đích ≥ 95 %, ≤ 1 lần chạm/lượt, thời gian ≤ ES.
  6. Ngẫu nhiên hóa: ma sát 0,4–1,1, khối lượng thân ×1–2, độ khỏe động cơ ±20 %, nhiễu lidar 2 cm, hướng xuất phát bất kỳ.

Kaggle:  python huan_luyen_warp2.py --nworld 2048 --gio 2.5 --ra /kaggle/working/ketqua_warp2
"""
import argparse, math, os, re, time, json
import numpy as np, torch, torch.nn as nn
import mujoco, warp as wp, mujoco_warp as mjw

HERE = os.path.dirname(os.path.abspath(__file__))
R_BANH, VET, LIDAR_DX, NRAY, RMAX = 0.0325, 0.16, 0.035, 12, 4.0
BX, BY = 0.090, 0.092                      # nửa dài / nửa rộng vỏ cản (bao cả bánh)
SUB, T_MAX = 12, 500                       # 12 × 0,004 s = 0,05 s/bước (20 Hz); 25 s/lượt
NB, NC = 8, 5                              # 8 tường hộp + 5 vật cản tròn mỗi bãi
M_WP, NSUB = 16, 6                         # tối đa 16 điểm tới; mỗi cung lidar 30° gồm 6 tia
GX0, GY0, GCS, GNX, GNY = -1.4, -1.6, 0.05, 120, 64   # lưới tìm đường
NOBS = NRAY + 5 + 2 + 1 + 2                # lidar, điểm tới(5), a_trước(2), cờ điểm cuối, a_ES(2)
P_ES = json.load(open(os.path.join(HERE, "ketqua", "huan_luyen.json")))["tham_so_hoc"]   # [kp, vmax, kn, an]


def xml_hoc(tuong_xml=""):
    """Xe 4WD + vỏ cản hộp. Mặt nạ va chạm: bánh–sàn (2), vỏ cản–tường (4); các khối khác của xe không va chạm."""
    s = open(os.path.join(HERE, "xe4wd.xml"), encoding="utf-8").read()
    s = re.sub(r'\s*<geom class="tuong"[^>]*/>', "", s)
    s = re.sub(r'\s*<rangefinder[^>]*/>', "", s)
    s = s.replace('timestep="0.002"', 'timestep="0.004"')
    s = s.replace('<geom name="san" type="plane"', '<geom name="san" type="plane" contype="2" conaffinity="2"')
    s = s.replace('<geom type="cylinder" size="0.0325 0.01"', '<geom type="cylinder" size="0.0325 0.01" contype="2" conaffinity="2"')
    for g in ("than", "pin", "pi5", "lidar"):
        s = s.replace(f'<geom name="{g}"', f'<geom name="{g}" contype="0" conaffinity="0"')
    s = s.replace('<site name="imu"', f'<geom name="vo_can" type="box" size="{BX} {BY} 0.03" pos="0 0 0.005" mass="0.001" contype="0" conaffinity="4" rgba="0.8 0.2 0.2 0.15"/>\n      <site name="imu"')
    s = s.replace('size="4 4 0.05" material="san"', 'size="0 0 0.05" material="san"')   # sàn vô hạn
    s = s.replace("<body name=\"xe\"", tuong_xml + "\n    <body name=\"xe\"")
    return s


def tuong_mau():
    """13 khối tường mẫu (vị trí thật sẽ ghi đè theo từng world)."""
    out = []
    for i in range(NB): out.append(f'<geom name="w{i}" type="box" size="0.1 0.1 0.12" pos="{20+i} 20 -5" contype="4" conaffinity="0" rgba="0.86 0.84 0.78 1"/>')
    for i in range(NC): out.append(f'<geom name="c{i}" type="cylinder" size="0.1 0.15" pos="{30+i} 30 -5" contype="4" conaffinity="0" rgba="0.75 0.55 0.35 1"/>')
    return "\n    ".join(out)


# ---------------- bãi thử ngẫu nhiên (PyTorch) ----------------
class Bai:
    def __init__(s, n, dev):
        s.n, s.dev = n, dev
        s.box = torch.zeros(n, NB, 5, device=dev)      # cx cy hx hy on
        s.cyl = torch.zeros(n, NC, 4, device=dev)      # cx cy r on
        s.wp = torch.zeros(n, M_WP, 2, device=dev)     # chuỗi điểm tới (tầng nhiệm vụ gửi xuống)
        s.nwp = torch.ones(n, dtype=torch.long, device=dev)
        s.biet = torch.ones(n, NC, dtype=torch.bool, device=dev)   # vật cản có trong bản đồ của tầng nhiệm vụ

    @staticmethod
    def tao(k, dev, seed, cum=512):
        """Sinh k bãi + lộ trình (bộ cố định, tái lập được)."""
        b = Bai(k, dev); g = torch.Generator(device=dev); g.manual_seed(seed)
        for i in range(0, k, cum):
            idx = torch.arange(i, min(k, i + cum), device=dev); b.sinh(idx, g); b.lap(idx, g)
        return b

    def lap(s, idx, g=None):
        """Tìm đường trên lưới 5 cm (vật cản BIẾT, nở 0,15 m, gần vật cản tốn ×5) → điểm tới cách ~0,5 m."""
        dev = s.dev; k = len(idx); box, cyl = s.box[idx], s.cyl[idx]
        s.biet[idx] = torch.rand(k, NC, device=dev, generator=g) > 0.3
        bi = s.biet[idx]
        xs = GX0 + (torch.arange(GNX, device=dev) + 0.5) * GCS; ys = GY0 + (torch.arange(GNY, device=dev) + 0.5) * GCS
        X, Y = xs[None, :, None], ys[None, None, :]
        dmin = torch.full((k, GNX, GNY), 99.0, device=dev)
        for j in range(NB):
            bx = box[:, j]; ddx = ((X - bx[:, 0, None, None]).abs() - bx[:, 2, None, None]).clamp(min=0); ddy = ((Y - bx[:, 1, None, None]).abs() - bx[:, 3, None, None]).clamp(min=0)
            d = torch.hypot(ddx, ddy); dmin = torch.minimum(dmin, torch.where(bx[:, 4, None, None] > 0, d, torch.full_like(d, 99.0)))
        for j in range(NC):
            c = cyl[:, j]; d = torch.hypot(X - c[:, 0, None, None], Y - c[:, 1, None, None]) - c[:, 2, None, None]
            dmin = torch.minimum(dmin, torch.where(((c[:, 3] > 0) & bi[:, j])[:, None, None], d, torch.full_like(d, 99.0)))
        occ = dmin < 0.15; w = 1 + 4 * (dmin < 0.32).float()
        INFV = 1e6; dist = torch.full((k, GNX, GNY), INFV, device=dev)
        gl = torch.stack([s._L[idx], s._gy[idx]], 1)
        gi = ((gl[:, 0] - GX0) / GCS).long().clamp(0, GNX - 1); gj = ((gl[:, 1] - GY0) / GCS).long().clamp(0, GNY - 1)
        ar = torch.arange(k, device=dev); dist[ar, gi, gj] = 0
        SH = [(1, 0, 1.0), (-1, 0, 1.0), (0, 1, 1.0), (0, -1, 1.0), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)]
        def dich(t, di, dj):
            o = torch.full_like(t, INFV)
            o[:, max(0, -di):GNX - max(0, di), max(0, -dj):GNY - max(0, dj)] = t[:, max(0, di):GNX - max(0, -di), max(0, dj):GNY - max(0, -dj)]
            return o
        for it in range(600):
            nd = dist
            for di, dj, l in SH: nd = torch.minimum(nd, dich(dist, di, dj) + w * l)
            nd = torch.where(occ, torch.full_like(nd, INFV), nd); nd[ar, gi, gj] = 0
            if it % 25 == 24 and torch.equal(nd, dist): dist = nd; break
            dist = nd
        ci = torch.full((k,), int((-0.6 - GX0) / GCS), device=dev); cj = torch.full((k,), int((0.0 - GY0) / GCS), device=dev)
        P = [torch.stack([ci, cj], 1)]
        for _ in range(400):
            best = dist[ar, ci, cj]; bi_, bj_ = ci.clone(), cj.clone()
            for di, dj, l in SH:
                ni, nj = (ci + di).clamp(0, GNX - 1), (cj + dj).clamp(0, GNY - 1); v = dist[ar, ni, nj]
                tot = v < best; best = torch.where(tot, v, best); bi_ = torch.where(tot, ni, bi_); bj_ = torch.where(tot, nj, bj_)
            ci, cj = bi_, bj_; P.append(torch.stack([ci, cj], 1))
        P = torch.stack(P, 1)                                                              # k × 401 × 2
        xy = torch.stack([GX0 + (P[..., 0] + 0.5) * GCS, GY0 + (P[..., 1] + 0.5) * GCS], -1)
        dd = torch.cat([torch.zeros(k, 1, device=dev), (xy[:, 1:] - xy[:, :-1]).norm(dim=-1)], 1).cumsum(1)
        tong = dd[:, -1]; buoc = torch.maximum(torch.full_like(tong, 0.5), tong / (M_WP - 1) + 1e-3)
        nwp = (tong / buoc).floor().long().clamp(max=M_WP - 2) + 1
        wp = torch.zeros(k, M_WP, 2, device=dev)
        for m in range(M_WP):
            mt = ((m + 1) * buoc)[:, None]; i = (dd < mt).sum(1).clamp(max=dd.shape[1] - 1)
            wp[:, m] = xy[ar, i]
        wp[ar, nwp - 1] = gl
        loi = dist[ar, int((-0.6 - GX0) / GCS), int((0.0 - GY0) / GCS)] >= INFV                   # không tìm được → dùng 3 điểm cũ
        if loi.any(): wp[loi] = 0; wp[loi, :3] = s._wp3[idx][loi]; nwp = torch.where(loi, torch.full_like(nwp, 3), nwp)
        s.wp[idx] = wp; s.nwp[idx] = nwp; s.loi_lap = int(loi.sum())
        c = s.cyl[idx]                                                                        # vật lạ đè lên điểm tới → bỏ
        dwp = torch.hypot(c[:, :, None, 0] - wp[:, None, :, 0], c[:, :, None, 1] - wp[:, None, :, 1])
        mask = torch.arange(M_WP, device=dev)[None, None, :] < nwp[:, None, None]
        de = ((dwp < c[:, :, 2:3] + 0.25) & mask).any(-1) & ~s.biet[idx]
        c[..., 3] = torch.where(de, torch.zeros_like(c[..., 3]), c[..., 3]); s.cyl[idx] = c

    def sinh(s, idx, g=None):
        k = len(idx); dev = s.dev
        R = lambda a, b: a + (b - a) * torch.rand(k, device=dev, generator=g)
        L = R(2.4, 4.0); H = R(0.9, 1.5); xw = L * R(0.45, 0.6); gap = R(0.45, 0.8)
        hl = torch.rand(k, device=dev, generator=g) < 0.5; cw = R(0.6, 1.2)
        lim_hl = ((cw - gap) / 2).clamp(min=0); lim_ph = H - gap / 2 - 0.25
        yc = torch.where(hl, (R(0, 1) * 2 - 1) * lim_hl, (R(0, 1) * 2 - 1) * lim_ph)
        x0, x1 = torch.full_like(L, -1.3), L + 0.5; T = 0.02
        b = torch.zeros(k, NB, 5, device=dev)
        b[:, 0] = torch.stack([(x0 + x1) / 2, H, (x1 - x0) / 2, T + 0 * L, 1 + 0 * L], 1)        # tường bao trên
        b[:, 1] = torch.stack([(x0 + x1) / 2, -H, (x1 - x0) / 2, T + 0 * L, 1 + 0 * L], 1)       # dưới
        b[:, 2] = torch.stack([x0, 0 * L, T + 0 * L, H, 1 + 0 * L], 1)                            # sau
        b[:, 3] = torch.stack([x1, 0 * L, T + 0 * L, H, 1 + 0 * L], 1)                            # trước
        top = yc + gap / 2; bot = yc - gap / 2
        b[:, 4] = torch.stack([xw, (top + H) / 2, T + 0 * L, (H - top) / 2, 1 + 0 * L], 1)       # tường cửa trên
        b[:, 5] = torch.stack([xw, (bot - H) / 2, T + 0 * L, (bot + H) / 2, 1 + 0 * L], 1)       # tường cửa dưới
        on = hl.float()
        b[:, 6] = torch.stack([(x0 + xw) / 2, cw / 2, (xw - x0) / 2, T + 0 * L, on], 1)            # hành lang
        b[:, 7] = torch.stack([(x0 + xw) / 2, -cw / 2, (xw - x0) / 2, T + 0 * L, on], 1)
        gy = (yc + R(-0.5, 0.5)).clamp(-(H - 0.3), H - 0.3)
        wp_ = torch.stack([torch.stack([xw - 0.35, yc], 1), torch.stack([xw + 0.35, yc], 1), torch.stack([L, gy], 1)], 1)
        c = torch.zeros(k, NC, 4, device=dev); nob = torch.randint(0, NC + 1, (k,), device=dev, generator=g)
        for j in range(NC):
            r = R(0.06, 0.18); x = R(0.0, 1.0) * (L - 0.3) + 0.1; y = (R(0, 1) * 2 - 1) * (H - 0.3)
            trong_hl = hl & (x < xw)
            r = torch.where(trong_hl, torch.minimum(r, (cw - 0.34) / 2), r)                      # chừa lối ≥ 0,34 m
            sgn = torch.where(R(0, 1) < 0.5, -1.0, 1.0)
            y = torch.where(trong_hl, sgn * (cw / 2 - r - T), y)                                  # áp vào một bên hành lang
            ok = (j < nob) & (r > 0.04) & ((x - xw).abs() > r + 0.4)
            ok &= torch.hypot(x + 0.6, y) > r + 0.45
            for q in range(3): ok &= torch.hypot(x - wp_[:, q, 0], y - wp_[:, q, 1]) > r + 0.3
            for q in range(j): ok &= torch.hypot(x - c[:, q, 0], y - c[:, q, 1]) > r + c[:, q, 2] + 0.35
            c[:, j] = torch.stack([x, y, r, ok.float()], 1)
        s.box[idx] = b; s.cyl[idx] = c
        if not hasattr(s, "_wp3"): s._wp3 = torch.zeros(s.n, 3, 2, device=dev); s._L = torch.zeros(s.n, device=dev); s._gy = torch.zeros(s.n, device=dev)
        s._wp3[idx] = wp_; s._L[idx] = L; s._gy[idx] = gy

    def lidar(s, x, y, yaw):
        ox = x + LIDAR_DX * torch.cos(yaw); oy = y + LIDAR_DX * torch.sin(yaw)
        goc = (torch.arange(NRAY, device=s.dev)[:, None] * (2 * math.pi / NRAY) + (torch.arange(NSUB, device=s.dev)[None, :] - (NSUB - 1) / 2) * (2 * math.pi / NRAY / NSUB)).flatten()
        a = yaw[:, None] + goc                                                        # 72 tia → min theo 12 cung (giống LD06 gộp góc)
        dx, dy = torch.cos(a)[..., None], torch.sin(a)[..., None]                     # n×R×1
        b = s.box[:, None]                                                            # n×1×B×5
        ix = 1 / torch.where(dx.abs() < 1e-6, torch.full_like(dx, 1e-6), dx); iy = 1 / torch.where(dy.abs() < 1e-6, torch.full_like(dy, 1e-6), dy)
        tx1 = (b[..., 0] - b[..., 2] - ox[:, None, None]) * ix; tx2 = (b[..., 0] + b[..., 2] - ox[:, None, None]) * ix
        ty1 = (b[..., 1] - b[..., 3] - oy[:, None, None]) * iy; ty2 = (b[..., 1] + b[..., 3] - oy[:, None, None]) * iy
        tn = torch.maximum(torch.minimum(tx1, tx2), torch.minimum(ty1, ty2)); tf = torch.minimum(torch.maximum(tx1, tx2), torch.maximum(ty1, ty2))
        hit = (b[..., 4] > 0) & (tn <= tf) & (tn > 0)
        best = torch.where(hit, tn, torch.full_like(tn, RMAX)).min(-1).values
        c = s.cyl[:, None]
        fx, fy = ox[:, None, None] - c[..., 0], oy[:, None, None] - c[..., 1]
        bb = fx * dx + fy * dy; cc = fx * fx + fy * fy - c[..., 2] ** 2; disc = bb * bb - cc
        tt = -bb - torch.sqrt(disc.clamp(min=0)); hit = (c[..., 3] > 0) & (disc > 0) & (tt > 0)
        r72 = torch.minimum(best, torch.where(hit, tt, torch.full_like(tt, RMAX)).min(-1).values).clamp(max=RMAX)
        return r72.view(-1, NRAY, NSUB).min(-1).values

    def kc_vo(s, x, y, yaw):
        """Khoảng cách nhỏ nhất từ 8 điểm trên viền vỏ xe tới vật cản (âm = đã lấn vào)."""
        u = torch.tensor([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], device=s.dev, dtype=torch.float32)
        lx, ly = u[:, 0] * BX, u[:, 1] * BY; cs, sn = torch.cos(yaw)[:, None], torch.sin(yaw)[:, None]
        px = x[:, None] + lx * cs - ly * sn; py = y[:, None] + lx * sn + ly * cs                     # n×8
        b = s.box[:, None]
        ddx = ((px[..., None] - b[..., 0]).abs() - b[..., 2]); ddy = ((py[..., None] - b[..., 1]).abs() - b[..., 3])
        db = torch.hypot(ddx.clamp(min=0), ddy.clamp(min=0)) + torch.maximum(ddx, ddy).clamp(max=0)
        db = torch.where(b[..., 4] > 0, db, torch.full_like(db, 99)).min(-1).values
        c = s.cyl[:, None]
        dc = torch.hypot(px[..., None] - c[..., 0], py[..., None] - c[..., 1]) - c[..., 2]
        dc = torch.where(c[..., 3] > 0, dc, torch.full_like(dc, 99)).min(-1).values
        return torch.minimum(db, dc).min(-1).values


def es_lai(lid, e, P):
    """Bộ lái ES (giống hệt kiem_thu.dieu_khien_luat) → hành động chuẩn hóa [-1, 1]."""
    kp, vmax, kn, an = P
    trai = torch.minimum(lid[:, 1], lid[:, 2]); phai = torch.minimum(lid[:, 10], lid[:, 11]); truoc = lid[:, 0]
    w = kp * e + kn * (1 / phai.clamp(min=0.05) - 1 / trai.clamp(min=0.05)) * 0.1
    vv = vmax * torch.cos(e).clamp(min=0) * ((truoc - an) / 0.3).clamp(0, 1)
    vv = torch.where(truoc < an, torch.full_like(vv, -0.05), vv); w = w.clamp(-3, 3)
    return torch.stack([(vv - 0.175) / 0.375, w / 4], 1).clamp(-1, 1)


# ---------------- môi trường ----------------
class MoiTruong:
    def __init__(s, n, cpu=False, so_bai_hoc=8192):
        s.so_bai_hoc = so_bai_hoc; s.n = n; s.cpu = cpu; s.wdev = "cpu" if cpu else "cuda:0"; s.dev = torch.device("cpu" if cpu else "cuda")
        s.mjm = mujoco.MjModel.from_xml_string(xml_hoc(tuong_mau())); mjd = mujoco.MjData(s.mjm); mujoco.mj_forward(s.mjm, mjd)
        G = lambda nm: mujoco.mj_name2id(s.mjm, mujoco.mjtObj.mjOBJ_GEOM, nm)
        s.gb = [G(f"w{i}") for i in range(NB)]; s.gc = [G(f"c{i}") for i in range(NC)]
        s.gbanh = [i for i in range(s.mjm.ngeom) if s.mjm.geom_contype[i] == 2]          # sàn + 4 bánh
        s.bxe = mujoco.mj_name2id(s.mjm, mujoco.mjtObj.mjOBJ_BODY, "xe")
        bs = {k: n for k in ("geom_pos", "geom_size", "geom_aabb", "geom_rbound", "geom_friction", "body_mass", "body_inertia")}
        with wp.ScopedDevice(s.wdev):
            s.m = mjw.put_model(s.mjm, batch_sizes=bs)
            s.d = mjw.put_data(s.mjm, mjd, nworld=n, nconmax=48, njmax=256)
        T = wp.to_torch
        s.qpos, s.qvel, s.ctrl = T(s.d.qpos), T(s.d.qvel), T(s.d.ctrl)
        s.gpos, s.gsize, s.gaabb, s.grb = T(s.m.geom_pos), T(s.m.geom_size), T(s.m.geom_aabb), T(s.m.geom_rbound)
        s.gxpos, s.gfr = T(s.d.geom_xpos), T(s.m.geom_friction)
        s.bmass, s.binert = T(s.m.body_mass), T(s.m.body_inertia)
        s.m0, s.i0 = s.bmass[0, s.bxe].clone(), s.binert[0, s.bxe].clone()
        s.q0 = s.qpos[0].clone(); s.bai = Bai(n, s.dev); s.kiem_tra = False
        t0 = time.time(); s.bo_hoc = Bai.tao(s.so_bai_hoc, s.dev, 1); s.bo_kt = Bai.tao(n, s.dev, 12345)
        print(f"Bộ bãi: {s.so_bai_hoc} học + {n} kiểm tra, lập lộ trình {time.time()-t0:.0f}s, lỗi {s.bo_hoc.loi_lap + s.bo_kt.loi_lap}", flush=True)
        z = lambda *sh: torch.zeros(*sh, device=s.dev)
        s.t, s.kh, s.k = z(n), torch.ones(n, device=s.dev), torch.zeros(n, dtype=torch.long, device=s.dev)
        s.a_prev, s.dprev, s.cham_lien, s.dang_cham = z(n, 2), z(n), z(n), torch.zeros(n, dtype=torch.bool, device=s.dev)
        s.graph = None; s.g = None
        s.reset(torch.arange(n, device=s.dev))

    def _ghi_bai(s, idx):
        """Đặt 13 khối vào mô hình + dữ liệu va chạm của các world idx (và ma sát, khối lượng)."""
        b, c = s.bai.box[idx], s.bai.cyl[idx]; k = len(idx)
        for j, gid in enumerate(s.gb):
            on = b[:, j, 4] > 0; hz = 0.12
            pos = torch.stack([b[:, j, 0], b[:, j, 1], torch.where(on, torch.full_like(on, hz, dtype=torch.float32), torch.full_like(on, -5.0, dtype=torch.float32))], 1)
            size = torch.stack([b[:, j, 2], b[:, j, 3], torch.full((k,), hz, device=s.dev)], 1)
            s.gpos[idx, gid] = pos; s.gxpos[idx, gid] = pos; s.gsize[idx, gid] = size
            s.gaabb[idx, gid, 0] = 0; s.gaabb[idx, gid, 1] = size; s.grb[idx, gid] = size.norm(dim=1)
        for j, gid in enumerate(s.gc):
            on = c[:, j, 3] > 0; hz = 0.15; r = c[:, j, 2].clamp(min=0.01)
            pos = torch.stack([c[:, j, 0], c[:, j, 1], torch.where(on, torch.full_like(r, hz), torch.full_like(r, -5.0))], 1)
            s.gpos[idx, gid] = pos; s.gxpos[idx, gid] = pos
            s.gsize[idx, gid] = torch.stack([r, torch.full_like(r, hz), torch.zeros_like(r)], 1)
            s.gaabb[idx, gid, 0] = 0; s.gaabb[idx, gid, 1] = torch.stack([r, r, torch.full_like(r, hz)], 1)
            s.grb[idx, gid] = torch.sqrt(r * r + hz * hz)
        mu = 0.4 + 0.7 * torch.rand(k, device=s.dev, generator=s.g)
        for gid in s.gbanh: s.gfr[idx, gid, 0] = mu
        km = 1 + torch.rand(k, device=s.dev, generator=s.g)
        s.bmass[idx, s.bxe] = s.m0 * km; s.binert[idx, s.bxe] = s.i0 * km[:, None]

    def buoc_vl(s):
        if not s.cpu: torch.cuda.synchronize()
        with wp.ScopedDevice(s.wdev):
            if not s.cpu:
                if s.graph is None:
                    with wp.ScopedCapture() as cap:
                        for _ in range(SUB): mjw.step(s.m, s.d)
                    s.graph = cap.graph
                wp.capture_launch(s.graph); wp.synchronize_device()
            else:
                for _ in range(SUB): mjw.step(s.m, s.d)

    def tu_the(s):
        q = s.qpos[:, 3:7]
        yaw = torch.atan2(2 * (q[:, 0] * q[:, 3] + q[:, 1] * q[:, 2]), 1 - 2 * (q[:, 2] ** 2 + q[:, 3] ** 2))
        v = s.qvel[:, 0] * torch.cos(yaw) + s.qvel[:, 1] * torch.sin(yaw)
        return s.qpos[:, 0], s.qpos[:, 1], yaw, v, s.qvel[:, 5]

    def reset(s, idx):
        if len(idx) == 0: return
        k = len(idx); src = s.bo_kt if s.kiem_tra else s.bo_hoc
        j = idx if s.kiem_tra else torch.randint(0, src.n, (k,), device=s.dev)
        for f in ("box", "cyl", "wp", "nwp", "biet"): getattr(s.bai, f)[idx] = getattr(src, f)[j]
        s._ghi_bai(idx)
        yaw = (torch.rand(k, device=s.dev, generator=s.g) * 2 - 1) * math.pi
        q = s.q0.repeat(k, 1); q[:, 0] = -0.6; q[:, 1] = (torch.rand(k, device=s.dev, generator=s.g) - 0.5) * 0.2
        q[:, 3] = torch.cos(yaw / 2); q[:, 4] = 0; q[:, 5] = 0; q[:, 6] = torch.sin(yaw / 2)
        s.qpos[idx] = q; s.qvel[idx] = 0; s.ctrl[idx] = 0
        s.t[idx] = 0; s.k[idx] = 0; s.a_prev[idx] = 0; s.cham_lien[idx] = 0; s.dang_cham[idx] = False
        s.kh[idx] = 0.8 + 0.4 * torch.rand(k, device=s.dev, generator=s.g)
        x, y, _, _, _ = s.tu_the(); w = s.bai.wp[idx, 0]
        s.dprev[idx] = torch.hypot(w[:, 0] - x[idx], w[:, 1] - y[idx])

    def quan_sat(s):
        x, y, yaw, v, w = s.tu_the()
        lid = (s.bai.lidar(x, y, yaw) + 0.02 * torch.randn(s.n, NRAY, device=s.dev)).clamp(0.02, RMAX)
        p = s.bai.wp[torch.arange(s.n, device=s.dev), s.k]
        gx, gy = p[:, 0] - x, p[:, 1] - y; e = torch.atan2(gy, gx) - yaw; e = torch.atan2(torch.sin(e), torch.cos(e))
        a_es = es_lai(lid, e, P_ES)
        o = torch.cat([lid / RMAX, torch.hypot(gx, gy)[:, None] / 4, torch.cos(e)[:, None], torch.sin(e)[:, None], v[:, None] / 0.5,
                       w[:, None] / 4, s.a_prev, (s.k == s.bai.nwp - 1).float()[:, None], a_es], 1)
        return o, a_es

    def step(s, a):
        a = a.clamp(-1, 1); vv = 0.175 + 0.375 * a[:, 0]; ww = 4.0 * a[:, 1]
        wl = (vv - ww * VET / 2) / R_BANH * s.kh; wr = (vv + ww * VET / 2) / R_BANH * s.kh
        s.ctrl[:] = torch.stack([wl, wl, wr, wr], 1); s.buoc_vl(); s.t += 1
        x, y, yaw, v, _ = s.tu_the(); ar = torch.arange(s.n, device=s.dev)
        p = s.bai.wp[ar, s.k]; dist = torch.hypot(p[:, 0] - x, p[:, 1] - y)
        kc = s.bai.kc_vo(x, y, yaw); cham = kc < 0.005; bat_dau = cham & ~s.dang_cham; s.dang_cham = cham
        s.cham_lien = torch.where(cham, s.cham_lien + 1, torch.zeros_like(s.cham_lien))
        last = s.bai.nwp - 1; qua = (dist < 0.25) & (s.k < last); den = (dist < 0.15) & (s.k == last)
        r = 10 * (s.dprev - dist) - 0.01 - 0.02 * (a - s.a_prev).abs().sum(1) - 0.05 * ((0.08 - kc) / 0.08).clamp(0, 1) \
            - 0.3 * cham.float() - 3 * bat_dau.float() + 2 * qua.float() + 10 * den.float()
        ket = s.cham_lien >= 60; het = s.t >= T_MAX; nan = torch.isnan(x)
        r = r - 5 * ket.float()
        s.k = torch.where(qua, s.k + 1, s.k)
        p2 = s.bai.wp[ar, s.k]; s.dprev = torch.hypot(p2[:, 0] - x, p2[:, 1] - y); s.a_prev = a
        done = den | ket | het | nan
        info = {"den": den, "bat_dau": bat_dau, "t": s.t.clone(), "done": done, "ket": ket & ~den, "het": het & ~den & ~ket}
        s.reset(torch.nonzero(done).flatten())
        o, a_es = s.quan_sat()
        return o, a_es, torch.nan_to_num(r), done, info


# ---------------- mạng phần bù ----------------
class Mang(nn.Module):
    def __init__(s):
        super().__init__()
        s.pi = nn.Sequential(nn.Linear(NOBS, 128), nn.Tanh(), nn.Linear(128, 128), nn.Tanh(), nn.Linear(128, 2))
        nn.init.zeros_(s.pi[4].weight); nn.init.zeros_(s.pi[4].bias)          # bắt đầu = bộ lái ES
        s.vf = nn.Sequential(nn.Linear(NOBS, 128), nn.Tanh(), nn.Linear(128, 128), nn.Tanh(), nn.Linear(128, 1))
        s.logstd = nn.Parameter(torch.full((2,), -1.6))

    def dist(s, o): return torch.distributions.Normal(s.pi(o), s.logstd.exp())


@torch.no_grad()
def danh_gia(env, net, seed, dung_mang):
    """Mỗi world chạy ĐÚNG 1 lượt trên bãi sinh từ seed cố định. Trả về tỉ lệ về đích, thời gian TB, số lần chạm TB/lượt."""
    env.kiem_tra = True; env.g = torch.Generator(device=env.dev); env.g.manual_seed(seed); env.reset(torch.arange(env.n, device=env.dev)); env.g = None; env.kiem_tra = False
    nket = torch.zeros(env.n, dtype=torch.bool, device=env.dev); nhet = torch.zeros_like(nket)
    o, a_es = env.quan_sat(); xong = torch.zeros(env.n, dtype=torch.bool, device=env.dev)
    den = torch.zeros_like(xong); tg = torch.zeros(env.n, device=env.dev); cham = torch.zeros(env.n, device=env.dev)
    for _ in range(T_MAX):
        a = a_es + (net.pi(o) if dung_mang else 0)
        t_truoc = env.t.clone()
        o, a_es, r, d, inf = env.step(a)
        song = ~xong
        cham += (inf["bat_dau"] & song).float(); nket |= inf["ket"] & song; nhet |= inf["het"] & song
        moi_den = inf["den"] & song; den |= moi_den; tg = torch.where(moi_den, (t_truoc + 1) * 0.05, tg)
        xong |= d
        if xong.all(): break
    n = env.n
    return {"ve_dich_pct": round(100 * den.float().mean().item(), 2), "thoi_gian_tb_s": round(tg[den].mean().item(), 2) if den.any() else None,
            "cham_tb_moi_luot": round(cham.mean().item(), 3), "so_bai": n,
            "that_bai_ket_pct": round(100 * nket.float().mean().item(), 2), "that_bai_het_gio_pct": round(100 * nhet.float().mean().item(), 2)}


def huan_luyen(a):
    torch.manual_seed(0); env = MoiTruong(a.nworld, a.cpu, a.bo); dev = env.dev
    net = Mang().to(dev); t0 = time.time(); log = {"tham_so_es": P_ES, "vong": []}
    os.makedirs(a.ra, exist_ok=True)
    es0 = danh_gia(env, net, 12345, False); log["ES_tren_bai_kiem_tra"] = es0
    print("ĐƯỜNG CƠ SỞ – bộ lái ES trên bãi kiểm tra:", es0, f"| {time.time()-t0:.0f}s", flush=True)
    if es0["ve_dich_pct"] >= 95 and es0["cham_tb_moi_luot"] <= 1:
        log["KET_LUAN"] = "Bộ lái ES đã đạt ngưỡng (≥95 % về đích, ≤1 chạm/lượt) → KHÔNG cần huấn luyện mạng."
        print(log["KET_LUAN"], flush=True); json.dump(log, open(os.path.join(a.ra, "nhat_ky_ban4.json"), "w"), ensure_ascii=False, indent=1); return
    opt_v = torch.optim.Adam(net.vf.parameters(), lr=3e-4)
    opt_p = torch.optim.Adam(list(net.pi.parameters()) + [net.logstd], lr=1e-4)
    o, a_es = env.quan_sat(); T = a.buoc; tot = None; it = 0
    while time.time() - t0 < a.gio * 3600 and it < a.vong:
        O, AE, A, LP, R, D, V = [], [], [], [], [], [], []; den = bd = xong = 0
        with torch.no_grad():
            for _ in range(T):
                dd = net.dist(o); r_ = dd.sample()
                O.append(o); AE.append(a_es); A.append(r_); LP.append(dd.log_prob(r_).sum(1)); V.append(net.vf(o).squeeze(1))
                o, a_es, r, d, inf = env.step(a_es + r_); R.append(r); D.append(d.float())
                den += inf["den"].sum().item(); bd += inf["bat_dau"].sum().item(); xong += d.sum().item()
            Vn = net.vf(o).squeeze(1)
        adv = torch.zeros(T, env.n, device=dev); gae = 0
        for k in reversed(range(T)):
            vn = Vn if k == T - 1 else V[k + 1]
            delta = R[k] + 0.99 * vn * (1 - D[k]) - V[k]; gae = delta + 0.99 * 0.95 * (1 - D[k]) * gae; adv[k] = gae
        O = torch.stack(O).flatten(0, 1); A = torch.stack(A).flatten(0, 1); LP = torch.stack(LP).flatten(0)
        RET = (adv + torch.stack(V)).flatten(0); ADV = adv.flatten(0); ADV = (ADV - ADV.mean()) / (ADV.std() + 1e-8)
        nb = O.shape[0]; mb = nb // 8; chi_critic = it < a.khoi_dong
        for _ in range(4):
            for idx in torch.randperm(nb, device=dev).split(mb):
                vl = (net.vf(O[idx]).squeeze(1) - RET[idx]).pow(2).mean()
                opt_v.zero_grad(); vl.backward(); nn.utils.clip_grad_norm_(net.vf.parameters(), 0.5); opt_v.step()
                if chi_critic: continue
                dd = net.dist(O[idx]); ratio = (dd.log_prob(A[idx]).sum(1) - LP[idx]).exp()
                pl = -torch.min(ratio * ADV[idx], ratio.clamp(0.85, 1.15) * ADV[idx]).mean()
                opt_p.zero_grad(); pl.backward(); nn.utils.clip_grad_norm_(net.pi.parameters(), 0.5); opt_p.step()
        dong = {"vong": it, "ve_dich_pct": round(100 * den / max(1, xong), 1), "cham_moi_luot": round(bd / max(1, xong), 3),
                "luot_xong": xong, "logstd": net.logstd.detach().cpu().tolist(), "giay": round(time.time() - t0)}
        log["vong"].append(dong)
        if it % 5 == 0: print(dong, flush=True)
        if it > 0 and it % a.moi == 0:
            e = danh_gia(env, net, 777, True); e["vong"] = it; log.setdefault("kiem_tra_giua", []).append(e)
            diem = e["ve_dich_pct"] - 10 * e["cham_tb_moi_luot"]
            print("  kiểm tra giữa (seed 777):", e, flush=True)
            if tot is None or diem > tot[0]:
                tot = (diem, it); torch.save(net.state_dict(), os.path.join(a.ra, "mang_tot_nhat.pt"))
            o, a_es = env.quan_sat()
        it += 1
    torch.save(net.state_dict(), os.path.join(a.ra, "mang_cuoi.pt"))
    if tot is not None: net.load_state_dict(torch.load(os.path.join(a.ra, "mang_tot_nhat.pt")))
    cuoi = danh_gia(env, net, 12345, True); log["MANG_tren_bai_kiem_tra"] = cuoi; log["chon_ban_vong"] = tot[1] if tot else it
    dat = {"ve_dich>=95%": cuoi["ve_dich_pct"] >= 95, "cham<=1/luot": cuoi["cham_tb_moi_luot"] <= 1,
           "thoi_gian<=ES": (cuoi["thoi_gian_tb_s"] or 99) <= (es0["thoi_gian_tb_s"] or 99) + 0.05}
    log["NGUONG_DAT"] = dat; log["DAT_TAT_CA"] = all(dat.values())
    print("KẾT QUẢ CUỐI – ES:", es0, "| MẠNG:", cuoi, "| đạt:", dat, flush=True)
    sd = net.pi.state_dict()
    np.savez(os.path.join(a.ra, "mang_lai_bu.npz"), **{k: v.detach().cpu().numpy() for k, v in sd.items()}, P_ES=np.array(P_ES))
    json.dump(log, open(os.path.join(a.ra, "nhat_ky_ban4.json"), "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--nworld", type=int, default=2048); p.add_argument("--vong", type=int, default=100000)
    p.add_argument("--gio", type=float, default=2.5); p.add_argument("--buoc", type=int, default=64)
    p.add_argument("--khoi_dong", type=int, default=15); p.add_argument("--moi", type=int, default=50)
    p.add_argument("--bo", type=int, default=8192); p.add_argument("--cpu", action="store_true"); p.add_argument("--ra", default=os.path.join(HERE, "ketqua_warp4"))
    a = p.parse_args(); wp.config.quiet = True; wp.init(); huan_luyen(a)
