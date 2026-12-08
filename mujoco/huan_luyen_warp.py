"""Huấn luyện mạng nơ-ron lái xe SmartEdge-4WD bằng PPO + MuJoCo Warp (GPU Kaggle) – TS. NGUYỄN SỸ HIỆP, ICTU.

Ý tưởng:
  • Vật lý xe (bánh, ma sát, động cơ) do MuJoCo Warp tính song song cho N xe (N = 2048 trên GPU T4/P100).
  • Mỗi xe có một bãi thử RIÊNG sinh ngẫu nhiên: tường có cửa (0,45–0,7 m), 0–5 vật cản tròn, đích cách 2–4 m.
    Tường/vật cản là "ảo": lidar 12 tia được tính giải tích trên PyTorch (giống hệt 12 tia của LD06 sau khi gộp góc),
    chạm (khoảng cách < bán kính thân 0,12 m) = va chạm → phạt và kết thúc lượt.
  • Ngẫu nhiên hóa: độ khỏe động cơ ±20 %, nhiễu lidar 2 cm, trễ lệnh 0–1 bước, hướng xuất phát bất kỳ.
  • Đầu ra: mang_lai.pt + mang_lai.npz (trọng số thuần numpy → chạy được trên Pi 5 / ESP32-S3).

Chạy trên Kaggle (Accelerator = GPU):
  !pip install -q mujoco mujoco-warp warp-lang
  !python huan_luyen_warp.py --nworld 2048 --vong 300
Chạy thử nhanh trên CPU (kiểm tra lỗi):  python huan_luyen_warp.py --cpu --nworld 8 --vong 2
"""
import argparse, math, os, time, json
import numpy as np, torch, torch.nn as nn
import mujoco, warp as wp, mujoco_warp as mjw

HERE = os.path.dirname(os.path.abspath(__file__))
R_BANH, VET, R_THAN, LIDAR_DX, NRAY, RMAX = 0.0325, 0.16, 0.14, 0.035, 12, 4.0
DT_DK, SUB = 0.05, 12                    # điều khiển 20 Hz, mỗi bước 12 bước vật lý × 0,004 s
T_MAX = 400                              # 20 s / lượt
NOBS = NRAY + 7


def tao_mo_hinh():
    """Xe 4WD trên sàn trống (bỏ tường thật, bỏ rangefinder) – tường do PyTorch tính."""
    s = open(os.path.join(HERE, "xe4wd.xml"), encoding="utf-8").read()
    import re
    s = re.sub(r'\s*<geom class="tuong"[^>]*/>', "", s)
    s = re.sub(r'<rangefinder[^>]*/>', "", s)
    s = s.replace('timestep="0.002"', 'timestep="0.004"')
    m = mujoco.MjModel.from_xml_string(s)
    return m


# ---------------- bãi thử ngẫu nhiên (PyTorch, mỗi xe một bãi) ----------------
class BaiThu:
    def __init__(s, n, dev, nc=5):
        s.n, s.dev, s.nc = n, dev, nc
        s.seg = torch.zeros(n, 4, 4, device=dev)          # tối đa 4 đoạn tường: x1 y1 x2 y2
        s.cir = torch.zeros(n, nc, 3, device=dev)          # vật cản tròn: x y r (r=0 → không có)
        s.goal = torch.zeros(n, 2, device=dev)

    def sinh(s, idx):
        k = len(idx); dev = s.dev; U = lambda a, b, *sh: a + (b - a) * torch.rand(*sh, k, device=dev) if sh else a + (b - a) * torch.rand(k, device=dev)
        L = U(2.0, 4.0); xw = L * U(0.4, 0.6); gap = U(0.45, 0.7); yc = U(-0.4, 0.4); H = 2.0
        seg = torch.zeros(k, 4, 4, device=dev)
        seg[:, 0] = torch.stack([xw, yc + gap / 2, xw, yc + H], 1)          # tường có cửa
        seg[:, 1] = torch.stack([xw, yc - H, xw, yc - gap / 2], 1)
        cw = U(0.6, 1.4)                                                    # hành lang trước cửa (50 % số bãi)
        hl = torch.rand(k, device=dev) < 0.5
        lim = ((cw - gap) / 2 - 0.02).clamp(min=0)
        yc = torch.where(hl, yc.clamp(-1, 1) * 0 + (torch.rand(k, device=dev) * 2 - 1) * lim, yc)
        seg[:, 0] = torch.stack([xw, yc + gap / 2, xw, yc + H], 1); seg[:, 1] = torch.stack([xw, yc - H, xw, yc - gap / 2], 1)
        far = torch.full_like(xw, 100.0)
        seg[:, 2] = torch.where(hl[:, None], torch.stack([xw * 0 - 1.2, cw / 2, xw, cw / 2], 1), torch.stack([far] * 4, 1))
        seg[:, 3] = torch.where(hl[:, None], torch.stack([xw * 0 - 1.2, -cw / 2, xw, -cw / 2], 1), torch.stack([far] * 4, 1))
        cir = torch.zeros(k, s.nc, 3, device=dev)
        nob = torch.randint(0, s.nc + 1, (k,), device=dev)
        for j in range(s.nc):
            x = 0.5 + (L - 0.8) * torch.rand(k, device=dev); y = (torch.rand(k, device=dev) - 0.5) * 1.4
            r = 0.06 + 0.12 * torch.rand(k, device=dev)
            ok = (j < nob) & ((x - xw).abs() > r + 0.35)                    # không bịt cửa
            cir[:, j] = torch.stack([x, y, r * ok], 1)
        s.seg[idx] = seg; s.cir[idx] = cir
        s.goal[idx] = torch.stack([L, yc + (torch.rand(k, device=dev) - 0.5) * 0.6], 1)

    def lidar(s, x, y, yaw):
        """Tia i lệch i·30° ngược chiều kim đồng hồ so với hướng xe, gốc đặt trước tâm 3,5 cm."""
        ox = x + LIDAR_DX * torch.cos(yaw); oy = y + LIDAR_DX * torch.sin(yaw)
        a = yaw[:, None] + torch.arange(NRAY, device=s.dev) * (2 * math.pi / NRAY)
        dx, dy = torch.cos(a), torch.sin(a)                                  # n × R
        best = torch.full_like(a, RMAX)
        # đoạn thẳng
        p = s.seg; x1, y1, x2, y2 = [p[..., i][:, None, :] for i in range(4)]  # n×1×S
        ex, ey = x2 - x1, y2 - y1; DX, DY = dx[..., None], dy[..., None]
        den = DX * ey - DY * ex
        qx, qy = x1 - ox[:, None, None], y1 - oy[:, None, None]
        t = (qx * ey - qy * ex) / (den + 1e-9); u = (qx * DY - qy * DX) / (den + 1e-9)
        hit = (den.abs() > 1e-9) & (t > 0) & (u >= 0) & (u <= 1)
        best = torch.minimum(best, torch.where(hit, t, torch.full_like(t, RMAX)).min(-1).values)
        # vòng tròn
        c = s.cir; cx, cy, cr = c[..., 0][:, None, :], c[..., 1][:, None, :], c[..., 2][:, None, :]
        fx, fy = ox[:, None, None] - cx, oy[:, None, None] - cy
        b = fx * DX + fy * DY; cc = fx * fx + fy * fy - cr * cr; disc = b * b - cc
        tt = -b - torch.sqrt(disc.clamp(min=0))
        hit = (disc > 0) & (tt > 0) & (cr > 0)
        best = torch.minimum(best, torch.where(hit, tt, torch.full_like(tt, RMAX)).min(-1).values)
        return best

    def kc_than(s, x, y):
        """Khoảng cách nhỏ nhất từ tâm xe tới vật cản (để xét va chạm)."""
        p = s.seg; x1, y1, x2, y2 = [p[..., i] for i in range(4)]
        ex, ey = x2 - x1, y2 - y1
        t = (((x[:, None] - x1) * ex + (y[:, None] - y1) * ey) / (ex * ex + ey * ey + 1e-9)).clamp(0, 1)
        d1 = torch.hypot(x[:, None] - (x1 + t * ex), y[:, None] - (y1 + t * ey)).min(-1).values
        c = s.cir; d2 = torch.hypot(x[:, None] - c[..., 0], y[:, None] - c[..., 1]) - c[..., 2]
        d2 = torch.where(c[..., 2] > 0, d2, torch.full_like(d2, 99)).min(-1).values
        return torch.minimum(d1, d2)


# ---------------- môi trường song song ----------------
class MoiTruong:
    def __init__(s, n, cpu=False):
        s.n = n; s.wdev = "cpu" if cpu else "cuda:0"; s.dev = torch.device("cpu" if cpu else "cuda")
        s.mjm = tao_mo_hinh(); mjd = mujoco.MjData(s.mjm)
        mjd.qpos[2] = 0.04; mujoco.mj_forward(s.mjm, mjd)
        with wp.ScopedDevice(s.wdev):
            s.m = mjw.put_model(s.mjm); s.d = mjw.put_data(s.mjm, mjd, nworld=n)
        s.qpos = wp.to_torch(s.d.qpos); s.qvel = wp.to_torch(s.d.qvel); s.ctrl = wp.to_torch(s.d.ctrl)
        s.q0 = s.qpos[0].clone()
        s.bai = BaiThu(n, s.dev)
        s.t = torch.zeros(n, device=s.dev); s.kh = torch.ones(n, device=s.dev)
        s.a_prev = torch.zeros(n, 2, device=s.dev); s.dist_prev = torch.zeros(n, device=s.dev)
        s.graph = None
        s.reset(torch.arange(n, device=s.dev))

    def _vat_ly(s):
        for _ in range(SUB): mjw.step(s.m, s.d)

    def buoc_vl(s):
        with wp.ScopedDevice(s.wdev):
            if s.wdev.startswith("cuda"):
                if s.graph is None:
                    with wp.ScopedCapture() as cap: s._vat_ly()
                    s.graph = cap.graph
                wp.capture_launch(s.graph)
            else:
                s._vat_ly()

    def tu_the(s):
        q = s.qpos[:, 3:7]
        yaw = torch.atan2(2 * (q[:, 0] * q[:, 3] + q[:, 1] * q[:, 2]), 1 - 2 * (q[:, 2] ** 2 + q[:, 3] ** 2))
        v = s.qvel[:, 0] * torch.cos(yaw) + s.qvel[:, 1] * torch.sin(yaw)
        return s.qpos[:, 0], s.qpos[:, 1], yaw, v, s.qvel[:, 5]

    def reset(s, idx):
        if len(idx) == 0: return
        s.bai.sinh(idx)
        q = s.q0.repeat(len(idx), 1); yaw = (torch.rand(len(idx), device=s.dev) - 0.5) * 2 * math.pi
        q[:, 0] = -0.6; q[:, 1] = (torch.rand(len(idx), device=s.dev) - 0.5) * 0.2
        q[:, 3] = torch.cos(yaw / 2); q[:, 4] = 0; q[:, 5] = 0; q[:, 6] = torch.sin(yaw / 2)
        s.qpos[idx] = q; s.qvel[idx] = 0; s.ctrl[idx] = 0
        s.t[idx] = 0; s.kh[idx] = 0.8 + 0.4 * torch.rand(len(idx), device=s.dev); s.a_prev[idx] = 0
        x, y, _, _, _ = s.tu_the(); s.dist_prev[idx] = torch.hypot(s.bai.goal[idx, 0] - x[idx], s.bai.goal[idx, 1] - y[idx])

    def quan_sat(s):
        x, y, yaw, v, w = s.tu_the()
        lid = s.bai.lidar(x, y, yaw) + 0.02 * torch.randn(s.n, NRAY, device=s.dev)
        gx, gy = s.bai.goal[:, 0] - x, s.bai.goal[:, 1] - y
        g = torch.atan2(gy, gx) - yaw
        return torch.cat([lid.clamp(0, RMAX) / RMAX, torch.hypot(gx, gy)[:, None] / 4, torch.cos(g)[:, None], torch.sin(g)[:, None],
                          v[:, None] / 0.5, w[:, None] / 4, s.a_prev], 1)

    def step(s, a):
        a = a.clamp(-1, 1)
        vv = 0.175 + 0.375 * a[:, 0]; ww = 4.0 * a[:, 1]                   # v ∈ [-0,2; 0,55] m/s, ω ∈ ±4 rad/s
        wl = (vv - ww * VET / 2) / R_BANH * s.kh; wr = (vv + ww * VET / 2) / R_BANH * s.kh
        s.ctrl[:] = torch.stack([wl, wl, wr, wr], 1)                         # tt, st, tp, sp
        s.buoc_vl(); s.t += 1
        x, y, yaw, v, _ = s.tu_the()
        dist = torch.hypot(s.bai.goal[:, 0] - x, s.bai.goal[:, 1] - y)
        kc = s.bai.kc_than(x, y); cham = kc < R_THAN
        gan = (0.22 - kc).clamp(min=0) / 0.08                               # phạt khi đi sát vật cản < 22 cm
        den = dist < 0.15
        het = s.t >= T_MAX
        r = 10 * (s.dist_prev - dist) - 0.01 - 0.02 * (a - s.a_prev).abs().sum(1) - 0.1 * gan - 8 * cham.float() + 10 * den.float()
        done = cham | den | het | torch.isnan(x)
        s.dist_prev = dist; s.a_prev = a
        info = {"den": den, "cham": cham, "t": s.t.clone()}
        s.reset(torch.nonzero(done).flatten())
        return s.quan_sat(), torch.nan_to_num(r), done, info


# ---------------- mạng & PPO ----------------
class Mang(nn.Module):
    def __init__(s):
        super().__init__()
        s.pi = nn.Sequential(nn.Linear(NOBS, 64), nn.Tanh(), nn.Linear(64, 64), nn.Tanh(), nn.Linear(64, 2))
        s.vf = nn.Sequential(nn.Linear(NOBS, 64), nn.Tanh(), nn.Linear(64, 64), nn.Tanh(), nn.Linear(64, 1))
        s.logstd = nn.Parameter(torch.full((2,), -0.5))

    def dist(s, o): return torch.distributions.Normal(s.pi(o), s.logstd.exp())


def huan_luyen(a):
    torch.manual_seed(0); env = MoiTruong(a.nworld, a.cpu); dev = env.dev
    net = Mang().to(dev); opt = torch.optim.Adam(net.parameters(), lr=3e-4)
    T = a.buoc; o = env.quan_sat(); log = []; t0 = time.time()
    for it in range(a.vong):
        O, A, LP, R, D, V = [], [], [], [], [], []; den = cham = xong = 0
        with torch.no_grad():
            for _ in range(T):
                dd = net.dist(o); act = dd.sample()
                O.append(o); A.append(act); LP.append(dd.log_prob(act).sum(1)); V.append(net.vf(o).squeeze(1))
                o, r, d, inf = env.step(act); R.append(r); D.append(d.float())
                den += inf["den"].sum().item(); cham += inf["cham"].sum().item(); xong += d.sum().item()
            Vn = net.vf(o).squeeze(1)
        adv = torch.zeros(T, a.nworld, device=dev); g = 0
        for k in reversed(range(T)):
            vn = Vn if k == T - 1 else V[k + 1]
            delta = R[k] + 0.99 * vn * (1 - D[k]) - V[k]; g = delta + 0.99 * 0.95 * (1 - D[k]) * g; adv[k] = g
        O = torch.stack(O).flatten(0, 1); A = torch.stack(A).flatten(0, 1); LP = torch.stack(LP).flatten(0); RET = (adv + torch.stack(V)).flatten(0)
        ADV = adv.flatten(0); ADV = (ADV - ADV.mean()) / (ADV.std() + 1e-8)
        nb = O.shape[0]; mb = max(256, nb // 8)
        for _ in range(4):
            for idx in torch.randperm(nb, device=dev).split(mb):
                dd = net.dist(O[idx]); lp = dd.log_prob(A[idx]).sum(1); ratio = (lp - LP[idx]).exp()
                pl = -torch.min(ratio * ADV[idx], ratio.clamp(0.8, 1.2) * ADV[idx]).mean()
                vl = (net.vf(O[idx]).squeeze(1) - RET[idx]).pow(2).mean()
                loss = pl + 0.5 * vl - 0.003 * dd.entropy().sum(1).mean()
                opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 0.5); opt.step()
        ti_le = den / max(1, xong)
        log.append({"vong": it, "ti_le_ve_dich": ti_le, "ti_le_cham": cham / max(1, xong), "thuong_tb": torch.stack(R).mean().item()})
        print(f"vòng {it:4d} | về đích {100*ti_le:5.1f}% | chạm {100*cham/max(1,xong):5.1f}% | {time.time()-t0:6.0f}s", flush=True)
    os.makedirs(a.ra, exist_ok=True)
    torch.save(net.state_dict(), os.path.join(a.ra, "mang_lai.pt"))
    np.savez(os.path.join(a.ra, "mang_lai.npz"), **{k: v.detach().cpu().numpy() for k, v in net.pi.state_dict().items()})
    json.dump(log, open(os.path.join(a.ra, "nhat_ky_huan_luyen.json"), "w"), indent=1)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--nworld", type=int, default=2048); p.add_argument("--vong", type=int, default=300)
    p.add_argument("--buoc", type=int, default=64); p.add_argument("--cpu", action="store_true")
    p.add_argument("--ra", default=os.path.join(HERE, "ketqua_warp"))
    a = p.parse_args(); wp.config.quiet = True; wp.init(); huan_luyen(a)
