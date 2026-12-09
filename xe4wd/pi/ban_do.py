"""BẢN ĐỒ & TÌM ĐƯỜNG (mục 15) – NGUYỄN SỸ HIỆP, ICTU.
• Bản đồ chiếm chỗ ô 5 cm, log-odds giống khampha (+4 khi tia chạm, −1 khi tia đi qua) → chịu được nhiễu một lần đo.
• Lưới tìm đường ô 10 cm như web/luoi.js: ô bị chiếm "nở" thêm bán kính xe; chi phí tăng khi sát tường; ô chưa biết đi được nhưng đắt hơn.
• A* 8 hướng, đường trả về là các điểm cách ~0,25 m (giống mô phỏng). Biên khám phá = ô trống cạnh ô chưa biết."""
import heapq, math, zlib, base64
import numpy as np


class BanDo:
    def __init__(self, rong=24.0, cao=24.0, o=0.05, tam=(0.0, 0.0)):
        self.o = o; self.nx = int(rong / o); self.ny = int(cao / o)
        self.x0 = tam[0] - rong / 2; self.y0 = tam[1] - cao / 2
        self.lo = np.zeros((self.ny, self.nx), np.int8)          # log-odds, >2 chiếm, <0 trống, 0 chưa biết
        self.thap = np.zeros((self.ny, self.nx), bool)                # lớp VẬT THẤP do ToF thấy (lidar quét qua đầu nên không xoá được)
        self.phien = 0; self._kc = None; self._kcPhien = -1; self._duong = None; self._duongPhien = -1

    # ---------- toạ độ
    def o_cua(self, x, y): return int((x - self.x0) / self.o), int((y - self.y0) / self.o)
    def tam_o(self, i, j): return self.x0 + (i + 0.5) * self.o, self.y0 + (j + 0.5) * self.o

    # ---------- cập nhật từ một vòng quét (góc rad CCW so với mũi xe, khoảng cách m) ở tư thế lidar (x, y, hướng)
    def cap_nhat(self, x, y, yaw, goc, d, rmax=4.0):
        if len(d) == 0: return
        a = yaw + goc; dd = np.minimum(d, rmax); trung = d < rmax
        buoc = np.arange(0.05, rmax, self.o * 0.8)
        T = buoc[None, :]; M = T < (dd[:, None] - 0.06)
        px = (x + T * np.cos(a)[:, None])[M]; py = (y + T * np.sin(a)[:, None])[M]
        self._cong(px, py, -1)
        hx = x + d[trung] * np.cos(a[trung]); hy = y + d[trung] * np.sin(a[trung]); self._cong(hx, hy, +4)
        self.phien += 1

    def _cong(self, px, py, dv):
        i = ((px - self.x0) / self.o).astype(int); j = ((py - self.y0) / self.o).astype(int)
        k = (i >= 0) & (i < self.nx) & (j >= 0) & (j < self.ny); i, j = i[k], j[k]
        v = self.lo.astype(np.int16); np.add.at(v, (j, i), dv); self.lo = np.clip(v, -10, 20).astype(np.int8)

    def chiem(self): return self.lo > 2                              # dùng cho định vị (chỉ lidar)
    def chan_duong(self): return (self.lo > 2) | self.thap            # dùng cho tìm đường (lidar + ToF)

    def them_thap(self, x, y):
        """ToF thấy vật trong tầm nhưng lidar không thấy → đánh dấu ô (và 1 ô quanh) là vật thấp."""
        i, j = self.o_cua(x, y)
        if 0 <= i < self.nx and 0 <= j < self.ny and not self.thap[j, i]: self.thap[max(0, j - 1):j + 2, max(0, i - 1):i + 2] = True; self.phien += 1
    def trong(self): return self.lo < 0
    def da_biet(self): return self.lo != 0

    def phan_tram(self):
        b = self.da_biet(); return 100.0 * b.sum() / max(1, b.size)

    # ---------- trường khoảng cách tới vật gần nhất (cho định vị khớp lidar) – bằng giãn nở lặp, tối đa 0,5 m
    def truong_kc(self, toi_da=0.5):
        if self._kcPhien == self.phien: return self._kc
        n = int(toi_da / self.o); kc = np.full(self.lo.shape, toi_da, np.float32); m = self.chiem(); kc[m] = 0; cur = m.copy()
        for s in range(1, n + 1):
            moi = cur.copy(); moi[1:, :] |= cur[:-1, :]; moi[:-1, :] |= cur[1:, :]; moi[:, 1:] |= cur[:, :-1]; moi[:, :-1] |= cur[:, 1:]
            kc[moi & ~cur] = s * self.o; cur = moi
        self._kc = kc; self._kcPhien = self.phien; return kc

    # ---------- lưới tìm đường 10 cm
    def luoi_duong(self, o2=0.10, ban_kinh=0.13):
        if self._duongPhien == self.phien and self._duong is not None: return self._duong
        k = int(round(o2 / self.o)); ny, nx = self.ny // k, self.nx // k
        c = self.chan_duong()[:ny * k, :nx * k].reshape(ny, k, nx, k).any(axis=(1, 3))
        b = self.da_biet()[:ny * k, :nx * k].reshape(ny, k, nx, k).any(axis=(1, 3))
        r = int(math.ceil(ban_kinh / o2)); no = c.copy(); gan = np.zeros_like(c, np.float32)
        for dj in range(-r - 2, r + 3):
            for di in range(-r - 2, r + 3):
                d = math.hypot(di, dj) * o2; s = np.roll(np.roll(c, dj, 0), di, 1)
                if d <= ban_kinh: no |= s
                elif d <= ban_kinh + 0.2: gan = np.maximum(gan, s * (1.0 - (d - ban_kinh) / 0.2))
        phi = 1.0 + 3.0 * gan + 1.5 * (~b)                            # sát tường đắt, chưa biết đắt hơn chút
        self._duong = dict(o=o2, nx=nx, ny=ny, chan=no, phi=phi, x0=self.x0, y0=self.y0); self._duongPhien = self.phien; return self._duong

    def tim_duong(self, a, b, xe_khac=(), tranh=(), ban_kinh=0.13):
        """A* từ a=(x,y) tới b=(x,y). xe_khac/tranh: các điểm coi là vật cản tạm (r 0,25 m). Trả list điểm cách ~0,25 m hoặc None."""
        L = self.luoi_duong(ban_kinh=ban_kinh); o = L["o"]; chan = L["chan"].copy(); phi = L["phi"]
        f = lambda p: (int((p[0] - L["x0"]) / o), int((p[1] - L["y0"]) / o))
        for q in list(xe_khac) + list(tranh):
            qi, qj = f(q); r = 3
            if math.hypot(q[0] - b[0], q[1] - b[1]) < 0.3: continue
            chan[max(0, qj - r):qj + r + 1, max(0, qi - r):qi + r + 1] = True
        si, sj = f(a); ti, tj = f(b)
        if not (0 <= si < L["nx"] and 0 <= sj < L["ny"] and 0 <= ti < L["nx"] and 0 <= tj < L["ny"]): return None
        # quanh xe 0,3 m: bỏ vùng "nở" (chỉ chặn ô có vật thật) để xe đang sát tường / trong ngõ hẹp vẫn tìm được đường thoát (giống "esc" của luoi.js)
        r = 3; k2 = int(round(o / self.o)); vat = self.chan_duong()[:L["ny"] * k2, :L["nx"] * k2].reshape(L["ny"], k2, L["nx"], k2).any(axis=(1, 3))
        j0, j1, i0, i1 = max(0, sj - r), sj + r + 1, max(0, si - r), si + r + 1; chan[j0:j1, i0:i1] = vat[j0:j1, i0:i1]
        if chan[tj, ti]:                                               # đích bị chặn → ô trống gần nhất
            best = None
            for r in range(1, 8):
                for dj in range(-r, r + 1):
                    for di in range(-r, r + 1):
                        i, j = ti + di, tj + dj
                        if 0 <= i < L["nx"] and 0 <= j < L["ny"] and not chan[j, i]:
                            d = di * di + dj * dj
                            if best is None or d < best[0]: best = (d, i, j)
                if best: break
            if not best: return None
            ti, tj = best[1], best[2]
        g = {(si, sj): 0.0}; truoc = {}; mo = [(0.0, si, sj)]; H = lambda i, j: math.hypot(i - ti, j - tj)
        while mo:
            _, i, j = heapq.heappop(mo)
            if (i, j) == (ti, tj): break
            gi = g[(i, j)]
            for di, dj, w in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
                ni, nj = i + di, j + dj
                if not (0 <= ni < L["nx"] and 0 <= nj < L["ny"]) or chan[nj, ni]: continue
                if di and dj and (chan[j, ni] or chan[nj, i]): continue  # không cắt góc
                ng = gi + w * phi[nj, ni]
                if ng < g.get((ni, nj), 1e18): g[(ni, nj)] = ng; truoc[(ni, nj)] = (i, j); heapq.heappush(mo, (ng + H(ni, nj), ni, nj))
        if (ti, tj) not in g: return None
        o_ds = [(ti, tj)]
        while o_ds[-1] != (si, sj): o_ds.append(truoc[o_ds[-1]])
        o_ds.reverse(); pts = [(L["x0"] + (i + .5) * o, L["y0"] + (j + .5) * o) for i, j in o_ds]
        bi, bj = f(b)
        if 0 <= bi < L["nx"] and 0 <= bj < L["ny"] and not L["chan"][bj, bi]: pts[-1] = tuple(b)
        ra = [pts[0]]; acc = 0
        for k in range(1, len(pts)):
            acc += math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
            if acc >= 0.25 or k == len(pts) - 1: ra.append(pts[k]); acc = 0
        return ra[1:] or [tuple(b)]

    # ---------- biên khám phá: ô 10 cm trống, đi tới được, cạnh ô chưa biết
    def bien(self, vi_tri, toi_thieu=0.5):
        L = self.luoi_duong(); k = int(round(L["o"] / self.o))
        tr = self.trong()[:L["ny"] * k, :L["nx"] * k].reshape(L["ny"], k, L["nx"], k).any(axis=(1, 3))
        cb = ~self.da_biet()[:L["ny"] * k, :L["nx"] * k].reshape(L["ny"], k, L["nx"], k).all(axis=(1, 3))
        ke = np.zeros_like(cb); ke[1:] |= cb[:-1]; ke[:-1] |= cb[1:]; ke[:, 1:] |= cb[:, :-1]; ke[:, :-1] |= cb[:, 1:]
        m = tr & ke & ~L["chan"]; j, i = np.nonzero(m)
        if len(i) == 0: return []
        xs = L["x0"] + (i + .5) * L["o"]; ys = L["y0"] + (j + .5) * L["o"]; d = np.hypot(xs - vi_tri[0], ys - vi_tri[1]); k2 = d >= toi_thieu
        return sorted(zip(d[k2], xs[k2], ys[k2]))

    # ---------- lưu / nạp / trao đổi
    def luu(self, tep): np.savez_compressed(tep, lo=self.lo, thap=self.thap, o=self.o, x0=self.x0, y0=self.y0)

    @staticmethod
    def nap(tep):
        z = np.load(tep); b = BanDo.__new__(BanDo); b.lo = z["lo"]; b.o = float(z["o"]); b.x0 = float(z["x0"]); b.y0 = float(z["y0"])
        b.ny, b.nx = b.lo.shape; b.thap = z["thap"] if "thap" in z else np.zeros(b.lo.shape, bool); b.phien = 1; b._kc = None; b._kcPhien = -1; b._duong = None; b._duongPhien = -1; return b

    def nen(self):
        """Mã hoá gọn để gửi trạm: 2 bit/ô (0 chưa biết, 1 trống, 2 chiếm) → zlib → base64."""
        v = np.where(self.chan_duong(), 2, np.where(self.trong(), 1, 0)).astype(np.uint8)
        return base64.b64encode(zlib.compress(v.tobytes(), 6)).decode()

    def tron(self, chuoi):
        """Trộn bản đồ trạm gửi về: chỉ điền những ô mình CHƯA biết (giống kpTron mô phỏng)."""
        v = np.frombuffer(zlib.decompress(base64.b64decode(chuoi)), np.uint8).reshape(self.lo.shape)
        cb = self.lo == 0; self.lo[cb & (v == 2)] = 8; self.lo[cb & (v == 1)] = -4; self.phien += 1
